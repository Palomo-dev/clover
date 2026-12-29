"""El modelo abierto que compara una foto con frases (SigLIP 2 de Google, en ONNX; ver `modelos_ia/LEEME.md`).

Corre en el procesador de este servidor. Las frases del catálogo ya vienen convertidas en números (`frases.npz`): aquí
solo se convierte la foto y se mide qué tan cerca queda de cada una.
"""

import threading
from functools import lru_cache
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from app.modulos.identidad.imagen import Foto
from app.modulos.social_contenido.vision import catalogo

MODELOS = Path(__file__).parent / "modelos_ia"
ARCHIVO = "siglip2_base_patch16_224_q4.onnx"
LADO = 224
FUERZA = 100.0  # de parecidos (0,05 a 0,15) a proporciones que suman 1
VERSION = 1  # sube al cambiar el modelo, las frases o las reglas: los videos se vuelven a mirar
_turno = threading.Lock()


@lru_cache(maxsize=1)
def _sesion() -> Any:
    import onnxruntime as ort

    ort.disable_telemetry_events()
    opciones = ort.SessionOptions()
    opciones.intra_op_num_threads = 2  # comparte el procesador con las peticiones
    opciones.inter_op_num_threads = 1
    return ort.InferenceSession(str(MODELOS / ARCHIVO), opciones, providers=["CPUExecutionProvider"])


@lru_cache(maxsize=1)
def _frases() -> tuple[np.ndarray, dict[str, int]]:
    with np.load(MODELOS / "frases.npz", allow_pickle=False) as z:
        return z["e"], {str(f): i for i, f in enumerate(z["f"])}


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


def proporciones(parecidos: np.ndarray) -> np.ndarray:
    """Por fila, cuánto le toca a cada opción: suman 1."""
    x = FUERZA * (parecidos - parecidos.max(axis=1, keepdims=True))
    p = np.exp(x)
    return p / p.sum(axis=1, keepdims=True)


def al_dia() -> bool:
    """Las frases guardadas son las del catálogo."""
    return list(_frases()[1]) == catalogo.frases()
