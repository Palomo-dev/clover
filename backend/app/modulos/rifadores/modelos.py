"""Rifadores: perfil (persona natural o jurídica), verificación de identidad y cuenta bancaria.

Datos sensibles (documentos, biometría, cuenta): en ensayo son simulados. No se guardan imágenes:
solo la referencia opaca que devuelve el proveedor de identidad. De la cuenta bancaria se guardan
los últimos 4 dígitos y una referencia de bóveda simulada, nunca el número completo.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, Index, LargeBinary, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid, para_buscar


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
        Index(
            "ix_perfiles_rifador_banco_recordar",
            "banco_recordar_en",
            postgresql_where=text("banco_recordar_en IS NOT NULL"),
        ),
        Index("ix_perfiles_rifador_buscar", text("titular_buscar gin_trgm_ops"), postgresql_using="gin"),
        Index("ix_perfiles_rifador_buscar_ciudad", text("ciudad_buscar gin_trgm_ops"), postgresql_using="gin"),
    )

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), primary_key=True)
    tipo_persona: Mapped[str] = mapped_column(String(16), nullable=False)
    # Natural: nombre completo de la persona. Jurídica: razón social.
    nombre_titular: Mapped[str] = mapped_column(String(160), nullable=False)
    titular_buscar: Mapped[str | None] = para_buscar("nombre_titular")
    nit: Mapped[str | None] = mapped_column(String(16))  # 900000000-0, solo jurídica
    representante_nombre: Mapped[str | None] = mapped_column(String(120))
    documento_numero: Mapped[str] = mapped_column(String(20), nullable=False, info=SENSIBLE)
    certificado_camara_ref: Mapped[str | None] = mapped_column(String(120))
    # Lo que dijo el papel frente a lo que se escribió (`lecturas`). None: no se leyó.
    certificado_lectura: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB(none_as_null=True))
    ciudad: Mapped[str | None] = mapped_column(String(80))
    ciudad_buscar: Mapped[str | None] = para_buscar("ciudad")
    estado_verificacion: Mapped[str] = mapped_column(String(24), nullable=False, default=EstadoVerificacion.SIN_ENVIAR)
    verificado_en: Mapped[datetime | None]
    rifas_realizadas: Mapped[int] = mapped_column(nullable=False, default=0)
    # R19 · perfil público (la insignia la pone el sistema, no se edita)
    descripcion: Mapped[str | None] = mapped_column(String(600))
    foto_ref: Mapped[str | None] = mapped_column(String(160))
    premios_entregados: Mapped[int] = mapped_column(nullable=False, default=0)
    # «Lo hago después» de R5: cuándo se le recuerda otra vez registrar su cuenta y cuántas veces va.
    banco_recordar_en: Mapped[datetime | None]
    banco_recordatorios: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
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
    # Lo que ve quien la revisa. Se sueltan y se borran a los 90 días (`identidad.fotos`).
    cedula_frente_ref: Mapped[str | None] = mapped_column(String(40), info=SENSIBLE)
    cedula_reverso_ref: Mapped[str | None] = mapped_column(String(40), info=SENSIBLE)
    selfie_ref: Mapped[str | None] = mapped_column(String(40), info=SENSIBLE)
    fotos_borradas_en: Mapped[datetime | None]


class EstadoRenovacion(StrEnum):
    EN_REVISION = "en_revision"
    APROBADA = "aprobada"
    DEVUELTA = "devuelta"


class RenovacionCertificado(Base):
    """Un certificado de Cámara de Comercio nuevo. El vigente es el del perfil hasta que se apruebe este."""

    __tablename__ = "renovaciones_certificado"
    __table_args__ = (
        check_enum("estado", EstadoRenovacion),
        CheckConstraint("(estado = 'en_revision') = (resuelta_en IS NULL)", name="resuelta_con_fecha"),
        CheckConstraint("estado <> 'devuelta' OR motivo IS NOT NULL", name="devuelta_con_motivo"),
        Index(
            "uq_renovaciones_certificado_en_revision",
            "rifador_id",
            unique=True,
            postgresql_where=text("estado = 'en_revision'"),
        ),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("perfiles_rifador.usuario_id"), index=True)
    archivo_ref: Mapped[str] = mapped_column(String(120), nullable=False)
    lectura: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB(none_as_null=True))
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoRenovacion.EN_REVISION)
    enviada_en: Mapped[datetime] = mapped_column(nullable=False)
    resuelta_en: Mapped[datetime | None]
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    motivo: Mapped[str | None] = mapped_column(Text)
    motivo_detalle: Mapped[str | None] = mapped_column(Text)


class CuentaBancaria(Base):
    __tablename__ = "cuentas_bancarias"
    __table_args__ = (
        check_enum("tipo", TipoCuenta),
        CheckConstraint("NOT (confirmada AND devuelta_en IS NOT NULL)", name="confirmada_o_devuelta"),
        CheckConstraint("devuelta_en IS NULL OR motivo_devolucion IS NOT NULL", name="devuelta_con_motivo"),
        Index("uq_cuentas_bancarias_una_activa", "rifador_id", unique=True, postgresql_where=text("activa")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("perfiles_rifador.usuario_id"), index=True)
    banco: Mapped[str] = mapped_column(String(80), nullable=False)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    ultimos4: Mapped[str] = mapped_column(String(4), nullable=False)
    boveda_ref: Mapped[str] = mapped_column(String(64), nullable=False, info=SENSIBLE)
    # HMAC del número: sirve para saber si dos perfiles usan la misma cuenta, no para recuperarlo.
    huella_numero: Mapped[str | None] = mapped_column(String(64), index=True, info=SENSIBLE)
    titular: Mapped[str] = mapped_column(String(160), nullable=False)
    certificacion_ref: Mapped[str] = mapped_column(String(120), nullable=False)
    certificacion_lectura: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB(none_as_null=True))
    confirmada: Mapped[bool] = mapped_column(nullable=False, default=False)
    activa: Mapped[bool] = mapped_column(nullable=False, default=True)
    # Desde aquí corren los días de espera de los pagos automáticos (`pago_solo_dias_cuenta`).
    verificada_en: Mapped[datetime | None]
    # Una persona del equipo la confirma o la devuelve con motivo (`cuentas_panel`).
    revisada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    devuelta_en: Mapped[datetime | None]
    motivo_devolucion: Mapped[str | None] = mapped_column(String(48))
    motivo_texto: Mapped[str | None] = mapped_column(String(200))
    detalle_devolucion: Mapped[str | None] = mapped_column(String(500))
    creada_en: Mapped[datetime] = creado_en()

    @property
    def estado(self) -> str:
        return "confirmada" if self.confirmada else "devuelta" if self.devuelta_en else "por_confirmar"


class CuentaEnBoveda(Base):
    """El número completo de una cuenta, cifrado. Solo lo abre `boveda.abrir`, para el envío al banco."""

    __tablename__ = "cuentas_boveda"

    ref: Mapped[str] = mapped_column(String(64), primary_key=True)
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("perfiles_rifador.usuario_id"), index=True)
    clave_id: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    nonce: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    cifrado: Mapped[bytes] = mapped_column(LargeBinary, nullable=False, info=SENSIBLE)
    creada_en: Mapped[datetime] = mapped_column(nullable=False)
    rotada_en: Mapped[datetime | None]


class EstadoVideollamada(StrEnum):
    PEDIDA = "pedida"
    AGENDADA = "agendada"
    RESUELTA = "resuelta"


class VideollamadaIdentidad(Base):
    """La videollamada con la que se verifica quien no autoriza la biometría o no logró la selfie (R3 → R4, A3)."""

    __tablename__ = "videollamadas_identidad"
    __table_args__ = (
        check_enum("estado", EstadoVideollamada),
        CheckConstraint("resultado IS NULL OR resultado IN ('aprobada', 'rechazada')", name="resultado_valido"),
        CheckConstraint(
            "estado <> 'agendada' OR (agendada_para IS NOT NULL AND enlace IS NOT NULL)", name="agendada_con_hora"
        ),
        CheckConstraint("(estado = 'resuelta') = (resultado IS NOT NULL)", name="resuelta_con_resultado"),
        Index(
            "uq_videollamadas_identidad_una_abierta",
            "rifador_id",
            unique=True,
            postgresql_where=text("estado <> 'resuelta'"),
        ),
        Index("ix_videollamadas_identidad_estado", "estado", "agendar_antes_de"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    verificacion_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("verificaciones_identidad.id"), nullable=False, unique=True
    )
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("perfiles_rifador.usuario_id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoVideollamada.PEDIDA)
    pedida_en: Mapped[datetime] = mapped_column(nullable=False)
    agendar_antes_de: Mapped[datetime] = mapped_column(nullable=False)
    agendada_para: Mapped[datetime | None]
    agendada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    enlace: Mapped[str | None] = mapped_column(String(400))
    inasistencias: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    resultado: Mapped[str | None] = mapped_column(String(12))
    resuelta_en: Mapped[datetime | None]
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
