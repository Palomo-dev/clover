"""La cuenta que elige a quienes reciben un regalo. Sin base de datos: cualquiera la repite.

    huella_lista(codigo, claves)       SHA-256 de {"claves": [...], "regalo": "RG-0142-3", "version": "regalos-1.0"}
    puestos(huella, numero, total)     los puestos, en el orden en que salen (los que sobran son suplentes)

Un puesto es SHA-256("clover-regalos-1.0|huella|número|i") mod total + 1, con i = 0, 1, 2…; si sale uno repetido se
pasa al siguiente. La huella existe antes de pedir el número y nadie elige el número: ni el rifador ni Clover.
"""

import hashlib
from collections.abc import Iterator

from app.modulos.transparencia import comun as transparencia

VERSION = "regalos-1.0"
FORMULA = "sha256('clover-regalos-1.0|' + huella + '|' + número + '|' + i) mod participantes + 1, sin repetir"


def contenido_lista(codigo: str, claves: list[str]) -> dict[str, object]:
    return {"version": VERSION, "regalo": codigo, "claves": claves}


def huella_lista(codigo: str, claves: list[str]) -> str:
    return transparencia.huella_de(contenido_lista(codigo, claves))


def puestos(huella: str, numero: int | str, total: int) -> Iterator[int]:
    vistos: set[int] = set()
    i = 0
    while len(vistos) < total:
        cuenta = hashlib.sha256(f"clover-{VERSION}|{huella}|{numero}|{i}".encode()).digest()
        puesto = int.from_bytes(cuenta, "big") % total + 1
        i += 1
        if puesto not in vistos:
            vistos.add(puesto)
            yield puesto


def primeros(huella: str, numero: int | str, total: int, cuantos: int) -> list[int]:
    salida: list[int] = []
    for p in puestos(huella, numero, total):
        if len(salida) == cuantos:
            break
        salida.append(p)
    return salida
