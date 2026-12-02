"""Árbol de Merkle de un lote de huellas (norma §7: «se incluye en un árbol de Merkle»).

Con separación de dominios, como RFC 6962:
- hoja  = SHA-256(0x00 ‖ huella)
- nodo  = SHA-256(0x01 ‖ izquierda ‖ derecha)
- si un nivel tiene un número impar de nodos, el último sube tal cual (no se duplica: evita el problema de los
  árboles con hojas repetidas).

La prueba de pertenencia de una hoja es la lista de hermanos, de abajo hacia arriba, cada uno con su lado
(«izq» si el hermano va a la izquierda). Cualquiera la verifica con `verificar`, sin Clover.
"""

import hashlib
from typing import TypedDict


class Paso(TypedDict):
    lado: str  # "izq" | "der": dónde va el hermano
    hash: str  # hex


def hoja(huella_hex: str) -> bytes:
    return hashlib.sha256(b"\x00" + bytes.fromhex(huella_hex)).digest()


def nodo(izq: bytes, der: bytes) -> bytes:
    return hashlib.sha256(b"\x01" + izq + der).digest()


def construir(huellas: list[str]) -> tuple[str, list[list[Paso]]]:
    """Raíz (hex) y la prueba de cada huella, en el mismo orden."""
    if not huellas:
        raise ValueError("Un lote necesita al menos una huella")
    nivel = [hoja(h) for h in huellas]
    # posiciones[i] = índice actual de la hoja i en el nivel en curso
    posiciones = list(range(len(huellas)))
    pruebas: list[list[Paso]] = [[] for _ in huellas]
    while len(nivel) > 1:
        siguiente: list[bytes] = []
        for i in range(0, len(nivel), 2):
            if i + 1 < len(nivel):
                siguiente.append(nodo(nivel[i], nivel[i + 1]))
            else:
                siguiente.append(nivel[i])
        for k, pos in enumerate(posiciones):
            if pos % 2 == 0:
                if pos + 1 < len(nivel):
                    pruebas[k].append({"lado": "der", "hash": nivel[pos + 1].hex()})
            else:
                pruebas[k].append({"lado": "izq", "hash": nivel[pos - 1].hex()})
            posiciones[k] = pos // 2
        nivel = siguiente
    return nivel[0].hex(), pruebas


def raiz_desde(huella_hex: str, prueba: list[Paso]) -> str:
    actual = hoja(huella_hex)
    for paso in prueba:
        hermano = bytes.fromhex(paso["hash"])
        actual = nodo(hermano, actual) if paso["lado"] == "izq" else nodo(actual, hermano)
    return actual.hex()


def verificar(huella_hex: str, prueba: list[Paso], raiz_hex: str) -> bool:
    try:
        return raiz_desde(huella_hex, prueba) == raiz_hex.lower()
    except (ValueError, KeyError, TypeError):
        return False
