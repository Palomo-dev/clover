"""El rostro: encontrarlo, saber hacia dónde mira, comparar dos y desconfiar de una pantalla o un papel.

Modelos abiertos en `modelos_ia/` (YuNet y SFace de OpenCV Zoo, MiniFASNet de Silent-Face). Aquí no se guarda nada.
El patrón de la cara de un rifador lo guarda `caras_repetidas`, cifrado y por 90 días.
"""

import threading
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from app.modulos.identidad.imagen import Foto, recortar, reducir

MODELOS = Path(__file__).parent / "modelos_ia"
LADO_BUSQUEDA = 640
# De lo que dan los modelos a puntos básicos. 8000 (parecido) y 8500 (vida) son los mínimos de la revisión automática.
ESCALA_PARECIDO = ((-1.0, 0), (0.22, 5000), (0.40, 8000), (0.60, 9500), (1.0, 10000))
ESCALA_VIDA = ((0.0, 4000), (0.08, 6500), (0.30, 8500), (0.60, 9300), (1.0, 9900))
MODELO_PATRON = "sface_2021dec_int8"  # dos patrones solo se comparan si los hizo el mismo modelo
_turno = threading.Lock()  # el detector guarda el tamaño de la foto: uno a la vez


@dataclass(frozen=True)
class Rostro:
    x: float
    y: float
    ancho: float
    alto: float
    puntos: np.ndarray  # 5 × 2: ojo derecho, ojo izquierdo, nariz, comisura derecha, comisura izquierda
    crudo: np.ndarray  # como lo entrega el detector, en puntos de la foto
    seguridad: float

    @property
    def giro(self) -> float:
        """Hacia dónde mira: 0 de frente; positivo si la nariz va hacia la derecha de la foto. Sin unidad: ±0,5 es
        medio perfil."""
        ojos = (self.puntos[0] + self.puntos[1]) / 2
        eje = self.puntos[1] - self.puntos[0]
        entre = float(np.linalg.norm(eje)) or 1.0
        return float(np.dot(self.puntos[2] - ojos, eje / entre)) / entre


@lru_cache(maxsize=1)
def _detector() -> Any:
    return cv2.FaceDetectorYN.create(str(MODELOS / "face_detection_yunet_2026may.onnx"), "", (320, 320), 0.75, 0.3, 50)


@lru_cache(maxsize=1)
def _comparador() -> Any:
    return cv2.FaceRecognizerSF.create(str(MODELOS / "face_recognition_sface_2021dec_int8.onnx"), "")


@lru_cache(maxsize=1)
def _antifraude() -> list[tuple[Any, float]]:
    import onnxruntime as ort

    ort.disable_telemetry_events()  # nada de este servidor le llega a quien hizo la librería
    opciones = ort.SessionOptions()
    opciones.intra_op_num_threads = 2
    return [
        (ort.InferenceSession(str(MODELOS / n), opciones, providers=["CPUExecutionProvider"]), escala)
        for n, escala in (("MiniFASNetV2.onnx", 2.7), ("MiniFASNetV1SE.onnx", 4.0))
    ]


def preparar() -> None:
    _detector(), _comparador(), _antifraude()


def caras(foto: Foto, minimo: float = 0.75) -> list[Rostro]:
    """De la más grande a la más pequeña."""
    chica = reducir(foto, LADO_BUSQUEDA)
    escala = foto.shape[1] / chica.shape[1]
    with _turno:
        d = _detector()
        d.setInputSize((chica.shape[1], chica.shape[0]))
        _, filas = d.detect(chica)
    salida = []
    for fila in filas if filas is not None else []:
        if float(fila[14]) < minimo:
            continue
        crudo = fila.copy()
        crudo[:14] *= escala
        salida.append(Rostro(*(float(v) for v in crudo[:4]), crudo[4:14].reshape(5, 2).copy(), crudo, float(fila[14])))
    return sorted(salida, key=lambda r: -r.ancho * r.alto)


def puntos(valor: float, escala: tuple[tuple[float, int], ...]) -> int:
    return round(float(np.interp(valor, [v for v, _ in escala], [p for _, p in escala])))


def retrato(foto: Foto, r: Rostro) -> Foto:
    """El rostro con aire alrededor, para que el detector lo vuelva a encontrar."""
    return recortar(foto, (r.x, r.y, r.x + r.ancho, r.y + r.alto), 0.6).copy()


def semejanza(foto_a: Foto, a: Rostro, foto_b: Foto, b: Rostro) -> float:
    """Coseno entre −1 y 1. OpenCV da por misma persona desde 0,363."""
    with _turno:
        m = _comparador()
        huellas = [m.feature(m.alignCrop(f, r.crudo)).copy() for f, r in ((foto_a, a), (foto_b, b))]
        return float(m.match(huellas[0], huellas[1], cv2.FaceRecognizerSF_FR_COSINE))


def patron(foto: Foto, r: Rostro) -> np.ndarray:
    """Los 128 números que resumen la cara, con largo 1: el parecido entre dos es su producto punto."""
    with _turno:
        m = _comparador()
        v = m.feature(m.alignCrop(foto, r.crudo)).copy().reshape(-1).astype(np.float32)
    return v / (float(np.linalg.norm(v)) or 1.0)


def en_vivo(foto: Foto, r: Rostro) -> float:
    """0 a 1: qué tanto parece una persona ahí mismo y no una foto de una pantalla o de un papel."""
    alto, ancho = foto.shape[:2]
    notas = []
    for sesion, escala in _antifraude():
        entrada = sesion.get_inputs()[0]
        lado = int(entrada.shape[2])
        e = min((alto - 1) / r.alto, (ancho - 1) / r.ancho, escala)
        w, h = r.ancho * e, r.alto * e
        cx, cy = r.x + r.ancho / 2, r.y + r.alto / 2
        x1 = min(max(0, cx - w / 2), ancho - 1 - w)
        y1 = min(max(0, cy - h / 2), alto - 1 - h)
        parte = foto[int(y1) : int(y1 + h) + 1, int(x1) : int(x1 + w) + 1]
        parte = cv2.resize(parte, (lado, lado)).astype(np.float32).transpose(2, 0, 1)[None]
        crudo = sesion.run(None, {entrada.name: parte})[0][0]
        exp = np.exp(crudo - crudo.max())
        notas.append(float(exp[1] / exp.sum()))
    return sum(notas) / len(notas)
