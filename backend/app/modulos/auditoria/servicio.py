"""Contrato público de la bitácora.

    registrar(db, accion, entidad, entidad_id=None, actor=None, datos=None) -> EventoAuditoria

Se llama DENTRO de la misma transacción del cambio que se audita (no hace commit): si el cambio se
deshace, el evento también. Un candado transaccional serializa la cadena de huellas.

La cadena es UNA para toda la plataforma: desde que se anota hasta el commit, las demás compras esperan. Conviene
anotar de último; `apartar` guarda lo que anote otro para escribirlo al final.
"""

import json
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.seguridad import huella
from app.modulos.auditoria.modelos import EventoAuditoria

HUELLA_INICIAL = "0" * 64
_CANDADO_BITACORA = 7_310_001  # pg_advisory_xact_lock
_APARTADAS = "bitacora_apartadas"


def _contenido(ev: EventoAuditoria) -> str:
    return json.dumps(
        {
            "ocurrido_en": ev.ocurrido_en.astimezone(UTC).isoformat(),
            "actor_id": str(ev.actor_id) if ev.actor_id else None,
            "actor_rol": ev.actor_rol,
            "accion": ev.accion,
            "entidad": ev.entidad,
            "entidad_id": ev.entidad_id,
            "datos": ev.datos,
            "huella_anterior": ev.huella_anterior,
        },
        sort_keys=True,
        ensure_ascii=False,
        default=str,
    )


class Apartadas:
    """Lo que se anotó dentro de `apartar`, en su orden. Si la compra falla antes de `anotar`, no queda nada."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._filas: list[dict[str, Any]] = []

    def anotar(self) -> None:
        filas, self._filas = self._filas, []
        for fila in filas:
            _escribir(self._db, fila)


@contextmanager
def apartar(db: Session) -> Iterator[Apartadas]:
    """Adentro, `registrar` no escribe ni toma el candado (devuelve None): hay que llamar `anotar` antes del commit."""
    apartadas = Apartadas(db)
    de_afuera = db.info.get(_APARTADAS)
    db.info[_APARTADAS] = apartadas
    try:
        yield apartadas
    finally:
        db.info[_APARTADAS] = de_afuera


def registrar(
    db: Session,
    accion: str,
    entidad: str,
    entidad_id: str | uuid.UUID | None = None,
    actor: Any | None = None,
    datos: dict[str, Any] | None = None,
    actor_rol: str | None = None,
) -> EventoAuditoria | None:
    """`actor` es un Usuario (o None para el sistema). `datos` nunca debe llevar datos sensibles."""
    rol = actor_rol
    if rol is None and actor is not None:
        roles = getattr(actor, "lista_roles", [])
        rol = ",".join(roles) if roles else None
    fila = {
        "actor_id": getattr(actor, "id", None),
        "actor_rol": rol or ("sistema" if actor is None else None),
        "accion": accion,
        "entidad": entidad,
        "entidad_id": str(entidad_id) if entidad_id is not None else None,
        "datos": json.loads(json.dumps(datos or {}, default=str)),
    }
    apartadas = db.info.get(_APARTADAS)
    if apartadas is not None:
        apartadas._filas.append(fila)
        return None
    return _escribir(db, fila)


def _escribir(db: Session, fila: dict[str, Any]) -> EventoAuditoria:
    db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _CANDADO_BITACORA})
    anterior = db.scalar(select(EventoAuditoria.huella).order_by(EventoAuditoria.id.desc()).limit(1))
    ev = EventoAuditoria(
        ocurrido_en=reloj.ahora().replace(microsecond=0),
        huella_anterior=anterior or HUELLA_INICIAL,
        huella="",
        **fila,
    )
    ev.huella = huella(_contenido(ev))
    db.add(ev)
    db.flush()
    return ev


def verificar_cadena(db: Session) -> dict[str, Any]:
    """Recorre la bitácora y comprueba cada huella. Devuelve si está íntegra y dónde se rompe."""
    anterior = HUELLA_INICIAL
    total = 0
    for ev in db.scalars(select(EventoAuditoria).order_by(EventoAuditoria.id)):
        total += 1
        if ev.huella_anterior != anterior or huella(_contenido(ev)) != ev.huella:
            return {"integra": False, "eventos": total, "roto_en": ev.id}
        anterior = ev.huella
    return {"integra": True, "eventos": total, "roto_en": None, "ultima_huella": anterior}


def listar(
    db: Session,
    entidad: str | None = None,
    entidad_id: str | None = None,
    actor_id: uuid.UUID | None = None,
    desde: datetime | None = None,
    limite: int = 100,
) -> list[EventoAuditoria]:
    q = select(EventoAuditoria).order_by(EventoAuditoria.id.desc()).limit(min(limite, 500))
    if entidad:
        q = q.where(EventoAuditoria.entidad == entidad)
    if entidad_id:
        q = q.where(EventoAuditoria.entidad_id == entidad_id)
    if actor_id:
        q = q.where(EventoAuditoria.actor_id == actor_id)
    if desde:
        q = q.where(EventoAuditoria.ocurrido_en >= desde)
    return list(db.scalars(q))
