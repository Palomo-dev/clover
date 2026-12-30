"""Pasa a texto lo que se dice en un video, en el procesador de este servidor (ver `modelos_ia/LEEME.md`).

El modelo abierto da, cada 80 milésimas, qué sílaba oye y qué tan seguro está. De ahí salen las palabras, el segundo de
cada una y la seguridad. No completa frases: lo que no oye no lo escribe. Tampoco reconoce de quién es la voz.
"""

import subprocess
import threading
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import imageio_ffmpeg
import numpy as np

from app.modulos.social_contenido.conversion import ENTRADA, VideoNoSirve

MODELOS = Path(__file__).parent / "modelos_ia"
ARCHIVO = "fastconformer_es_q4.onnx"
FRECUENCIA = 16_000
MAXIMO = 10 * 60  # segundos de sonido que se oyen
TRAMO, TRAMO_MINIMO = 24, 12  # se corta entre estos segundos, donde haya más silencio
VENTANA, PASO, BANDAS, TAMANO = 400, 160, 80, 512  # como oye el modelo: 25 ms cada 10 ms
POR_PASO = 0.08  # cuánto dura cada respuesta del modelo
SILENCIO = 1e-3  # más bajito que esto (-60 dB) no hay sonido
CALLADO = 0.5  # segundos sin nada de sonido donde dice que hay una palabra
ESPERA = 120
# De la seguridad promedio de las palabras a cuántas quedan bien, medido con grabaciones de Colombia (LEEME.md).
ESCALA = (
    *((0.0, 0), (0.60, 1900), (0.72, 3000), (0.78, 3400), (0.825, 5400), (0.865, 6300), (0.89, 6900), (0.91, 7400)),
    *((0.93, 8400), (0.95, 8900), (0.97, 9200), (0.99, 9800), (1.0, 9900)),
)
PALABRAS_MINIMAS = 3  # con menos no hay cómo saber si alguien habla
_turno = threading.Lock()


@dataclass(frozen=True)
class Palabra:
    texto: str
    segundo: float
    seguridad: float


@dataclass(frozen=True)
class Oido:
    palabras: tuple[Palabra, ...] = ()
    con_sonido: bool = False

    @property
    def texto(self) -> str:
        return " ".join(p.texto for p in self.palabras)

    @property
    def habla(self) -> bool:
        return len(self.palabras) >= PALABRAS_MINIMAS

    @property
    def claro_pb(self) -> int | None:
        """Qué tanto se entiende. None si nadie habla."""
        if not self.habla:
            return None
        x, y = zip(*ESCALA, strict=True)
        largos = [len(p.texto) for p in self.palabras]
        return round(float(np.interp(np.average([p.seguridad for p in self.palabras], weights=largos), x, y)))


@lru_cache(maxsize=1)
def _sesion() -> Any:
    import onnxruntime as ort

    ort.disable_telemetry_events()
    opciones = ort.SessionOptions()
    opciones.intra_op_num_threads = 2  # comparte el procesador con las peticiones
    opciones.inter_op_num_threads = 1
    return ort.InferenceSession(str(MODELOS / ARCHIVO), opciones, providers=["CPUExecutionProvider"])


@lru_cache(maxsize=1)
def _silabas() -> list[str]:
    renglones = (MODELOS / "vocab.txt").read_text(encoding="utf-8").splitlines()
    return [r.rsplit(" ", 1)[0] for r in renglones if r]


@lru_cache(maxsize=1)
def _bandas() -> np.ndarray:
    """Los 80 filtros en escala mel (Slaney) con que se entrenó el modelo."""
    quiebre = np.log(6.4) / 27
    tope = 15 + np.log(FRECUENCIA / 2 / 1000) / quiebre
    mel = np.linspace(0, tope, BANDAS + 2)
    hz = np.where(mel < 15, mel * 200 / 3, 1000 * np.exp(quiebre * (mel - 15)))
    sube = (np.linspace(0, FRECUENCIA / 2, TAMANO // 2 + 1)[None] - hz[:-2, None]) / np.diff(hz)[:-1, None]
    baja = (hz[2:, None] - np.linspace(0, FRECUENCIA / 2, TAMANO // 2 + 1)[None]) / np.diff(hz)[1:, None]
    return (np.maximum(0, np.minimum(sube, baja)) * (2 / (hz[2:] - hz[:-2]))[:, None]).astype(np.float32)


def _rasgos(onda: np.ndarray) -> np.ndarray:
    onda = np.pad(np.concatenate([onda[:1], onda[1:] - 0.97 * onda[:-1]]), TAMANO // 2)
    lado = (TAMANO - VENTANA) // 2
    ventana = np.pad(np.hanning(VENTANA).astype(np.float32), lado)
    trozos = np.lib.stride_tricks.sliding_window_view(onda, TAMANO)[::PASO] * ventana
    fuerza = np.abs(np.fft.rfft(trozos)) ** 2
    m = np.log(fuerza @ _bandas().T + 2**-24)
    return ((m - m.mean(axis=0)) / (m.std(axis=0, ddof=1) + 1e-5)).T.astype(np.float32)


def sonido(ruta: Path, maximo: int = MAXIMO) -> np.ndarray:
    """El sonido del video en una sola pista. Vacío si no trae."""
    orden = [imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-v", "error", *ENTRADA, "-i", str(ruta), "-map", "0:a:0?"]
    orden += ["-t", str(maximo), "-ac", "1", "-ar", str(FRECUENCIA), "-f", "f32le", "-"]
    try:
        r = subprocess.run(orden, capture_output=True, timeout=ESPERA)  # noqa: S603 (nuestro ffmpeg, sobre una copia)
    except subprocess.TimeoutExpired as e:
        raise VideoNoSirve("tarda") from e
    if r.returncode and b"does not contain any stream" not in r.stderr:
        raise VideoNoSirve("dañado")
    return np.nan_to_num(np.frombuffer(r.stdout[: len(r.stdout) // 4 * 4], np.float32))


def _tramos(onda: np.ndarray) -> list[tuple[int, int]]:
    """Dónde empieza y termina cada pedazo: se corta en el punto más callado para no partir palabras."""
    salida, desde, marco = [], 0, FRECUENCIA // 5
    while len(onda) - desde > TRAMO * FRECUENCIA:
        a, b = desde + TRAMO_MINIMO * FRECUENCIA, desde + TRAMO * FRECUENCIA
        n = (b - a) // marco
        fuerza = (onda[a : a + n * marco].reshape(n, marco) ** 2).mean(axis=1)
        corte = a + int(fuerza.argmin()) * marco + marco // 2
        salida.append((desde, corte))
        desde = corte
    return [*salida, (desde, len(onda))]


def _palabras(probabilidades: np.ndarray, desde: float) -> list[Palabra]:
    silabas = _silabas()
    vacio = len(silabas) - 1
    grupos: list[tuple[str, float, list[float]]] = []
    antes = vacio
    for i, c in enumerate(probabilidades.argmax(axis=1)):
        if c != antes and c != vacio:
            s, p = silabas[c], float(np.exp(probabilidades[i, c]))
            if s.startswith("▁") or not grupos:
                grupos.append((s.lstrip("▁"), desde + i * POR_PASO, [p]))
            else:
                texto, segundo, ps = grupos[-1]
                grupos[-1] = (texto + s, segundo, [*ps, p])
        antes = c
    salida: list[Palabra] = []
    abre = ""
    for texto, segundo, ps in grupos:
        if not any(x.isalnum() for x in texto):  # un signo suelto va pegado a su palabra
            if texto in ("¿", "¡"):
                abre = texto
            elif salida and texto:
                salida[-1] = Palabra(salida[-1].texto + texto, salida[-1].segundo, salida[-1].seguridad)
            continue
        salida.append(Palabra(abre + texto, segundo, float(np.mean(ps))))
        abre = ""
    return salida


def _inventada(onda: np.ndarray, p: Palabra) -> bool:
    """En las pausas de silencio total (un video editado) el modelo a veces escribe un pedazo de palabra en mayúsculas
    que nadie dijo. Una palabra de verdad también puede quedar puesta en el silencio de antes, pero no así."""
    letras = "".join(x for x in p.texto if x.isalpha())
    if not letras.isupper() or letras in ("A", "E", "O", "Y"):
        return False
    desde, marco = int((p.segundo + 0.1) * FRECUENCIA), FRECUENCIA // 20  # ahí se puede estar apagando la anterior
    trozo = onda[desde : desde + int(CALLADO * FRECUENCIA)]
    return all(float(np.sqrt((trozo[i : i + marco] ** 2).mean())) < SILENCIO for i in range(0, len(trozo), marco))


def oir(onda: np.ndarray) -> Oido:
    if len(onda) < FRECUENCIA // 2 or float(np.sqrt((onda**2).mean())) < SILENCIO:
        return Oido()
    palabras: list[Palabra] = []
    for a, b in _tramos(onda):
        if b - a < FRECUENCIA // 4 or float(np.abs(onda[a:b]).max()) < SILENCIO:
            continue
        r = _rasgos(onda[a:b])
        with _turno:
            y = _sesion().run(None, {"audio_signal": r[None], "length": np.array([r.shape[1]], np.int64)})[0][0]
        palabras += _palabras(y, a / FRECUENCIA)
    return Oido(tuple(p for p in palabras if not _inventada(onda, p)), True)


def escuchar(ruta: Path) -> Oido:
    return oir(sonido(ruta))
