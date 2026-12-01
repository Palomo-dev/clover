"""Bitácora de auditoría: solo agrega, con huellas encadenadas.

La base de datos impide UPDATE y DELETE sobre esta tabla (disparador en la migración inicial).
Cada evento guarda la huella del anterior: si alguien altera una fila por fuera, la cadena se rompe
y `GET /admin/bitacora/integridad` lo detecta.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, Identity, Index, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class EventoAuditoria(Base):
    __tablename__ = "eventos_auditoria"
    __table_args__ = (
        Index("ix_eventos_auditoria_entidad", "entidad", "entidad_id"),
        Index("ix_eventos_auditoria_actor", "actor_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    ocurrido_en: Mapped[datetime] = mapped_column(nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(nullable=True)
    actor_rol: Mapped[str | None] = mapped_column(String(120))
    accion: Mapped[str] = mapped_column(String(80), nullable=False)
    entidad: Mapped[str] = mapped_column(String(40), nullable=False)
    entidad_id: Mapped[str | None] = mapped_column(String(64))
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    huella_anterior: Mapped[str] = mapped_column(String(64), nullable=False)
    huella: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
