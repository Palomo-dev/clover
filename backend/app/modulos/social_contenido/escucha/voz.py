"""Pasa a texto lo que se dice en un video, en el procesador de este servidor (ver `modelos_ia/LEEME.md`).

El modelo abierto da, cada 80 milésimas, qué sílaba oye y qué tan seguro está. De ahí salen las palabras, el segundo de
cada una y la seguridad. No completa frases: lo que no oye no lo escribe. Tampoco reconoce de quién es la voz.
"""

import re
import subprocess
import threading
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import imageio_ffmpeg
import numpy as np

from app.core import modelos_ia
from app.modulos.social_contenido.conversion import ENTRADA, VideoNoSirve
from app.modulos.social_contenido.escucha import segundo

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
# Con los dos oyentes: de cuánto coinciden a cuántas palabras quedan bien, medido con 108 grabaciones de Colombia,
# limpias, con música y con gente hablando detrás (LEEME.md).
COINCIDEN = (
    *((0.0, 3000), (0.15, 4400), (0.40, 7000), (0.55, 7800), (0.65, 8300), (0.75, 8700), (0.825, 9200)),
    *((0.875, 9400), (0.925, 9500), (1.0, 9700)),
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
    coinciden: float | None = None  # de 0 a 1, qué tanto oyeron lo mismo los dos. None: oyó uno solo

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
        if self.coinciden is not None:
            return round(float(np.interp(self.coinciden, *zip(*COINCIDEN, strict=True))))
        x, y = zip(*ESCALA, strict=True)
        largos = [len(p.texto) for p in self.palabras]
        return round(float(np.interp(np.average([p.seguridad for p in self.palabras], weights=largos), x, y)))


@lru_cache(maxsize=1)
def _sesion() -> Any:
    import onnxruntime as ort

    return ort.InferenceSession(str(MODELOS / ARCHIVO), modelos_ia.opciones(), providers=["CPUExecutionProvider"])


@lru_cache(maxsize=1)
def _silabas() -> list[str]:
    renglones = (MODELOS / "vocab.txt").read_text(encoding="utf-8").splitlines()
    return [r.rsplit(" ", 1)[0] for r in renglones if r]


@lru_cache(maxsize=2)
def _bandas(cuantas: int) -> np.ndarray:
    """Los filtros en escala mel (Slaney) con que se entrenó cada modelo."""
    quiebre = np.log(6.4) / 27
    tope = 15 + np.log(FRECUENCIA / 2 / 1000) / quiebre
    mel = np.linspace(0, tope, cuantas + 2)
    hz = np.where(mel < 15, mel * 200 / 3, 1000 * np.exp(quiebre * (mel - 15)))
    sube = (np.linspace(0, FRECUENCIA / 2, TAMANO // 2 + 1)[None] - hz[:-2, None]) / np.diff(hz)[:-1, None]
    baja = (hz[2:, None] - np.linspace(0, FRECUENCIA / 2, TAMANO // 2 + 1)[None]) / np.diff(hz)[1:, None]
    return (np.maximum(0, np.minimum(sube, baja)) * (2 / (hz[2:] - hz[:-2]))[:, None]).astype(np.float32)


def _rasgos(onda: np.ndarray, bandas: int = BANDAS) -> np.ndarray:
    onda = np.pad(np.concatenate([onda[:1], onda[1:] - 0.97 * onda[:-1]]), TAMANO // 2)
    lado = (TAMANO - VENTANA) // 2
    ventana = np.pad(np.hanning(VENTANA).astype(np.float32), lado)
    trozos = np.lib.stride_tricks.sliding_window_view(onda, TAMANO)[::PASO] * ventana
    fuerza = np.abs(np.fft.rfft(trozos)) ** 2
    m = np.log(fuerza @ _bandas(bandas).T + 2**-24)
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
    oidas = []
    antes = vacio
    for i, c in enumerate(probabilidades.argmax(axis=1)):
        if c != antes and c != vacio:
            oidas.append((silabas[c], i * POR_PASO, float(np.exp(probabilidades[i, c]))))
        antes = c
    return _juntar(oidas, desde)


def _juntar(oidas: Sequence[tuple[str, float, float]], desde: float) -> list[Palabra]:
    """De sílabas a palabras."""
    grupos: list[tuple[str, float, list[float]]] = []
    for s, cuando, p in oidas:
        if s.startswith("▁") or not grupos:
            grupos.append((s.lstrip("▁"), desde + cuando, [p]))
        else:
            texto, comienzo, ps = grupos[-1]
            grupos[-1] = (texto + s, comienzo, [*ps, p])
    salida: list[Palabra] = []
    abre = ""
    for texto, comienzo, ps in grupos:
        if not any(x.isalnum() for x in texto):  # un signo suelto va pegado a su palabra
            if texto in ("¿", "¡"):
                abre = texto
            elif salida and texto:
                salida[-1] = Palabra(salida[-1].texto + texto, salida[-1].segundo, salida[-1].seguridad)
            continue
        salida.append(Palabra(abre + texto, comienzo, float(np.mean(ps))))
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


def _llanas(palabras: Sequence[Palabra]) -> list[str]:
    junto = unicodedata.normalize("NFD", " ".join(p.texto for p in palabras).lower())
    return re.findall(r"[a-z0-9]+", "".join(c for c in junto if unicodedata.category(c) != "Mn"))


def coincidencia(a: Sequence[str], b: Sequence[str]) -> float:
    """1 si dicen lo mismo; baja con cada palabra que hay que cambiar, poner o quitar para que lo digan."""
    fila = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        diagonal, fila[0] = fila[0], i
        for j, y in enumerate(b, 1):
            diagonal, fila[j] = fila[j], min(fila[j] + 1, fila[j - 1] + 1, diagonal + (x != y))
    return max(0.0, 1 - fila[-1] / max(len(a), 1))


def _dos(primero: Sequence[Palabra], otro: Sequence[Palabra]) -> Oido:
    """Vale lo que oyó el segundo, que se equivoca menos. Si no oyó casi nada y el primero sí, lo del primero: con
    gente hablando detrás a veces se queda callado. Lo que no coincide baja la seguridad."""
    a, b = _llanas(otro), _llanas(primero)
    if len(otro) < PALABRAS_MINIMAS and len(primero) >= PALABRAS_MINIMAS:
        return Oido(tuple(primero), True, 0.0)
    return Oido(tuple(otro), True, coincidencia(a, b))


def oir(onda: np.ndarray) -> Oido:
    if len(onda) < FRECUENCIA // 2 or float(np.sqrt((onda**2).mean())) < SILENCIO:
        return Oido()
    palabras: list[Palabra] = []
    otras: list[Palabra] = []
    carpeta = segundo.carpeta()
    for a, b in _tramos(onda):
        if b - a < FRECUENCIA // 4 or float(np.abs(onda[a:b]).max()) < SILENCIO:
            continue
        r = _rasgos(onda[a:b])
        with _turno:
            y = _sesion().run(None, {"audio_signal": r[None], "length": np.array([r.shape[1]], np.int64)})[0][0]
        palabras += _palabras(y, a / FRECUENCIA)
        if carpeta is not None:
            otras += _juntar(segundo.silabas(carpeta, _rasgos(onda[a:b], segundo.BANDAS)), a / FRECUENCIA)
    palabras = [p for p in palabras if not _inventada(onda, p)]
    return Oido(tuple(palabras), True) if carpeta is None else _dos(palabras, otras)


def escuchar(ruta: Path) -> Oido:
    return oir(sonido(ruta))
