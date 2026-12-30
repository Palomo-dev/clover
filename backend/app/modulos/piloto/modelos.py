"""Tablas del módulo piloto (prefijo `pil_`): invitados, consentimientos de datos y registro de envíos de correo.

Datos personales mínimos:
- Invitados y consentimientos guardan el correo o el celular (es la llave del piloto cerrado).
- El registro de envíos guarda una huella del destino (HMAC con el secreto de la app), nunca el código de
  ingreso ni el cuerpo de los códigos. El correo en claro solo vive mientras un aviso espera en la cola y se
  borra al enviarlo, omitirlo o darlo por fallido.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import Date, ForeignKey, Index, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class PilInvitado(Base):
    """Lista de invitados del piloto. Retirar no borra: marca `retirado_en` (queda la historia)."""

    __tablename__ = "pil_invitados"

    id: Mapped[uuid.UUID] = id_uuid()
    # Correo o celular (+573000000000). La columna se llama `correo` porque al principio solo se invitaba con correo.
    contacto: Mapped[str] = mapped_column("correo", String(254), nullable=False, unique=True)
    nota: Mapped[str | None] = mapped_column(String(160))
    invitado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    invitado_en: Mapped[datetime] = creado_en()
    retirado_en: Mapped[datetime | None]
    retirado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class CanalConsentimiento(StrEnum):
    WEB_COMPRADORES = "web_compradores"
    WEB_RIFADORES = "web_rifadores"
    MOVIL_COMPRADORES = "movil_compradores"
    MOVIL_RIFADORES = "movil_rifadores"
    PANEL = "panel"


class PilConsentimiento(Base):
    """Autorización de tratamiento de datos: versión del texto, fecha y canal. Se retira, no se borra."""

    __tablename__ = "pil_consentimientos"
    __table_args__ = (
        check_enum("canal", CanalConsentimiento),
        Index("ix_pil_consentimientos_correo_vigente", "correo", postgresql_where=text("retirado_en IS NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    correo: Mapped[str] = mapped_column(String(254), nullable=False, index=True)
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    version: Mapped[str] = mapped_column(String(40), nullable=False)
    canal: Mapped[str] = mapped_column(String(24), nullable=False)
    aceptado_en: Mapped[datetime] = mapped_column(nullable=False)
    retirado_en: Mapped[datetime | None]
    retirado_por: Mapped[str | None] = mapped_column(String(16))  # titular | equipo


class EstadoEnvio(StrEnum):
    PENDIENTE = "pendiente"
    ENVIADO = "enviado"
    OMITIDO = "omitido"
    FALLIDO = "fallido"


class PilEnvio(Base):
    """Registro de envíos y cola de avisos. Sin códigos en claro; destino como huella."""

    __tablename__ = "pil_envios"
    __table_args__ = (
        check_enum("estado", EstadoEnvio),
        Index("ix_pil_envios_dia_estado", "dia", "estado"),
        Index("ix_pil_envios_pendientes", "proximo_intento_en", postgresql_where=text("estado = 'pendiente'")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    # Evita avisos repetidos (p. ej. «boleto:PG-…», «sorteo:<id>:<usuario>»). Nulo para los códigos.
    clave: Mapped[str | None] = mapped_column(String(120), unique=True)
    tipo: Mapped[str] = mapped_column(String(24), nullable=False)  # codigo_ingreso | aviso
    plantilla: Mapped[str] = mapped_column(String(32), nullable=False)
    destino_huella: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    destino: Mapped[str | None] = mapped_column(String(254))  # solo mientras está pendiente
    asunto: Mapped[str | None] = mapped_column(String(160))  # solo avisos genéricos pendientes
    cuerpo: Mapped[str | None] = mapped_column(Text)  # solo avisos genéricos pendientes (nunca códigos)
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    motivo: Mapped[str | None] = mapped_column(String(200))
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    proximo_intento_en: Mapped[datetime | None]
    proveedor_id: Mapped[str | None] = mapped_column(String(80))
    dia: Mapped[date] = mapped_column(Date, nullable=False)  # día de Bogotá (para el tope diario)
    creado_en: Mapped[datetime] = creado_en()
    enviado_en: Mapped[datetime | None]
