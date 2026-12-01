"""Timbre en memoria: avisa a las conexiones de tiempo real de ESTE proceso que hay algo nuevo en la base.

No lleva datos (la base es la fuente): solo un contador que sube después de cada confirmación. Las conexiones
consultan la base cuando el contador cambia o, si no cambia, cada pocos segundos (así también ven lo que
escribieron otras réplicas).
"""

import threading

_candado = threading.Lock()
_version = 0


def tocar() -> None:
    global _version
    with _candado:
        _version += 1


def version() -> int:
    return _version
