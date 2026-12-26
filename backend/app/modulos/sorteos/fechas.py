"""La fecha del sorteo que vale hoy.

`rifas.fecha_sorteo` es la que se aprobó y no cambia. Si el sorteo se pasó para otro día o salió un número sin
vender, la nueva queda en el sorteo programado.
"""

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import EstadoSorteo, Sorteo

ESPERAN_SORTEO = (EstadoRifa.VENTAS_CERRADAS, EstadoRifa.GANADOR_NO_VENDIDO)


def programada(db: Session, rifa: Rifa) -> datetime | None:
    """La del sorteo programado, solo si la rifa ya cerró ventas y espera sorteo."""
    if rifa.estado not in ESPERAN_SORTEO:
        return None
    return db.scalar(
        select(Sorteo.fecha_sorteo).where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO)
    )


def vigente(db: Session, rifa: Rifa) -> datetime | None:
    return programada(db, rifa) or rifa.fecha_sorteo


def vigente_sql() -> ColumnElement[datetime]:
    """Lo mismo para una consulta sobre `Rifa` que ya filtró por estado."""
    nueva = (
        select(Sorteo.fecha_sorteo)
        .where(Sorteo.rifa_id == Rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO)
        .correlate(Rifa)
        .scalar_subquery()
    )
    return func.coalesce(nueva, Rifa.fecha_sorteo)
