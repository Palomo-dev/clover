"""Reportes de fiscalización que aporta un módulo integrado, sin que nadie lo importe.

    registrar(ReporteFiscal("boletos-sellados", "Boletos sellados", campos, filas))   # el dueño, en `al_iniciar`
    de("boletos-sellados") -> ReporteFiscal | None                                    # soporte_control, al exportar

Salen por la misma ruta que los demás (`POST /fiscalizacion/exportaciones`), en PDF, Excel y CSV, con el mismo registro
de quién los pidió y su huella.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.documentos.archivos import Campo
from app.modulos.rifas.modelos import Rifa


@dataclass(frozen=True)
class ReporteFiscal:
    """`filas(db, rifas, desde, hasta)`: las de esas rifas (ya son solo las que la autoridad puede ver y cumplen los
    filtros), con `hasta` sin incluir y las horas en hora de Colombia."""

    clave: str
    titulo: str
    campos: list[Campo]
    filas: Callable[[Session, list[Rifa], datetime | None, datetime | None], list[dict[str, Any]]]


_REPORTES: dict[str, ReporteFiscal] = {}


def registrar(reporte: ReporteFiscal) -> None:
    """Idempotente."""
    _REPORTES[reporte.clave] = reporte


def de(clave: str) -> ReporteFiscal | None:
    return _REPORTES.get(clave)


def claves() -> list[str]:
    return list(_REPORTES)
