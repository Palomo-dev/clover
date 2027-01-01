"""¿Lo que sale en el video es lo mismo de las fotos del premio que ya aprobó una persona?

Sirve para cualquier premio, también los que no están en el catálogo. Compara los números que el modelo saca de cada
foto (medido en `modelos_ia/LEEME.md`). Separa muy bien un producto de otro, pero no un modelo de otro del mismo
producto (dos motos, dos iPhone): por eso confirma el premio, pero nunca dice qué modelo es ni acusa a nadie.
"""

import numpy as np

MEJORES = 3  # la nota es el promedio de las fotos del video que más se parecen
FOTOS = 6  # cuántas fotos aprobadas se miran de cada premio
# Del parecido a la seguridad, en puntos básicos, suponiendo que uno de cada diez videos muestra otra cosa. El tope
# queda por debajo de lo medido (9.980) porque se midió con fotos, no con videos de celular.
NOTA = ((0.56, 0), (0.625, 6500), (0.655, 8000), (0.685, 9200), (0.715, 9700), (0.76, 9800))
SE_VE = 0.625  # desde aquí, en esa foto del video sale el premio (por foto, menos de 1 de cada 100 engaña)
IGUALES = 0.7  # las fotos de dos premios se parecen tanto que no se sabe cuál de los dos sale


def _pb(parecido: float) -> int:
    x, y = zip(*NOTA, strict=True)
    return round(float(np.interp(parecido, x, y)))


def _confunden(aprobadas: dict[str, np.ndarray]) -> set[str]:
    ids = list(aprobadas)
    pares = [(a, b) for i, a in enumerate(ids) for b in ids[i + 1 :]]
    return {x for a, b in pares if float((aprobadas[a] @ aprobadas[b].T).max()) >= IGUALES for x in (a, b)}


def comparar(
    e: np.ndarray, segundos: np.ndarray, duracion: int, aprobadas: dict[str, np.ndarray]
) -> dict[str, tuple[int, int, int]]:
    """Por premio: desde, hasta y seguridad. `e` y `aprobadas`: una fila por foto, de largo 1. Los premios del mismo
    combo que se ven iguales no se separan: lo dice una persona."""
    confunden = _confunden(aprobadas)
    medio = duracion / len(e) / 2
    salida = {}
    for ident, fotos in aprobadas.items():
        if ident in confunden:
            continue
        s = (e @ fotos.T).max(axis=1)
        seguridad = _pb(float(np.sort(s)[-MEJORES:].mean()))
        donde = np.flatnonzero(s >= SE_VE)
        if not seguridad or not len(donde):
            continue
        tramo = max(np.split(donde, np.flatnonzero(np.diff(donde) > 2) + 1), key=len)
        desde = max(0, round(float(segundos[tramo[0]]) - medio))
        hasta = min(duracion, max(desde + 1, round(float(segundos[tramo[-1]]) + medio)))
        salida[ident] = (desde, hasta, seguridad)
    return salida
