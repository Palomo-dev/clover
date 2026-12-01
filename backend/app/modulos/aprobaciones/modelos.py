"""Doble aprobación genérica (panel COMUN §8.3): una persona pide, otra distinta aprueba o rechaza.

La acción se ejecuta al aprobarse, en la misma transacción, con el manejador que registró el módulo dueño
(reapertura de rifa, corrección de resultado, cambio de parámetro…). «Quien pide no aprueba» lo verifica
el servidor.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import ForeignKey, Index, Sequence, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class EstadoAprobacion(StrEnum):
    PENDIENTE = "pendiente"  # falta la segunda aprobación
    APROBADA = "aprobada"  # segunda aprobación dada y acción ejecutada
    RECHAZADA = "rechazada"
    CANCELADA = "cancelada"  # quien la pidió la retiró


MAQUINA_APROBACION = MaquinaEstados[EstadoAprobacion](
    "la aprobación",
    {
        EstadoAprobacion.PENDIENTE: [EstadoAprobacion.APROBADA, EstadoAprobacion.RECHAZADA, EstadoAprobacion.CANCELADA],
        EstadoAprobacion.APROBADA: [],
        EstadoAprobacion.RECHAZADA: [],
        EstadoAprobacion.CANCELADA: [],
    },
)

CODIGO_APROBACION_SEQ = Sequence("aprobacion_codigo_seq", start=1)


class Aprobacion(Base):
    __tablename__ = "aprobaciones"
    __table_args__ = (
        check_enum("estado", EstadoAprobacion),
        Index("ix_aprobaciones_estado", "estado", "pedida_en"),
        Index("ix_aprobaciones_objeto", "objeto_tipo", "objeto_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'DA-' || lpad(nextval('aprobacion_codigo_seq')::text, 6, '0')"),
    )
    accion: Mapped[str] = mapped_column(String(48), nullable=False)  # «rifa.reabrir», «sorteo.corregir»…
    objeto_tipo: Mapped[str] = mapped_column(String(32), nullable=False)
    objeto_id: Mapped[str] = mapped_column(String(64), nullable=False)
    rifa_codigo: Mapped[str | None] = mapped_column(String(12))
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoAprobacion.PENDIENTE)
    motivo_codigo: Mapped[str] = mapped_column(String(48), nullable=False)
    motivo_detalle: Mapped[str] = mapped_column(Text, nullable=False)
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    pedida_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    pedida_en: Mapped[datetime] = mapped_column(nullable=False)
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelta_en: Mapped[datetime | None]
    nota: Mapped[str | None] = mapped_column(Text)
    rechazo_motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    rechazo_motivo_detalle: Mapped[str | None] = mapped_column(Text)
    resultado: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    creada_en: Mapped[datetime] = creado_en()
