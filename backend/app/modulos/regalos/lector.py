"""Lee la foto o el comprobante que sube el rifador: cuánto dice, qué fecha tiene y a dónde llegó.

Hoy solo existe el simulado (ensayo y pruebas). En producción no hay lector contratado: `leer` devuelve None y la prueba
la mira una persona. La lectura nunca se escribe en registros ni eventos."""

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from app.core import reloj
from app.core.config import obtener_settings


@dataclass(frozen=True)
class Lectura:
    legible_pb: int
    valor: int | None = None  # None: la prueba no muestra un valor (una foto del producto)
    fecha: datetime | None = None
    destino: str | None = None


class Lector(Protocol):
    def leer(self, referencia: str, esperado: dict[str, Any]) -> Lectura | None: ...


class LectorSimulado:
    """Todo coincide, salvo lo que se fije con `fijar(referencia, Lectura | None)`."""

    def __init__(self) -> None:
        self._fijas: dict[str, Lectura | None] = {}

    def fijar(self, referencia: str, lectura: Lectura | None) -> None:
        self._fijas[referencia] = lectura

    def limpiar(self) -> None:
        self._fijas.clear()

    def leer(self, referencia: str, esperado: dict[str, Any]) -> Lectura | None:
        if referencia in self._fijas:
            return self._fijas[referencia]
        return Lectura(9_600, esperado.get("valor"), reloj.ahora(), esperado.get("destino"))


class SinLector:
    def leer(self, referencia: str, esperado: dict[str, Any]) -> Lectura | None:
        return None


simulado = LectorSimulado()


def lector() -> Lector:
    return SinLector() if obtener_settings().es_produccion else simulado
