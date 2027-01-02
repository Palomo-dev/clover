"""La red que reconoce productos: el modelo abierto SigLIP 2 y, encima, una capa entrenada por Clover.

Corre en el procesador de este servidor (ver `modelos_ia/LEEME.md`). El modelo abierto convierte la foto en números. La
capa propia (`capa.npz`) aprendió con miles de fotos libres a pasar de esos números al producto, contando también qué
tanto se parece la foto a las frases del catálogo (`frases.npz`).
"""

import threading
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from functools import lru_cache
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from app.core import modelos_ia
from app.modulos.identidad.imagen import Foto
from app.modulos.social_contenido.vision import catalogo

MODELOS = Path(__file__).parent / "modelos_ia"
ARCHIVO = "siglip2_base_patch16_224_q4.onnx"
LADO = 224
LARGO = 768  # números por foto
FUERZA = 100.0  # de parecidos (0,05 a 0,15) a proporciones que suman 1
# Sube al cambiar el modelo, la capa, las frases o las reglas. Los videos en revisión se vuelven a mirar de una vez; los
# publicados, de noche y de a uno (`contenido.reconocer_videos`).
VERSION = 6
ESCALA = 20.0  # la misma con la que se entrenó la capa
_turno = threading.Lock()
_ajuste: ContextVar[np.ndarray | None] = ContextVar("ajuste_vision", default=None)


@lru_cache(maxsize=1)
def _sesion() -> Any:
    import onnxruntime as ort

    return ort.InferenceSession(str(MODELOS / ARCHIVO), modelos_ia.opciones(), providers=["CPUExecutionProvider"])


@lru_cache(maxsize=1)
def _frases() -> tuple[np.ndarray, dict[str, int]]:
    with np.load(MODELOS / "frases.npz", allow_pickle=False) as z:
        return z["e"], {str(f): i for i, f in enumerate(z["f"])}


@lru_cache(maxsize=1)
def _capa() -> dict[str, np.ndarray]:
    with np.load(MODELOS / "capa.npz", allow_pickle=False) as z:
        return {k: z[k].astype(np.float32) if z[k].dtype.kind == "f" else z[k] for k in z.files}


def _entrada(foto: Foto) -> np.ndarray:
    chica = cv2.resize(foto, (LADO, LADO), interpolation=cv2.INTER_AREA)
    return (cv2.cvtColor(chica, cv2.COLOR_BGR2RGB).astype(np.float32) / 127.5 - 1).transpose(2, 0, 1)


def convertir(fotos: list[Foto]) -> np.ndarray:
    """Una fila por foto, de largo 1."""
    with _turno:
        filas = [
            _sesion().run(["pooler_output"], {"pixel_values": np.stack([_entrada(f) for f in fotos[i : i + 4]])})[0]
            for i in range(0, len(fotos), 4)
        ]
    e = np.concatenate(filas).astype(np.float32)
    return e / np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-6)


def parecido(fotos: np.ndarray, frases: tuple[str, ...]) -> np.ndarray:
    """Por foto, el parecido con la frase que mejor le queda."""
    e, lugar = _frases()
    return (fotos @ e[[lugar[f] for f in frases]].T).max(axis=1)


def por_frases(fotos: np.ndarray) -> np.ndarray:
    """Por foto, cuánto se parece a las frases de cada producto de `catalogo.visibles()` y a «no se ve ninguno»."""
    grupos = [*(p.frases for p in catalogo.visibles()), catalogo.NADA]
    return FUERZA * np.stack([parecido(fotos, g) for g in grupos], axis=1)


def con_capa(fotos: np.ndarray, capa: dict[str, np.ndarray]) -> np.ndarray:
    x = fotos * ESCALA
    ocultas = np.maximum(x @ capa["entrada"] + capa["umbral"], 0)
    return capa["frases"] * por_frases(fotos) + x @ capa["directa"] + ocultas @ capa["salida"] + capa["base"]


def productos(fotos: np.ndarray) -> np.ndarray:
    """Por foto, una columna por producto de `catalogo.visibles()` y la última para «no se ve ninguno»."""
    puntos = con_capa(fotos, _capa())
    ajuste = _ajuste.get()
    return (puntos if ajuste is None else puntos + fotos * ESCALA @ ajuste) / FUERZA


@contextmanager
def con_ajuste(ajuste: np.ndarray | None) -> Iterator[None]:
    """Mientras dura, `productos` suma lo que se aprendió de las correcciones del panel (`correcciones.py`)."""
    antes = _ajuste.set(ajuste)
    try:
        yield
    finally:
        _ajuste.reset(antes)


def proporciones(parecidos: np.ndarray) -> np.ndarray:
    """Por fila, cuánto le toca a cada opción: suman 1."""
    x = FUERZA * (parecidos - parecidos.max(axis=1, keepdims=True))
    p = np.exp(x)
    return p / p.sum(axis=1, keepdims=True)


def al_dia() -> bool:
    """Las frases y la capa guardadas son las del catálogo."""
    codigos = [*(p.codigo for p in catalogo.visibles()), "ninguno"]
    return list(_frases()[1]) == catalogo.frases() and _capa()["productos"].tolist() == codigos
