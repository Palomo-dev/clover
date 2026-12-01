"""Rifadores: perfil (persona natural o jurídica), verificación de identidad y cuenta bancaria.

Datos sensibles (documentos, biometría, cuenta): en ensayo son simulados. No se guardan imágenes:
solo la referencia opaca que devuelve el proveedor de identidad. De la cuenta bancaria se guardan
los últimos 4 dígitos y una referencia de bóveda simulada, nunca el número completo.
"""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid


class TipoPersona(StrEnum):
    NATURAL = "natural"
    JURIDICA = "juridica"


class EstadoVerificacion(StrEnum):
    SIN_ENVIAR = "sin_enviar"
    EN_REVISION_MANUAL = "en_revision_manual"
    APROBADA = "aprobada"
    RECHAZADA = "rechazada"


MAQUINA_VERIFICACION = MaquinaEstados[EstadoVerificacion](
    "la verificación",
    {
        EstadoVerificacion.SIN_ENVIAR: [
            EstadoVerificacion.APROBADA,
            EstadoVerificacion.EN_REVISION_MANUAL,
            EstadoVerificacion.RECHAZADA,
        ],
        EstadoVerificacion.EN_REVISION_MANUAL: [EstadoVerificacion.APROBADA, EstadoVerificacion.RECHAZADA],
        # Rechazada: puede corregir y reenviar las veces que necesite.
        EstadoVerificacion.RECHAZADA: [
            EstadoVerificacion.APROBADA,
            EstadoVerificacion.EN_REVISION_MANUAL,
            EstadoVerificacion.RECHAZADA,
        ],
        EstadoVerificacion.APROBADA: [],
    },
)


class ResultadoProveedor(StrEnum):
    APROBADA = "aprobada"
    REVISION_MANUAL = "revision_manual"
    RECHAZADA = "rechazada"


class TipoCuenta(StrEnum):
    AHORROS = "ahorros"
    CORRIENTE = "corriente"


class PerfilRifador(Base):
    __tablename__ = "perfiles_rifador"
    __table_args__ = (
        check_enum("tipo_persona", TipoPersona),
        check_enum("estado_verificacion", EstadoVerificacion),
        Index("uq_perfiles_rifador_nit", "nit", unique=True, postgresql_where=text("nit IS NOT NULL")),
    )

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), primary_key=True)
    tipo_persona: Mapped[str] = mapped_column(String(16), nullable=False)
    # Natural: nombre completo de la persona. Jurídica: razón social.
    nombre_titular: Mapped[str] = mapped_column(String(160), nullable=False)
    nit: Mapped[str | None] = mapped_column(String(16))  # 900000000-0, solo jurídica
    representante_nombre: Mapped[str | None] = mapped_column(String(120))
    documento_numero: Mapped[str] = mapped_column(String(20), nullable=False, info=SENSIBLE)
    certificado_camara_ref: Mapped[str | None] = mapped_column(String(120))
    ciudad: Mapped[str | None] = mapped_column(String(80))
    estado_verificacion: Mapped[str] = mapped_column(String(24), nullable=False, default=EstadoVerificacion.SIN_ENVIAR)
    verificado_en: Mapped[datetime | None]
    rifas_realizadas: Mapped[int] = mapped_column(nullable=False, default=0)
    # R19 · perfil público (la insignia la pone el sistema, no se edita)
    descripcion: Mapped[str | None] = mapped_column(String(600))
    foto_ref: Mapped[str | None] = mapped_column(String(160))
    premios_entregados: Mapped[int] = mapped_column(nullable=False, default=0)
    creado_en: Mapped[datetime] = creado_en()

    @property
    def verificado(self) -> bool:
        return self.estado_verificacion == EstadoVerificacion.APROBADA


class VerificacionIdentidad(Base):
    __tablename__ = "verificaciones_identidad"
    __table_args__ = (
        check_enum("resultado", ResultadoProveedor),
        check_enum("estado", EstadoVerificacion),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("perfiles_rifador.usuario_id"), index=True)
    proveedor: Mapped[str] = mapped_column(String(32), nullable=False)
    referencia_proveedor: Mapped[str] = mapped_column(String(64), nullable=False, info=SENSIBLE)
    biometria_autorizada: Mapped[bool] = mapped_column(nullable=False)
    resultado: Mapped[str] = mapped_column(String(24), nullable=False)
    estado: Mapped[str] = mapped_column(String(24), nullable=False)
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    motivo: Mapped[str | None] = mapped_column(Text)
    como_corregir: Mapped[str | None] = mapped_column(Text)
    enviada_en: Mapped[datetime] = mapped_column(nullable=False)
    respuesta_estimada_en: Mapped[datetime | None]
    resuelta_en: Mapped[datetime | None]
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class CuentaBancaria(Base):
    __tablename__ = "cuentas_bancarias"
    __table_args__ = (check_enum("tipo", TipoCuenta),)

    id: Mapped[uuid.UUID] = id_uuid()
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("perfiles_rifador.usuario_id"), index=True)
    banco: Mapped[str] = mapped_column(String(80), nullable=False)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    ultimos4: Mapped[str] = mapped_column(String(4), nullable=False)
    boveda_ref: Mapped[str] = mapped_column(String(64), nullable=False, info=SENSIBLE)
    titular: Mapped[str] = mapped_column(String(160), nullable=False)
    certificacion_ref: Mapped[str] = mapped_column(String(120), nullable=False)
    confirmada: Mapped[bool] = mapped_column(nullable=False, default=False)
    activa: Mapped[bool] = mapped_column(nullable=False, default=True)
    creada_en: Mapped[datetime] = creado_en()
