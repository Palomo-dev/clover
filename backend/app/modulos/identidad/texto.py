"""Texto impreso de una foto (RapidOCR sobre onnxruntime, en el mismo servidor)."""

import difflib
import logging
import re
import threading
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import cv2
import numpy as np

from app.core import modelos_ia
from app.modulos.identidad.imagen import Foto, recortar, reducir

LADO_LECTURA = 1600
ANCHO_COMODO = 900  # ancho de la zona con texto desde el que las letras pequeñas de la cédula se leen bien
_turno = threading.Semaphore(2)  # dos lecturas a la vez: más, y todas se demoran


@dataclass(frozen=True)
class Renglon:
    texto: str  # como se leyó, en mayúsculas
    x1: float
    y1: float
    x2: float
    y2: float
    seguridad: int  # 0 a 100
    en_foto: tuple[float, float, float, float]  # dónde está en la foto, sin enderezar

    @property
    def alto(self) -> float:
        return self.y2 - self.y1

    @property
    def medio(self) -> float:
        return (self.y1 + self.y2) / 2

    @property
    def llano(self) -> str:
        return llano(self.texto)


@lru_cache(maxsize=1)
def _motor() -> Any:
    import onnxruntime
    from rapidocr import RapidOCR

    onnxruntime.disable_telemetry_events()
    motor = RapidOCR(
        params={
            "Global.log_level": "critical",
            "EngineConfig.onnxruntime.intra_op_num_threads": modelos_ia.hilos_de_lectura(),
            "EngineConfig.onnxruntime.inter_op_num_threads": 1,
        }
    )
    logging.getLogger("RapidOCR").setLevel(logging.CRITICAL)
    return motor


def preparar() -> None:
    """Carga los modelos: la primera foto no paga la espera."""
    _motor()


def llano(texto: str) -> str:
    """Mayúsculas, sin tildes ni espacios ni signos: para comparar («CÉDULA DE» → «CEDULADE»)."""
    sin = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^A-Z0-9]", "", sin.upper())


def parecido(a: str, b: str) -> float:
    return difflib.SequenceMatcher(None, llano(a), llano(b)).ratio()


def contiene(pajar: str, aguja: str, minimo: float = 0.84) -> bool:
    """`aguja` está en `pajar` aunque se haya leído mal alguna letra. Los dos, ya en `llano`."""
    if aguja in pajar:
        return True
    n = len(aguja)
    if n < 7:  # tan corta que cualquier cosa se le parece
        return False
    comparar = difflib.SequenceMatcher(None, autojunk=False)
    comparar.set_seq2(aguja)
    for i in range(0, max(1, len(pajar) - n + 1)):
        comparar.set_seq1(pajar[i : i + n])
        if comparar.real_quick_ratio() >= minimo and comparar.quick_ratio() >= minimo and comparar.ratio() >= minimo:
            return True
    return False


def _inclinacion(cajas: list[np.ndarray]) -> float:
    """Grados que está girado el texto, según los renglones largos."""
    angulos = [
        float(np.degrees(np.arctan2(*(c[1] - c[0])[::-1])))
        for c in cajas
        if np.linalg.norm(c[1] - c[0]) > 4 * np.linalg.norm(c[3] - c[0])
    ]
    angulo = float(np.median(angulos)) if len(angulos) >= 2 else 0.0
    return angulo if abs(angulo) < 40 else 0.0


def _leer(foto: Foto) -> tuple[list[Renglon], bool]:
    """Los renglones y si el texto está acostado (más alto que ancho). Con la foto algo torcida, lo que se endereza
    son los lugares de los renglones: así «encima de» y «debajo de» un rótulo siguen valiendo."""
    with _turno:
        # Sin el clasificador de renglones al revés: voltea renglones derechos de la zona mecánica.
        r = _motor()(foto, use_cls=False)
    if r is None or r.boxes is None or r.txts is None:
        return [], False
    salida, acostados = [], 0
    cajas = [np.asarray(c, dtype=float) for c in r.boxes]
    a = np.radians(_inclinacion(cajas))
    centro = np.array([foto.shape[1] / 2, foto.shape[0] / 2])
    vuelta = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    for original, texto, seguridad in zip(cajas, r.txts, r.scores, strict=False):
        puntos = (original - centro) @ vuelta + centro
        lado_texto = np.linalg.norm(puntos[1] - puntos[0])
        angulo = abs(np.degrees(np.arctan2(*(puntos[1] - puntos[0])[::-1])))
        alto = puntos[:, 1].max() - puntos[:, 1].min()
        if len(texto) >= 5 and (45 < angulo < 135 or alto > 1.8 * max(1.0, puntos[:, 0].max() - puntos[:, 0].min())):
            acostados += 1 if lado_texto else 0
        salida.append(
            Renglon(
                texto.upper().replace("〇", "O").strip(),
                float(puntos[:, 0].min()),
                float(puntos[:, 1].min()),
                float(puntos[:, 0].max()),
                float(puntos[:, 1].max()),
                round(float(seguridad) * 100),
                (original[:, 0].min(), original[:, 1].min(), original[:, 0].max(), original[:, 1].max()),
            )
        )
    return salida, acostados * 2 > len([s for s in salida if len(s.texto) >= 5])


@dataclass(frozen=True)
class Pagina:
    foto: Foto  # la foto como quedó derecha, en su tamaño original
    renglones: list[Renglon]  # en puntos de `foto`
    todo: str  # todo el texto, en `llano`

    def zona(self) -> tuple[float, float, float, float]:
        """La parte de la foto que tiene texto."""
        c = np.array([r.en_foto for r in self.renglones])
        return float(c[:, 0].min()), float(c[:, 1].min()), float(c[:, 2].max()), float(c[:, 3].max())


def _escalados(renglones: list[Renglon], escala: float, dx: float = 0, dy: float = 0) -> list[Renglon]:
    def mover(x1: float, y1: float, x2: float, y2: float) -> tuple[float, float, float, float]:
        return x1 * escala + dx, y1 * escala + dy, x2 * escala + dx, y2 * escala + dy

    return [Renglon(r.texto, *mover(r.x1, r.y1, r.x2, r.y2), r.seguridad, mover(*r.en_foto)) for r in renglones]


def _pagina(foto: Foto, renglones: list[Renglon]) -> Pagina:
    orden = sorted(renglones, key=lambda r: (round(r.medio / max(1.0, r.alto)), r.x1))
    return Pagina(foto, orden, "".join(r.llano for r in orden))


def leer(foto: Foto, claves: tuple[str, ...] = ()) -> Pagina:
    """Lee la foto y la endereza si está acostada o de cabeza. `claves`: textos que tiene el documento; si no aparece
    ninguno, se prueba con la foto al revés."""
    chica = reducir(foto, LADO_LECTURA)
    renglones, acostada = _leer(chica)
    if acostada:
        foto = cv2.rotate(foto, cv2.ROTATE_90_CLOCKWISE)
        chica = reducir(foto, LADO_LECTURA)
        renglones, _ = _leer(chica)
    escala = foto.shape[1] / chica.shape[1]
    pagina = _pagina(foto, _escalados(renglones, escala))
    if not renglones:
        return pagina
    if claves and not _tiene(pagina, claves):
        vuelta = cv2.rotate(foto, cv2.ROTATE_180)
        otros, _ = _leer(cv2.rotate(chica, cv2.ROTATE_180))
        otra = _pagina(vuelta, _escalados(otros, escala))
        if _tiene(otra, claves):
            foto, renglones, pagina = vuelta, otros, otra
    # Si la cédula salió pequeña en la foto, se vuelve a leer solo esa parte y más grande.
    x1, y1, x2, y2 = pagina.zona()
    if (x2 - x1) / escala < ANCHO_COMODO and escala > 1.05:
        mx, my = (x2 - x1) * 0.12, (y2 - y1) * 0.12
        ox, oy = max(0, int(x1 - mx)), max(0, int(y1 - my))
        parte = recortar(foto, (ox, oy, x2 + mx, y2 + my))
        chica = reducir(parte, LADO_LECTURA)
        otra, _ = _leer(chica)
        if len(otra) >= len(renglones) * 0.7:
            return _pagina(foto, _escalados(otra, parte.shape[1] / chica.shape[1], ox, oy))
    return pagina


def letreros(foto: Foto, lado: int = 960) -> list[Renglon]:
    """Lo escrito en una foto cualquiera (el cuadro de un video), sin enderezarla ni volver a mirar de cerca."""
    return _leer(reducir(foto, lado))[0]


def _tiene(p: Pagina, claves: tuple[str, ...]) -> bool:
    return any(contiene(p.todo, c) for c in claves)
