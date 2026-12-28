"""Trámites ante el operador autorizado (o la autoridad): uno por cada llamada de la capa de operador."""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class TipoTramite(StrEnum):
    REGISTRAR_RIFADOR = "registrar_rifador"
    RADICAR_RIFA = "radicar_rifa"
    LIQUIDAR_DERECHOS = "liquidar_derechos"
    REPORTAR_BOLETERIA = "reportar_boleteria"
    REGISTRAR_RESULTADO = "registrar_resultado"
    REGISTRAR_ENTREGA = "registrar_entrega"


class EstadoTramite(StrEnum):
    ENVIADO = "enviado"
    APROBADO = "aprobado"
    RECHAZADO = "rechazado"
    FALLIDO = "fallido"


class TramiteOperador(Base):
    __tablename__ = "tramites_operador"
    __table_args__ = (
        check_enum("tipo", TipoTramite),
        check_enum("estado", EstadoTramite),
        Index("ix_tramites_operador_por_insistir", "proximo_en", postgresql_where=text("proximo_en IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    modo: Mapped[str] = mapped_column(String(16), nullable=False)
    tipo: Mapped[str] = mapped_column(String(32), nullable=False)
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"), index=True)
    rifador_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    radicado: Mapped[str | None] = mapped_column(String(40))
    numero_autorizacion: Mapped[str | None] = mapped_column(String(60))
    solicitud: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    respuesta: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    mensaje: Mapped[str | None] = mapped_column(Text)
    creado_en: Mapped[datetime] = creado_en()
    respondido_en: Mapped[datetime | None]
    intentos: Mapped[int] = mapped_column(nullable=False, default=1, server_default="1")
    proximo_en: Mapped[datetime | None]  # solo si falló y se va a insistir
