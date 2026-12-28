"""Eventos entre módulos (en el mismo proceso y en la MISMA transacción de quien publica).

    publicar(db, "sorteo.confirmado", {...})   # quien publica no sabe quién escucha
    suscribir("sorteo.confirmado", fn)         # fn(db, datos) -> None; se registra en Modulo.al_iniciar

Reglas:
- Cada suscriptor corre dentro de un SAVEPOINT. Si falla, se deshace solo lo suyo, queda en los registros y
  la operación de quien publicó sigue: un módulo con un error no rompe al núcleo ni a otro módulo.
- El que falla se guarda (`eventos_fallidos`) en la transacción de quien publicó y se intenta de nuevo con cada vez más
  espera (`ESPERAS`). Su efecto y el borrado de la fila van juntos: se aplica una sola vez. Si se acaban los intentos
  queda «agotado», en la bitácora y en los registros, para que lo mire una persona.
- Un reintento llega tarde: lo que avise de un ESTADO comprueba que siga siendo cierto con `ya_paso(...)`.
- Los suscriptores NO hacen commit (lo hace quien publicó).
- Los datos de un evento son JSON simple (códigos y ids en texto), nunca objetos de SQLAlchemy ni datos sensibles.
- Catálogo de eventos: docs/backend-modulos.md §6. Un módulo puede publicar eventos propios con prefijo de su
  nombre de dominio («mensaje.recibido», «entrega.cerrada»…) y los documenta allí vía su INTEGRAR.md.
"""

import json
import uuid
from collections import defaultdict
from collections.abc import Callable
from contextvars import ContextVar
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any

import structlog
from sqlalchemy import Index, String, select, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core import reloj
from app.core.db import Base
from app.core.modelos_comunes import check_enum, id_uuid

log = structlog.get_logger("clover.eventos")

Suscriptor = Callable[[Session, dict[str, Any]], None]
_suscriptores: dict[str, list[Suscriptor]] = defaultdict(list)
_reintento: ContextVar[bool] = ContextVar("reintento_de_evento", default=False)

ESPERAS = tuple(timedelta(minutes=m) for m in (1, 5, 15, 60, 240, 720))  # unas 17 horas en total


class EstadoFallido(StrEnum):
    PENDIENTE = "pendiente"
    AGOTADO = "agotado"


class EventoFallido(Base):
    __tablename__ = "eventos_fallidos"
    __table_args__ = (
        check_enum("estado", EstadoFallido),
        Index("ix_eventos_fallidos_pendientes", "proximo_en", postgresql_where=text("estado = 'pendiente'")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    evento: Mapped[str] = mapped_column(String(64), nullable=False)
    suscriptor: Mapped[str] = mapped_column(String(200), nullable=False)
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoFallido.PENDIENTE)
    intentos: Mapped[int] = mapped_column(nullable=False, default=1)
    error: Mapped[str] = mapped_column(String(120), nullable=False)  # solo la clase: el mensaje puede traer datos
    creado_en: Mapped[datetime] = mapped_column(nullable=False)
    proximo_en: Mapped[datetime] = mapped_column(nullable=False)


def suscribir(nombre: str, funcion: Suscriptor) -> None:
    if funcion not in _suscriptores[nombre]:
        _suscriptores[nombre].append(funcion)


def suscriptores(nombre: str) -> list[Suscriptor]:
    return list(_suscriptores.get(nombre, []))


def quien(funcion: Suscriptor) -> str:
    return f"{getattr(funcion, '__module__', '?')}:{getattr(funcion, '__qualname__', '?')}"[:200]


def ya_paso(estado_actual: Any, hacia: Any) -> bool:
    """Solo en un reintento: lo que se iba a avisar ya cambió. En el momento del evento siempre es False."""
    return _reintento.get() and str(estado_actual) != str(hacia)


def es_reintento() -> bool:
    return _reintento.get()


def publicar(db: Session, nombre: str, datos: dict[str, Any]) -> int:
    """Llama a cada suscriptor en su propio savepoint. Devuelve cuántos terminaron bien."""
    bien = 0
    ficha = _reintento.set(False)  # lo que publique un reintento es nuevo
    try:
        for funcion in suscriptores(nombre):
            punto = db.begin_nested()
            try:
                funcion(db, datos)
                punto.commit()
                bien += 1
            except Exception as e:
                punto.rollback()
                log.exception("suscriptor_fallido", evento=nombre, suscriptor=quien(funcion))
                _guardar(db, nombre, funcion, datos, e)
    finally:
        _reintento.reset(ficha)
    return bien


# ---- Los que fallaron ----------------------------------------------------------------------------------------------


def _clase(e: Exception) -> str:
    codigo = getattr(e.orig, "sqlstate", None) if isinstance(e, DBAPIError) else getattr(e, "codigo", None)
    return (f"{type(e).__name__} {codigo}" if codigo else type(e).__name__)[:120]


def _guardar(db: Session, nombre: str, funcion: Suscriptor, datos: dict[str, Any], error: Exception) -> None:
    ahora = reloj.ahora()
    punto = db.begin_nested()
    try:
        db.add(
            EventoFallido(
                evento=nombre,
                suscriptor=quien(funcion),
                datos=json.loads(json.dumps(datos, default=str)),
                error=_clase(error),
                creado_en=ahora,
                proximo_en=ahora + ESPERAS[0],
            )
        )
        db.flush()
        punto.commit()
    except Exception:  # ni guardarlo se pudo: quien publica sigue; queda en los registros
        punto.rollback()
        log.exception("evento_fallido_sin_guardar", evento=nombre, suscriptor=quien(funcion))


def repetir(db: Session, funcion: Suscriptor, datos: dict[str, Any]) -> None:
    """Corre el suscriptor como reintento, sin commit. La rifa se bloquea primero, como la tenía quien publicó: así los
    candados van en el mismo orden (rifa → pago → reserva)."""
    if datos.get("rifa_id") or datos.get("rifa_codigo"):
        db.execute(
            text("SELECT 1 FROM rifas WHERE id = CAST(:i AS uuid) OR codigo = :c FOR UPDATE"),
            {"i": datos.get("rifa_id"), "c": str(datos.get("rifa_codigo") or "").upper()},
        )
    ficha = _reintento.set(True)
    try:
        funcion(db, datos)
        db.flush()
    finally:
        _reintento.reset(ficha)


def _agotar(db: Session, fila: EventoFallido) -> None:
    from app.modulos.auditoria import servicio as auditoria

    fila.estado = EstadoFallido.AGOTADO
    log.error("evento_agotado", evento=fila.evento, suscriptor=fila.suscriptor, intentos=fila.intentos)
    auditoria.registrar(
        db,
        "aviso_interno.agotado",
        "evento_fallido",
        fila.id,
        None,
        {"evento": fila.evento, "suscriptor": fila.suscriptor, "intentos": fila.intentos, "error": fila.error},
    )


def reintentar(db: Session) -> int:
    """Trabajo: vuelve a intentar los que ya cumplieron su espera, del más viejo al más nuevo. Devuelve cuántos salieron
    bien. Cada uno en su transacción: el que falla otra vez no frena a los demás."""
    from app.trabajos import sigue

    bien = 0
    while True:
        fila = db.scalar(
            select(EventoFallido)
            .where(EventoFallido.estado == EstadoFallido.PENDIENTE, EventoFallido.proximo_en <= reloj.ahora())
            .order_by(EventoFallido.creado_en, EventoFallido.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if fila is None:
            db.commit()
            return bien
        funcion = next((f for f in suscriptores(fila.evento) if quien(f) == fila.suscriptor), None)
        if funcion is None:  # cambió de nombre o ya no escucha: repetir otra función sería peor
            fila.error = "ya no escucha"
            _agotar(db, fila)
        else:
            punto = db.begin_nested()
            try:
                repetir(db, funcion, dict(fila.datos))
                punto.commit()
                db.delete(fila)
                bien += 1
            except Exception as e:
                punto.rollback()
                log.exception("reintento_fallido", evento=fila.evento, suscriptor=fila.suscriptor)
                fila.intentos += 1
                fila.error = _clase(e)
                if fila.intentos > len(ESPERAS):
                    _agotar(db, fila)
                else:
                    fila.proximo_en = reloj.ahora() + ESPERAS[fila.intentos - 1]
        db.commit()
        if not sigue():
            return bien


def limpiar() -> None:
    """Solo para pruebas."""
    _suscriptores.clear()
