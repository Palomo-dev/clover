"""¿Este video ya lo había subido otro rifador? Se mira en dos pasos (medido en `modelos_ia/LEEME.md`):

1. `candidatos`: con los números que ya sacó el modelo de cada foto. Rápido, pero dos motos iguales se parecen mucho.
2. `la_misma_foto`: puntos de la imagen que casan en la misma posición. Aguanta recortes, letreros y el video volteado,
   y separa dos fotos distintas del mismo modelo.

No rechaza nada: si casan `PAREJAS` fotos, el semáforo le muestra los dos videos a una persona.
"""

from collections.abc import Sequence

import cv2
import numpy as np

from app.modulos.identidad.imagen import Foto, reducir

PARECIDAS = 0.84  # dos fotos que pueden ser la misma
PARTE = 0.34  # qué parte del video tiene que parecerse para mirarlo de cerca
PAREJAS = 3
PROBAR = 6
LADO = 480
PUNTOS, PROPORCION, CASAN = 400, 0.72, 15


def empacar(e: np.ndarray) -> bytes:
    """Un byte por número. La escala de cada fila no importa: solo se compara la dirección."""
    e = np.atleast_2d(e)
    return np.round(e / np.maximum(np.abs(e).max(axis=1, keepdims=True), 1e-9) * 127).astype(np.int8).tobytes()


def abrir(datos: bytes, largo: int) -> np.ndarray:
    e = np.frombuffer(datos, dtype=np.int8).reshape(-1, largo).astype(np.float32)
    return e / np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-6)


def parejas(mias: np.ndarray, otras: np.ndarray) -> list[tuple[int, int]]:
    """Las fotos que se parecen, de la que más a la que menos y sin repetir. Vacío si es muy poca parte del video."""
    s = mias @ otras.T
    if float((s.max(axis=1) >= PARECIDAS).mean()) < PARTE:
        return []
    salida: list[tuple[int, int]] = []
    for lugar in np.argsort(-s, axis=None):
        i, j = (int(x) for x in np.unravel_index(lugar, s.shape))
        if s[i, j] < PARECIDAS or len(salida) == PROBAR:
            break
        if all(i != a and j != b for a, b in salida):
            salida.append((i, j))
    return salida


def _puntos(foto: Foto) -> tuple[Sequence[cv2.KeyPoint], np.ndarray | None]:
    gris = cv2.cvtColor(reducir(foto, LADO), cv2.COLOR_BGR2GRAY)
    return cv2.SIFT.create(PUNTOS).detectAndCompute(gris, None)  # type: ignore[call-overload,no-any-return]


def _casan(a: Foto, b: Foto) -> int:
    (ka, da), (kb, db) = _puntos(a), _puntos(b)
    if da is None or db is None or min(len(ka), len(kb)) < 8:
        return 0
    dos = [x for x in cv2.BFMatcher().knnMatch(da, db, k=2) if len(x) == 2]
    buenos = [x for x, segundo in dos if x.distance < PROPORCION * segundo.distance]
    if len(buenos) < 8:
        return 0
    de = np.array([ka[x.queryIdx].pt for x in buenos], np.float32)
    a_ = np.array([kb[x.trainIdx].pt for x in buenos], np.float32)
    _, sirven = cv2.estimateAffinePartial2D(de, a_, ransacReprojThreshold=5)
    return 0 if sirven is None else int(sirven.sum())


def la_misma_foto(a: Foto, b: Foto) -> bool:
    return _casan(a, b) >= CASAN or _casan(a, np.ascontiguousarray(b[:, ::-1])) >= CASAN


def es_copia(mias: Sequence[Foto], otras: Sequence[Foto], cuales: Sequence[tuple[int, int]]) -> bool:
    n = 0
    for vistas, (i, j) in enumerate(cuales):
        if n + len(cuales) - vistas < PAREJAS:
            return False
        n += la_misma_foto(mias[i], otras[j])
        if n >= PAREJAS:
            return True
    return False
