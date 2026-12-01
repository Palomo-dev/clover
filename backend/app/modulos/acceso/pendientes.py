"""A2 · Pendientes de las colas del panel, con consultas de SOLO LECTURA (no escribe en la bitácora).

pendientes(db) -> dict   # {A3, A4, A5, A6, aprobaciones: {pendientes, vencen_hoy, vencidos, mas_antiguo}}

- A3: verificaciones en revisión manual; plazo = `respuesta_estimada_en` de la verificación.
- A4: rifas en revisión; mas_antiguo = última llegada a «en_revision» (historial). Sin plazo en los parámetros
  todavía (vencen_hoy = null).
- A5: rifas aprobadas por radicar; mas_antiguo = cuándo se aprobaron. Sin plazo en los parámetros (null).
- A6: sorteos programados sin confirmar; vencen hoy = los de hoy; vencidos = fecha ya pasada.
- aprobaciones: dobles aprobaciones pendientes.
"""

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.rifadores.modelos import EstadoVerificacion, VerificacionIdentidad
from app.modulos.rifas.modelos import EstadoRifa, HistorialEstadoRifa, Rifa
from app.modulos.sorteos.modelos import EstadoSorteo, Sorteo


def _hoy() -> tuple[datetime, datetime, datetime]:
    ahora = reloj.ahora()
    inicio = reloj.en_bogota(ahora.date(), datetime.min.time())
    return ahora, inicio, inicio + timedelta(days=1)


def _cola_con_plazo(db: Session, modelo: Any, filtro: Any, plazo: Any, desde: Any) -> dict[str, Any]:
    ahora, inicio, fin = _hoy()
    total, hoy, vencidos, antiguo = db.execute(
        select(
            func.count(),
            func.count().filter(plazo >= inicio, plazo < fin),
            func.count().filter(plazo < ahora),
            func.min(desde),
        )
        .select_from(modelo)
        .where(filtro)
    ).one()
    return {"pendientes": total, "vencen_hoy": hoy, "vencidos": vencidos, "mas_antiguo": antiguo}


def _rifas_en(db: Session, estado: str) -> dict[str, Any]:
    llegada = (
        select(HistorialEstadoRifa.rifa_id, func.max(HistorialEstadoRifa.ocurrido_en).label("llegada"))
        .where(HistorialEstadoRifa.hacia == estado)
        .group_by(HistorialEstadoRifa.rifa_id)
        .subquery()
    )
    total, antiguo = db.execute(
        select(func.count(), func.min(func.coalesce(llegada.c.llegada, Rifa.enviada_en, Rifa.creada_en)))
        .select_from(Rifa)
        .outerjoin(llegada, llegada.c.rifa_id == Rifa.id)
        .where(Rifa.estado == estado)
    ).one()
    return {"pendientes": total, "vencen_hoy": None, "vencidos": None, "mas_antiguo": antiguo}


def pendientes(db: Session) -> dict[str, Any]:
    a3 = _cola_con_plazo(
        db,
        VerificacionIdentidad,
        VerificacionIdentidad.estado == EstadoVerificacion.EN_REVISION_MANUAL,
        VerificacionIdentidad.respuesta_estimada_en,
        VerificacionIdentidad.enviada_en,
    )
    a6 = _cola_con_plazo(db, Sorteo, Sorteo.estado == EstadoSorteo.PROGRAMADO, Sorteo.fecha_sorteo, Sorteo.fecha_sorteo)
    total, antiguo = db.execute(
        select(func.count(), func.min(Aprobacion.pedida_en)).where(Aprobacion.estado == EstadoAprobacion.PENDIENTE)
    ).one()
    return {
        "A3": a3,
        "A4": _rifas_en(db, EstadoRifa.EN_REVISION),
        "A5": _rifas_en(db, EstadoRifa.APROBADA),
        "A6": a6,
        "aprobaciones": {"pendientes": total, "vencen_hoy": None, "vencidos": None, "mas_antiguo": antiguo},
        "calculado_en": reloj.ahora(),
    }
