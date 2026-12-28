"""Reparte los archivos de pruebas en partes parecidas, para correrlas a la vez en máquinas distintas.

    python -m scripts.repartir_pruebas 1 8      # los archivos de la parte 1 de 8, uno por renglón

El reparto sale solo de los archivos que hay: una prueba nueva entra sin tocar nada.
"""

import re
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
_PRUEBA = re.compile(r"^(?:async )?def test_", re.M)


def repartir(partes: int, carpeta: Path = BACKEND / "tests") -> list[list[str]]:
    """El archivo más grande va primero, siempre a la parte que lleva menos pruebas."""
    pesos = {
        f.relative_to(carpeta.parent).as_posix(): len(_PRUEBA.findall(f.read_text(encoding="utf-8")))
        for f in carpeta.rglob("test_*.py")
    }
    salida: list[list[str]] = [[] for _ in range(partes)]
    cargas = [0] * partes
    for archivo in sorted(pesos, key=lambda a: (-pesos[a], a)):
        i = cargas.index(min(cargas))
        salida[i].append(archivo)
        cargas[i] += pesos[archivo]
    return [sorted(p) for p in salida]


if __name__ == "__main__":
    parte, partes = int(sys.argv[1]), int(sys.argv[2])
    print("\n".join(repartir(partes)[parte - 1]))
