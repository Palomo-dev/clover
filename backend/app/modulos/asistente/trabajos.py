"""Trabajos en segundo plano del asistente (los registra `registro.py`; cada uno hace su commit e idempotente)."""

from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.catalogo import servicio as catalogo

from . import automaticas
from .modelos import Accion, Caso, Conversacion, EstadoAccion, EstadoCaso, Mensaje, RegistroAutomatico


def purgar(db: Session) -> int:
    """Retención (`asistente_retencion_dias`): borra lo que A16 ya no necesita.

    - Conversaciones sin actividad en el plazo: sus mensajes y la conversación.
    - Registro de respuestas automáticas más viejo que el plazo.
    - Acciones resueltas o vencidas más viejas que el plazo.
    - Casos A16 resueltos hace más que el plazo (los abiertos se conservan).
    """
    dias = int(catalogo.parametro(db, "asistente_retencion_dias"))
    limite = reloj.ahora() - timedelta(days=dias)
    viejas = list(db.scalars(select(Conversacion.id).where(Conversacion.actividad_en < limite)))
    n = 0
    if viejas:
        n += db.execute(delete(Mensaje).where(Mensaje.conversacion_id.in_(viejas))).rowcount or 0
        n += db.execute(delete(Conversacion).where(Conversacion.id.in_(viejas))).rowcount or 0
    n += db.execute(delete(RegistroAutomatico).where(RegistroAutomatico.creada_en < limite)).rowcount or 0
    n += (
        db.execute(delete(Accion).where(Accion.creada_en < limite, Accion.estado != EstadoAccion.PENDIENTE)).rowcount
        or 0
    )
    n += db.execute(delete(Caso).where(Caso.estado != EstadoCaso.POR_REVISAR, Caso.resuelto_en < limite)).rowcount or 0
    db.commit()
    return n


def vencer_acciones(db: Session) -> int:
    filas = list(
        db.scalars(
            select(Accion)
            .where(Accion.estado == EstadoAccion.PENDIENTE, Accion.vence_en <= reloj.ahora())
            .with_for_update(skip_locked=True)
            .limit(500)
        )
    )
    for a in filas:
        a.estado = EstadoAccion.VENCIDA
        a.resuelta_en = reloj.ahora()
    db.commit()
    return len(filas)


TRABAJOS = {
    "responder_automaticas": automaticas.trabajo_pendientes,
    "vencer_acciones": vencer_acciones,
    "purgar": purgar,
}
