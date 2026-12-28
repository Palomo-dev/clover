"""Lo que tienen en común los proveedores de afuera (pasarela, banco): cómo se eligen y cómo hablan con Clover.

    elegir(nombre, registro, sin_proveedor)     el configurado, o `sin_proveedor` si falta uno real en producción
    leer_firmado(cuerpo, firma, secreto)        aviso HMAC-SHA256 en el formato propio de Clover (los simulados)

Cada proveedor traduce sus avisos a `Aviso`, con las palabras de Clover. Lo que diga lo aplica siempre el módulo dueño
del dinero, nunca el proveedor.
"""

import json
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.core.config import obtener_settings
from app.core.seguridad import firma_valida


class OrdenRechazada(Exception):
    """El proveedor CONFIRMÓ que no va a hacer lo que se le pidió. Cualquier otro error significa «no se sabe»: la orden
    se repite con la misma referencia, y el proveedor debe reconocerla y no hacerla dos veces."""

    def __init__(self, motivo: str) -> None:
        super().__init__(motivo)
        self.motivo = motivo


class FirmaInvalida(Exception):
    """El aviso no lo mandó el proveedor."""


class AvisoIlegible(Exception):
    """La firma es buena, pero al aviso le falta algo para entenderlo."""


IGNORADO = "ignorado"


@dataclass(frozen=True)
class Aviso:
    evento_id: str  # el del proveedor: repetirlo no repite efectos
    tipo: str  # pago | devolucion | contracargo | contracargo_resuelto | transferencia | ignorado
    datos: dict[str, Any] = field(default_factory=dict)  # con los nombres de Clover (ver pagos/pasarela.py y banco)


class _Proveedor(Protocol):
    nombre: str
    real: bool


def elegir[T: _Proveedor, N](
    nombre: str, registro: Mapping[str, Callable[[], T]], sin_proveedor: Callable[[], N]
) -> T | N:
    """Nunca simula en silencio: un nombre que no existe, o uno simulado en producción, es «no hay proveedor»."""
    crear = registro.get(nombre)
    if crear is None:
        return sin_proveedor()
    proveedor = crear()
    return proveedor if proveedor.real or not obtener_settings().es_produccion else sin_proveedor()


def leer_firmado(cuerpo: bytes, firma: str | None, secreto: str) -> dict[str, Any]:
    if not firma_valida(cuerpo, firma or "", secreto):
        raise FirmaInvalida
    try:
        aviso = json.loads(cuerpo)
        aviso["evento_id"] = str(aviso["evento_id"])
    except (ValueError, KeyError, TypeError) as e:
        raise AvisoIlegible from e
    return aviso
