"""¿Lo que sale en el video es lo mismo de las fotos del premio que ya aprobó una persona?

Sirve para cualquier premio, también los que no están en el catálogo. Compara los números que el modelo saca de cada
foto (medido en `modelos_ia/LEEME.md`). Separa muy bien un producto de otro, pero no un modelo de otro del mismo
producto (dos motos, dos iPhone): por eso confirma el premio, pero nunca dice qué modelo es ni acusa a nadie.

Solo ayuda: si el reconocedor ve otro producto, manda él (`contenido._comparar`), y mientras el interruptor
`soc_revisor_usa_fotos_aprobadas` esté apagado no da por seguro ningún premio.
"""

import numpy as np

MEJORES = 3  # la nota es el promedio de las fotos del video que más se parecen
FOTOS = 6  # cuántas fotos aprobadas se miran de cada premio
# Con más fotos aprobadas es más fácil que otra cosa se parezca a alguna: cada vez que se doblan, se pide esto de más.
# Medido con el examen fijo: el parecido que solo pasan 5 de cada 100 productos ajenos es 0,718 con una foto y 0,766 con
# seis.
POR_DOBLAR = 0.018
# Del parecido a la seguridad, en puntos básicos. 9.000 queda donde pasa menos del 5 % de los productos de la misma
# categoría. El tope no llega a 10.000 porque se midió con fotos, no con videos de celular.
NOTA = ((0.56, 0), (0.625, 6500), (0.69, 8000), (0.725, 9000), (0.76, 9700), (0.8, 9800))
SE_VE = 0.625  # desde aquí, en esa foto del video sale el premio (por foto, menos de 1 de cada 100 engaña)
SE_VE_CLARO = 0.69  # hay que verlo así en dos fotos separadas: con 0,625, dos seguidas bastaban 3,6 % de las veces
PARTE = 1 / 3  # de todas las fotos del video, en cuántas tiene que salir
DE_LO_QUE_SE_VE = 1 / 2  # de las fotos donde se ve algún producto, cuántas tienen que ser el premio
POCAS_PB = 8000  # tope si sale en menos: pasó un momento o alguien mostró la foto
IGUALES = 0.7  # las fotos de dos premios se parecen tanto que no se sabe cuál de los dos sale


def _pb(parecido: float) -> int:
    x, y = zip(*NOTA, strict=True)
    return round(float(np.interp(parecido, x, y)))


def _confunden(aprobadas: dict[str, np.ndarray]) -> set[str]:
    ids = list(aprobadas)
    pares = [(a, b) for i, a in enumerate(ids) for b in ids[i + 1 :]]
    return {x for a, b in pares if float((aprobadas[a] @ aprobadas[b].T).max()) >= IGUALES for x in (a, b)}


def parecido(e: np.ndarray, fotos: np.ndarray) -> np.ndarray:
    """Por foto del video, cuánto se parece a la que más se le parece de las aprobadas, sin premiar que sean muchas."""
    return (e @ fotos.T).max(axis=1) - POR_DOBLAR * np.log2(len(fotos))


def comparar(
    e: np.ndarray,
    segundos: np.ndarray,
    duracion: int,
    aprobadas: dict[str, np.ndarray],
    se_ve_algo: dict[str, np.ndarray] | None = None,
) -> dict[str, tuple[int, int, int]]:
    """Por premio: desde, hasta y seguridad. `e` y `aprobadas`: una fila por foto, de largo 1. Los premios del mismo
    combo que se ven iguales no se separan: lo dice una persona. `se_ve_algo`: por premio, en qué fotos del video ve el
    reconocedor algún producto de su clase."""
    confunden = _confunden(aprobadas)
    medio = duracion / len(e) / 2
    salida = {}
    parecidos = {i: parecido(e, f) for i, f in aprobadas.items()}
    for ident in aprobadas:
        if ident in confunden:
            continue
        s = parecidos[ident]
        seguridad = _pb(float(np.sort(s)[-MEJORES:].mean()))
        donde = np.flatnonzero(s >= SE_VE)
        if not seguridad or not len(donde):
            continue
        de_otro = np.any([x >= SE_VE for i, x in parecidos.items() if i != ident] or [np.zeros(len(e), bool)], axis=0)
        algo = (s >= SE_VE) | ((se_ve_algo or {}).get(ident, np.zeros(len(e), bool)) & ~de_otro)
        if len(donde) < max(PARTE * len(e), DE_LO_QUE_SE_VE * int(algo.sum())):
            seguridad = min(seguridad, POCAS_PB)
        claras = np.flatnonzero(s >= SE_VE_CLARO)
        if not len(claras) or claras[-1] - claras[0] < 2:  # un solo momento
            seguridad = min(seguridad, POCAS_PB)
        tramo = max(np.split(donde, np.flatnonzero(np.diff(donde) > 2) + 1), key=len)
        desde = max(0, round(float(segundos[tramo[0]]) - medio))
        hasta = min(duracion, max(desde + 1, round(float(segundos[tramo[-1]]) + medio)))
        salida[ident] = (desde, hasta, seguridad)
    return salida
