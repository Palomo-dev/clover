"""Tablas de los avisos: qué se avisó y si ya se leyó, los envíos por correo y celular, las difusiones a mucha gente y
las direcciones de correo a las que ya no se escribe.

Ninguna guarda datos sensibles: el texto de un aviso pasa por `servicio.limpiar`, y el contenido de un correo (que sí
puede llevar el código de entrega) solo vive en `avisos_envios` mientras espera salir; al cerrarse la fila se borra.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import ForeignKey, Index, SmallInteger, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class AppAviso(StrEnum):
    COMPRADORES = "compradores"
    RIFADORES = "rifadores"
    AMBAS = "ambas"  # la cuenta y el soporte: se ven en las dos


class Aviso(Base):
    __tablename__ = "avisos"
    __table_args__ = (
        check_enum("app", AppAviso),
        UniqueConstraint("usuario_id", "clave", name="uq_avisos_usuario_clave"),
        Index("ix_avisos_lista", "usuario_id", "creado_en"),
        Index("ix_avisos_no_leidos", "usuario_id", "grupo", postgresql_where=text("leido_en IS NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False)
    app: Mapped[str] = mapped_column(String(16), nullable=False)
    tipo: Mapped[str] = mapped_column(String(32), nullable=False)
    # El mismo hecho avisa una sola vez a cada persona («compra_aprobada:PG-…»).
    clave: Mapped[str] = mapped_column(String(160), nullable=False)
    # Avisos que se juntan (los mensajes de una conversación, las ventas de una rifa).
    grupo: Mapped[str | None] = mapped_column(String(120))
    titulo: Mapped[str] = mapped_column(String(160), nullable=False)
    detalle: Mapped[str] = mapped_column(Text, nullable=False, default="")
    enlace: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    leido_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class CanalEnvio(StrEnum):
    CORREO = "correo"
    PUSH = "push"
    SMS = "sms"


class EstadoEnvioAviso(StrEnum):
    PENDIENTE = "pendiente"
    ENVIADO = "enviado"
    OMITIDO = "omitido"
    FALLIDO = "fallido"
    REBOTADO = "rebotado"


class AvisoEnvio(Base):
    """Un intento de llevar el aviso fuera de la app: una fila por correo y una por cada teléfono."""

    __tablename__ = "avisos_envios"
    __table_args__ = (
        check_enum("canal", CanalEnvio),
        check_enum("estado", EstadoEnvioAviso),
        UniqueConstraint("aviso_id", "canal", "destino_huella", name="uq_avisos_envios_destino"),
        Index("ix_avisos_envios_pendientes", "proximo_intento_en", postgresql_where=text("estado = 'pendiente'")),
        Index("ix_avisos_envios_proveedor", "proveedor_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    aviso_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("avisos.id", ondelete="CASCADE"), nullable=False)
    canal: Mapped[str] = mapped_column(String(8), nullable=False)
    destino_huella: Mapped[str] = mapped_column(String(64), nullable=False)
    # Solo mientras espera: destino, asunto, texto y botón. Se borra al enviar, omitir o dar por fallido.
    contenido: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoEnvioAviso.PENDIENTE)
    motivo: Mapped[str | None] = mapped_column(String(200))
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    proximo_intento_en: Mapped[datetime] = mapped_column(nullable=False)
    proveedor_id: Mapped[str | None] = mapped_column(String(120))
    creado_en: Mapped[datetime] = creado_en()
    enviado_en: Mapped[datetime | None]


class AvisoDifusion(Base):
    """Un aviso para mucha gente (resultado, rifa nueva): el trabajo lo reparte por tandas, sin frenar a quien avisa."""

    __tablename__ = "avisos_difusiones"
    __table_args__ = (
        Index("ix_avisos_difusiones_abiertas", "creada_en", postgresql_where=text("terminada_en IS NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    clave: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    tipo: Mapped[str] = mapped_column(String(32), nullable=False)
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    # Última persona avisada: si el trabajo se corta, sigue desde ahí.
    cursor: Mapped[uuid.UUID | None]
    avisados: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")
    creada_en: Mapped[datetime] = creado_en()
    terminada_en: Mapped[datetime | None]


class MotivoBloqueo(StrEnum):
    REBOTE = "rebote"  # la dirección no existe o rebotó varias veces
    QUEJA = "queja"  # la persona marcó el correo como no deseado


class AvisoRebote(Base):
    """Direcciones con rebotes o quejas (solo su huella). Con `bloqueada_en` no se les vuelve a escribir."""

    __tablename__ = "avisos_rebotes"
    __table_args__ = (check_enum("motivo", MotivoBloqueo),)

    destino_huella: Mapped[str] = mapped_column(String(64), primary_key=True)
    motivo: Mapped[str] = mapped_column(String(16), nullable=False)
    detalle: Mapped[str | None] = mapped_column(String(120))
    veces: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    ultimo_en: Mapped[datetime] = mapped_column(nullable=False)
    bloqueada_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class AvisoSns(Base):
    """Mensajes de Amazon SNS ya procesados: puede entregar el mismo dos veces."""

    __tablename__ = "avisos_sns"

    mensaje_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tipo: Mapped[str] = mapped_column(String(32), nullable=False)
    recibido_en: Mapped[datetime] = creado_en()


class RecordatorioSorteo(Base):
    """«Recuérdame el sorteo»: lo activa cualquier persona con cuenta, tenga boleto o no."""

    __tablename__ = "avisos_recordatorios"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True, index=True)
    activado_en: Mapped[datetime] = mapped_column(nullable=False)
    # La fecha de sorteo que ya se recordó: si la rifa cambia de fecha, se recuerda la nueva.
    avisado_para: Mapped[datetime | None]


class PedidoSorteoAleatorio(Base):
    """«Avisarme cuando esté»: el rifador que quiere saber cuándo se pueda sortear con número al azar."""

    __tablename__ = "avisos_sorteo_aleatorio"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    pedido_en: Mapped[datetime] = mapped_column(nullable=False)
    avisado_en: Mapped[datetime | None]
