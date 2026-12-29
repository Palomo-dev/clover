"""Quita del video el lugar donde se grabó, antes de guardarlo.

    sin_lugar(origen)     # cambia el archivo en su sitio, sin moverle un solo byte de lugar

Los celulares escriben las coordenadas en la ficha del video (`moov`): como texto ISO 6709 («+06.2442-075.5812/») o en
una caja `loci`. El texto queda en ceros y la caja, como espacio libre: el video pesa y se ve igual.
"""

import re
from collections.abc import Iterator
from typing import BinaryIO

_COORDENADAS = re.compile(rb"[+-]\d{2,6}(?:\.\d+)?[+-]\d{3,7}(?:\.\d+)?(?:[+-]\d+(?:\.\d+)?)?(?:CRS[A-Za-z0-9_:]+)?/")
_CIFRA = re.compile(rb"\d")
_LOCI = re.compile(rb"(....)loci", re.DOTALL)
_FICHA_MAXIMA = 32 * 1024 * 1024  # la de un video de 100 MB no llega a 2 MB


def _fichas(origen: BinaryIO) -> Iterator[tuple[int, int]]:
    """Dónde empieza y cuánto mide cada caja `moov` o `meta` de primer nivel."""
    total = origen.seek(0, 2)
    lugar = 0
    while lugar + 8 <= total:
        origen.seek(lugar)
        cabeza = origen.read(16)
        mide, tipo = int.from_bytes(cabeza[:4], "big"), cabeza[4:8]
        if mide == 1:
            mide = int.from_bytes(cabeza[8:16], "big")
        elif mide == 0:
            mide = total - lugar
        if mide < 8:
            return
        if tipo in (b"moov", b"meta", b"udta"):
            yield lugar, min(mide, total - lugar, _FICHA_MAXIMA)
        lugar += mide


def _limpia(ficha: bytes) -> bytes:
    ficha = _COORDENADAS.sub(lambda m: _CIFRA.sub(b"0", m.group()), ficha)
    salida = bytearray(ficha)
    for m in _LOCI.finditer(ficha):
        mide = int.from_bytes(m.group(1), "big")
        if 16 <= mide <= min(1024, len(ficha) - m.start()):
            salida[m.start() + 4 : m.start() + mide] = b"free" + bytes(mide - 8)
    return bytes(salida)


def sin_lugar(origen: BinaryIO) -> None:
    for lugar, mide in list(_fichas(origen)):
        origen.seek(lugar)
        ficha = origen.read(mide)
        limpia = _limpia(ficha)
        if limpia != ficha:
            origen.seek(lugar)
            origen.write(limpia)
    origen.seek(0)
