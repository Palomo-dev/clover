"""Qué quiere decir una frase: si promete ganar, si apura a comprar o si saca el trato de la aplicación.

`dicho.py` busca las palabras de siempre («ganas seguro»), pero la gente promete sin decirlas: «vaya haciéndole campo
en el garaje». Aquí un modelo de lenguaje abierto (multilingual-e5-small) resume la frase en 384 números y una capa
propia dice a cuáles frases de rifas se parece. Todo corre en el servidor. Medidas en LEEME.md.
"""

import re
from functools import lru_cache
from pathlib import Path

import numpy as np

MODELOS = Path(__file__).parent / "modelos_ia"
CLASES = ("nada", "promesa", "escasez", "contacto")
MINIMO_PALABRAS = 3
MAXIMO_PIEZAS = 64
_INICIO, _FIN, _RARA = 0, 2, 3
_LARGO_PIEZA = 16


@lru_cache(maxsize=1)
def _piezas() -> dict[str, tuple[int, float]]:
    renglones = (MODELOS / "piezas.txt").read_text(encoding="utf-8").splitlines()
    partidos = (r.rsplit(" ", 1) for r in renglones)
    return {p: (i, float(peso)) for i, (p, peso) in enumerate(partidos)}


@lru_cache(maxsize=1)
def _modelo():
    import onnxruntime as ort

    opciones = ort.SessionOptions()
    opciones.intra_op_num_threads = 2
    opciones.enable_cpu_mem_arena = False
    return ort.InferenceSession(str(MODELOS / "e5_small_es_q4.onnx"), opciones, providers=["CPUExecutionProvider"])


@lru_cache(maxsize=1)
def _capa() -> dict[str, np.ndarray]:
    with np.load(MODELOS / "sentido.npz") as d:
        return {k: d[k].astype(np.float32) for k in d.files}


def _partir(palabra: str) -> list[int]:
    """Las piezas que mejor arman la palabra (Viterbi), como las parte el modelo original."""
    piezas, w = _piezas(), "\u2581" + palabra
    mejor = [(0.0, 0, _RARA)] + [(-1e9, 0, _RARA)] * len(w)
    for j in range(1, len(w) + 1):
        for i in range(max(0, j - _LARGO_PIEZA), j):
            cual, peso = piezas.get(w[i:j], (_RARA, -30.0 if j - i == 1 else -1e9))
            if mejor[i][0] + peso > mejor[j][0]:
                mejor[j] = (mejor[i][0] + peso, i, cual)
    salida, j = [], len(w)
    while j:
        salida.append(mejor[j][2])
        j = mejor[j][1]
    return salida[::-1]


def numeros(frase: str) -> np.ndarray:
    """La frase en 384 números, de largo 1. Da igual cómo venga de mayúsculas y puntos: la voz no siempre los trae."""
    limpia = re.sub(r"[^\w ]", "", frase.lower())
    ids = [k for w in ("query:", *limpia.split()) for k in _partir(w)][: MAXIMO_PIEZAS - 2]
    entra = np.array([[_INICIO, *ids, _FIN]], np.int64)
    dado = {"input_ids": entra, "attention_mask": np.ones_like(entra), "token_type_ids": np.zeros_like(entra)}
    v = _modelo().run(None, dado)[0][0].mean(0)
    return v / np.linalg.norm(v)


def parecido(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Qué tanto se parecen, de 0 a 1. Filas de largo 1."""
    return np.exp(a @ b.T - 1)


def centrar(e: np.ndarray, media: np.ndarray) -> np.ndarray:
    c = e - media
    return c / np.linalg.norm(c, axis=-1, keepdims=True)


def notas(e: np.ndarray, capa: dict[str, np.ndarray]) -> np.ndarray:
    """Por frase, cuánto le gana cada clase a «nada», según a cuáles frases de ejemplo se parece."""
    x = parecido(centrar(e, capa["media"]), capa["ejemplos"]) @ capa["pesos"]
    return x[:, 1:] - x[:, :1]


def que_dice(frase: str) -> str:
    """Una de `CLASES`. En la duda, «nada»: para lo directo ya están las reglas de `dicho.py`."""
    if len(frase.split()) < MINIMO_PALABRAS:
        return "nada"
    capa = _capa()
    n = notas(numeros(frase)[None], capa)[0]
    return CLASES[1 + int(n.argmax())] if n.max() >= capa["umbral"] else "nada"
