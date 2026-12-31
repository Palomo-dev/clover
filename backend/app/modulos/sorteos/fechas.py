"""La fecha del sorteo que vale hoy.

Con lotería, si el sorteo se pasa para otro día la nueva queda en `rifas.fecha_sorteo` (y la de antes, en
`cambios_fecha_sorteo`). Con número aleatorio, o si salió un número sin vender, queda en el sorteo programado.
"""

import uuid
from collections.abc import Iterable
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from app.core import reloj
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import CambioFechaSorteo, EstadoCambioFecha, EstadoSorteo, Sorteo

ESPERAN_SORTEO = (EstadoRifa.VENTAS_CERRADAS, EstadoRifa.GANADOR_NO_VENDIDO)
# Con boletos en la calle y sin resultado todavía.
ANTES_DEL_SORTEO = (EstadoRifa.EN_VENTA, *ESPERAN_SORTEO)


def programada(db: Session, rifa: Rifa) -> datetime | None:
    """La del sorteo programado, solo si la rifa ya cerró ventas y espera sorteo."""
    if rifa.estado not in ESPERAN_SORTEO:
        return None
    return db.scalar(
        select(Sorteo.fecha_sorteo).where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO)
    )


def vigente(db: Session, rifa: Rifa) -> datetime | None:
    return programada(db, rifa) or rifa.fecha_sorteo


def cambios(db: Session, rifas: Iterable[uuid.UUID]) -> dict[uuid.UUID, CambioFechaSorteo]:
    """El último cambio de fecha de cada rifa."""
    filas = db.scalars(
        select(CambioFechaSorteo)
        .where(CambioFechaSorteo.rifa_id.in_(list(rifas)), CambioFechaSorteo.estado == EstadoCambioFecha.APLICADO)
        .order_by(CambioFechaSorteo.hecho_en)
    )
    return {c.rifa_id: c for c in filas}


def para_publico(rifa: Rifa, cambio: CambioFechaSorteo | None, vale: datetime | None) -> dict[str, Any] | None:
    """La fecha de antes y el motivo, para la página de la rifa y el boleto. Solo mientras espera el sorteo."""
    if cambio is None or cambio.despues != vale or rifa.estado not in ANTES_DEL_SORTEO:
        return None
    return {
        "antes": cambio.antes.astimezone(reloj.ZONA_NEGOCIO),
        "motivo": cambio.motivo,
        "enlace": cambio.enlace,
    }


def al_emitir(db: Session, rifa: Rifa, emitido_en: datetime | None) -> datetime | None:
    """La que decía la rifa cuando se emitió ese boleto: la huella sellada lleva esa y no cambia nunca."""
    if emitido_en is None:
        return rifa.fecha_sorteo
    antes = db.scalar(
        select(CambioFechaSorteo.antes)
        .where(
            CambioFechaSorteo.rifa_id == rifa.id,
            CambioFechaSorteo.estado == EstadoCambioFecha.APLICADO,
            CambioFechaSorteo.intento == 1,
            CambioFechaSorteo.hecho_en > emitido_en,
        )
        .order_by(CambioFechaSorteo.hecho_en)
        .limit(1)
    )
    return antes or rifa.fecha_sorteo


def vigente_sql() -> ColumnElement[datetime]:
    """Lo mismo para una consulta sobre `Rifa` que ya filtró por estado."""
    nueva = (
        select(Sorteo.fecha_sorteo)
        .where(Sorteo.rifa_id == Rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO)
        .correlate(Rifa)
        .scalar_subquery()
    )
    return func.coalesce(nueva, Rifa.fecha_sorteo)
