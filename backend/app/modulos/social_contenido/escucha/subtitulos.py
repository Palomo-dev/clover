"""Los subtítulos de un video: lo que se oyó, en renglones que se alcanzan a leer, y lo que hay que revisar."""

import math
from collections.abc import Sequence
from dataclasses import dataclass

from .dicho import PAUSA, Hallado, en_voz
from .voz import Palabra

LARGO = 64  # letras por subtítulo: dos renglones en un celular


@dataclass(frozen=True)
class Subtitulo:
    segundo: int
    texto: str
    hallados: tuple[Hallado, ...] = ()

    @property
    def tiempo(self) -> str:
        return reloj(self.segundo)


def reloj(segundo: int) -> str:
    return f"{segundo // 60:02d}:{segundo % 60:02d}"


def _oraciones(palabras: Sequence[Palabra]) -> list[tuple[int, int]]:
    salida, desde = [], 0
    for i, p in enumerate(palabras):
        ultima = i + 1 == len(palabras)
        if ultima or p.texto[-1:] in tuple(".?!") or palabras[i + 1].segundo - p.segundo >= PAUSA:
            salida.append((desde, i + 1))
            desde = i + 1
    return salida


def _partir(palabras: Sequence[Palabra], desde: int, hasta: int) -> list[tuple[int, int]]:
    """Una frase larga va en pedazos parejos, para que no quede una palabra sola al final."""
    largo = sum(len(p.texto) + 1 for p in palabras[desde:hasta]) - 1
    parte = largo / math.ceil(largo / LARGO)
    salida, a, va = [], desde, 0
    for i in range(desde, hasta):
        mide = len(palabras[i].texto) + 1
        if i > a and va + mide / 2 > parte * (len(salida) + 1):
            salida.append((a, i))
            a = i
        va += mide
    return [*salida, (a, hasta)]


def armar(palabras: Sequence[Palabra]) -> list[Subtitulo]:
    hallados = en_voz(palabras)
    tramos: list[tuple[int, int]] = []
    for a, b in (t for o in _oraciones(palabras) for t in _partir(palabras, *o)):
        if tramos and int(palabras[tramos[-1][0]].segundo) == int(palabras[a].segundo):  # dos no salen a la vez
            tramos[-1] = (tramos[-1][0], b)
        else:
            tramos.append((a, b))
    return [
        Subtitulo(
            int(palabras[a].segundo),
            " ".join(p.texto for p in palabras[a:b]),
            tuple(h for h in hallados if h.desde < b and h.hasta > a),
        )
        for a, b in tramos
    ]
