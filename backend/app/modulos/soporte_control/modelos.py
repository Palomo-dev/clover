"""Tablas de `soporte_control` (prefijo `sop_`): casos de soporte, alertas, bloqueos, historial de configuración y
exportaciones de fiscalización. Las máquinas de estados viven aquí y se respaldan con CHECK en la base.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import BigInteger, ForeignKey, Identity, Index, Sequence, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid

# Una sola secuencia para los códigos «CS-000418» de casos y alertas: el panel los muestra en la misma cola (A9).
CASO_CODIGO_SEQ = Sequence("sop_caso_codigo_seq", start=1)
RECLAMO_SEQ = Sequence("sop_reclamo_seq", start=1)  # REC-2026-0047 (compradores, C16)
SOPORTE_SEQ = Sequence("sop_soporte_seq", start=1)  # SP-0003 (rifadores, R18)
EXPORTACION_SEQ = Sequence("sop_exportacion_seq", start=1)  # EX-000012 (A12)

_CODIGO_CS = text("'CS-' || lpad(nextval('sop_caso_codigo_seq')::text, 6, '0')")


# ---- Casos de soporte (C16, R18, A9) ---------------------------------------------------------------------


class EstadoCaso(StrEnum):
    ABIERTO = "abierto"
    EN_TRAMITE = "en_tramite"
    ESPERANDO_USUARIO = "esperando_usuario"
    ESCALADO = "escalado"
    RESUELTO = "resuelto"
    CERRADO_SIN_ACCION = "cerrado_sin_accion"
    RETIRADO = "retirado"  # lo cerró quien reclamó


_TERMINALES_CASO = [EstadoCaso.RESUELTO, EstadoCaso.CERRADO_SIN_ACCION, EstadoCaso.RETIRADO]

MAQUINA_CASO = MaquinaEstados[EstadoCaso](
    "el caso",
    {
        EstadoCaso.ABIERTO: [
            EstadoCaso.EN_TRAMITE,
            EstadoCaso.ESPERANDO_USUARIO,
            EstadoCaso.ESCALADO,
            *_TERMINALES_CASO,
        ],
        EstadoCaso.EN_TRAMITE: [EstadoCaso.ESPERANDO_USUARIO, EstadoCaso.ESCALADO, *_TERMINALES_CASO],
        EstadoCaso.ESPERANDO_USUARIO: [EstadoCaso.EN_TRAMITE, EstadoCaso.ESCALADO, *_TERMINALES_CASO],
        EstadoCaso.ESCALADO: [EstadoCaso.EN_TRAMITE, EstadoCaso.ESPERANDO_USUARIO, *_TERMINALES_CASO],
        EstadoCaso.RESUELTO: [],
        EstadoCaso.CERRADO_SIN_ACCION: [],
        EstadoCaso.RETIRADO: [],
    },
)
ESTADOS_CASO_ABIERTOS = {EstadoCaso.ABIERTO, EstadoCaso.EN_TRAMITE, EstadoCaso.ESPERANDO_USUARIO, EstadoCaso.ESCALADO}


class PerfilCaso(StrEnum):
    COMPRADOR = "comprador"
    RIFADOR = "rifador"
    PANEL = "panel"  # lo abrió el equipo (o el sistema) desde A9


class TipoCaso(StrEnum):
    PAGO = "pago"
    BOLETO = "boleto"
    SORTEO = "sorteo"
    ENTREGA = "entrega"
    CUENTA = "cuenta"
    LIQUIDACION = "liquidacion"
    RIFA = "rifa"
    OTRO = "otro"


class AreaCaso(StrEnum):
    OPERACIONES = "operaciones"
    FINANZAS = "finanzas"
    CUMPLIMIENTO = "cumplimiento"


class ResultadoCaso(StrEnum):
    ACCION_TOMADA = "accion_tomada"
    SIN_ACCION = "sin_accion"
    RETIRADO = "retirado"


class SopCaso(Base):
    __tablename__ = "sop_casos"
    __table_args__ = (
        check_enum("estado", EstadoCaso),
        check_enum("perfil", PerfilCaso),
        check_enum("tipo", TipoCaso),
        check_enum("area", AreaCaso),
        Index("ix_sop_casos_estado_vence", "estado", "vence_en"),
        Index("ix_sop_casos_usuario", "usuario_id", "perfil"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, server_default=_CODIGO_CS)
    numero_publico: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    perfil: Mapped[str] = mapped_column(String(16), nullable=False)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    asunto: Mapped[str] = mapped_column(String(160), nullable=False)
    descripcion: Mapped[str] = mapped_column(Text, nullable=False)
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"))
    referencia: Mapped[str | None] = mapped_column(String(64))  # pago, boleto o reserva relacionados
    adjuntos: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    canal: Mapped[str] = mapped_column(String(32), nullable=False)
    estado: Mapped[str] = mapped_column(String(24), nullable=False, default=EstadoCaso.ABIERTO)
    area: Mapped[str] = mapped_column(String(16), nullable=False, default=AreaCaso.OPERACIONES)
    responsable_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    recibido_en: Mapped[datetime] = mapped_column(nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)  # plazo interno del equipo (A9)
    respuesta_antes_de: Mapped[datetime] = mapped_column(nullable=False)  # plazo que ve el usuario (C16)
    resultado: Mapped[str | None] = mapped_column(String(16))
    accion: Mapped[str | None] = mapped_column(String(48))
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    motivo_detalle: Mapped[str | None] = mapped_column(Text)
    respuesta_final: Mapped[str | None] = mapped_column(Text)
    cerrado_en: Mapped[datetime | None]
    cerrado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    actualizado_en: Mapped[datetime] = mapped_column(nullable=False)


class AutorMensaje(StrEnum):
    USUARIO = "usuario"
    EQUIPO = "equipo"
    SISTEMA = "sistema"


class SopMensajeCaso(Base):
    __tablename__ = "sop_mensajes_caso"
    __table_args__ = (check_enum("autor_tipo", AutorMensaje), Index("ix_sop_mensajes_caso", "caso_id", "creado_en"))

    id: Mapped[uuid.UUID] = id_uuid()
    caso_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sop_casos.id", ondelete="CASCADE"), nullable=False)
    autor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    autor_tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    texto: Mapped[str] = mapped_column(Text, nullable=False)
    adjuntos: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    interno: Mapped[bool] = mapped_column(nullable=False, default=False)  # nota del equipo: el usuario no la ve
    creado_en: Mapped[datetime] = mapped_column(nullable=False)


class SopEventoCaso(Base):
    """Historial corto de un caso o una alerta para A9 («Tomó el caso»). Todo va además a la bitácora."""

    __tablename__ = "sop_eventos_caso"
    __table_args__ = (Index("ix_sop_eventos_caso", "caso_id"), Index("ix_sop_eventos_alerta", "alerta_id"))

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    caso_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("sop_casos.id", ondelete="CASCADE"))
    alerta_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("sop_alertas.id", ondelete="CASCADE"))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    accion: Mapped[str] = mapped_column(String(48), nullable=False)
    detalle: Mapped[str] = mapped_column(Text, nullable=False, default="")
    ocurrido_en: Mapped[datetime] = mapped_column(nullable=False)


# ---- Alertas de fraude y bloqueos en chats (A9) ----------------------------------------------------------


class EstadoAlerta(StrEnum):
    ABIERTA = "abierta"
    EN_REVISION = "en_revision"
    ESCALADA = "escalada"
    DESCARTADA = "descartada"
    ACCION_TOMADA = "accion_tomada"


MAQUINA_ALERTA = MaquinaEstados[EstadoAlerta](
    "la alerta",
    {
        EstadoAlerta.ABIERTA: [
            EstadoAlerta.EN_REVISION,
            EstadoAlerta.ESCALADA,
            EstadoAlerta.DESCARTADA,
            EstadoAlerta.ACCION_TOMADA,
        ],
        EstadoAlerta.EN_REVISION: [EstadoAlerta.ESCALADA, EstadoAlerta.DESCARTADA, EstadoAlerta.ACCION_TOMADA],
        EstadoAlerta.ESCALADA: [EstadoAlerta.EN_REVISION, EstadoAlerta.DESCARTADA, EstadoAlerta.ACCION_TOMADA],
        EstadoAlerta.DESCARTADA: [],
        EstadoAlerta.ACCION_TOMADA: [],
    },
)
ESTADOS_ALERTA_ABIERTOS = {EstadoAlerta.ABIERTA, EstadoAlerta.EN_REVISION, EstadoAlerta.ESCALADA}


class ClaseAlerta(StrEnum):
    FRAUDE = "fraude"  # pestaña «Alertas de fraude»
    CHAT = "chat"  # pestaña «Bloqueos en chats»


class OrigenAlerta(StrEnum):
    REGLA = "regla"  # regla automática de este módulo
    ASISTENTE = "asistente"
    MENSAJES = "mensajes"  # filtro de mensajes (teléfonos y enlaces de pago)
    EQUIPO = "equipo"


class NivelAlerta(StrEnum):
    ALTO = "alto"
    MEDIO = "medio"
    BAJO = "bajo"


class SopAlerta(Base):
    __tablename__ = "sop_alertas"
    __table_args__ = (
        check_enum("estado", EstadoAlerta),
        check_enum("clase", ClaseAlerta),
        check_enum("origen", OrigenAlerta),
        check_enum("nivel", NivelAlerta),
        check_enum("area", AreaCaso),
        Index("ix_sop_alertas_estado", "estado", "clase"),
        # Una sola alerta abierta por huella (regla + sujetos + rifa): las reglas no la repiten.
        Index(
            "uq_sop_alertas_huella_abierta",
            "huella",
            unique=True,
            postgresql_where=text("estado IN ('abierta', 'en_revision', 'escalada')"),
        ),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, server_default=_CODIGO_CS)
    clase: Mapped[str] = mapped_column(String(16), nullable=False)
    regla: Mapped[str] = mapped_column(String(40), nullable=False)
    origen: Mapped[str] = mapped_column(String(16), nullable=False)
    nivel: Mapped[str] = mapped_column(String(8), nullable=False)
    confianza: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    titulo: Mapped[str] = mapped_column(String(160), nullable=False)
    explicacion: Mapped[str] = mapped_column(Text, nullable=False)
    evidencia: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    usuarios: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)  # ids en texto
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"))
    huella: Mapped[str] = mapped_column(String(64), nullable=False)
    conteo: Mapped[int] = mapped_column(nullable=False, default=1)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoAlerta.ABIERTA)
    area: Mapped[str] = mapped_column(String(16), nullable=False, default=AreaCaso.OPERACIONES)
    responsable_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    recibida_en: Mapped[datetime] = mapped_column(nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    decision: Mapped[str | None] = mapped_column(String(24))
    decision_datos: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    motivo_detalle: Mapped[str | None] = mapped_column(Text)
    decidida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    decidida_en: Mapped[datetime | None]
    caso_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("sop_casos.id"))
    actualizado_en: Mapped[datetime] = mapped_column(nullable=False)


# ---- Bloqueos de cuenta (decisión de una persona) ----------------------------------------------------


class EstadoBloqueo(StrEnum):
    VIGENTE = "vigente"
    LEVANTADO = "levantado"


MAQUINA_BLOQUEO = MaquinaEstados[EstadoBloqueo](
    "el bloqueo", {EstadoBloqueo.VIGENTE: [EstadoBloqueo.LEVANTADO], EstadoBloqueo.LEVANTADO: []}
)


class SopBloqueo(Base):
    __tablename__ = "sop_bloqueos"
    __table_args__ = (
        check_enum("estado", EstadoBloqueo),
        Index("uq_sop_bloqueo_vigente", "usuario_id", unique=True, postgresql_where=text("estado = 'vigente'")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoBloqueo.VIGENTE)
    motivo_codigo: Mapped[str] = mapped_column(String(48), nullable=False)
    motivo_detalle: Mapped[str] = mapped_column(Text, nullable=False)
    alerta_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("sop_alertas.id"))
    caso_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("sop_casos.id"))
    bloqueado_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    bloqueado_en: Mapped[datetime] = mapped_column(nullable=False)
    levantado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    levantado_en: Mapped[datetime | None]
    levantamiento_motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    levantamiento_motivo_detalle: Mapped[str | None] = mapped_column(Text)


# ---- Configuración (A11): historial y cambios programados ----------------------------------------------


class SeccionConfig(StrEnum):
    PARAMETRO = "parametro"
    LOTERIA = "loteria"
    TAMANO = "tamano"
    CATEGORIA = "categoria"
    PERMISO = "permiso"
    ROL_PERSONA = "rol_persona"
    PAIS = "pais"


class EstadoCambioConfig(StrEnum):
    PROGRAMADO = "programado"  # aprobado, rige desde `vigente_desde`
    APLICADO = "aplicado"
    ANULADO = "anulado"  # otro cambio lo dejó sin efecto antes de regir


MAQUINA_CAMBIO_CONFIG = MaquinaEstados[EstadoCambioConfig](
    "el cambio de configuración",
    {
        EstadoCambioConfig.PROGRAMADO: [EstadoCambioConfig.APLICADO, EstadoCambioConfig.ANULADO],
        EstadoCambioConfig.APLICADO: [],
        EstadoCambioConfig.ANULADO: [],
    },
)


class SopCambioConfig(Base):
    __tablename__ = "sop_cambios_config"
    __table_args__ = (
        check_enum("seccion", SeccionConfig),
        check_enum("estado", EstadoCambioConfig),
        Index("ix_sop_cambios_config_estado", "estado", "vigente_desde"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    seccion: Mapped[str] = mapped_column(String(16), nullable=False)
    objeto: Mapped[str] = mapped_column(String(64), nullable=False)
    antes: Mapped[Any] = mapped_column(JSONB)
    despues: Mapped[Any] = mapped_column(JSONB, nullable=False)
    aprobacion_codigo: Mapped[str] = mapped_column(String(16), nullable=False)
    motivo_codigo: Mapped[str] = mapped_column(String(48), nullable=False)
    motivo_detalle: Mapped[str] = mapped_column(Text, nullable=False)
    pedido_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    aprobado_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    aprobado_en: Mapped[datetime] = mapped_column(nullable=False)
    vigente_desde: Mapped[date | None]
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    aplicado_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


# ---- Exportaciones de fiscalización (A12) y de la bitácora en PDF --------------------------------------


class SopExportacion(Base):
    __tablename__ = "sop_exportaciones"

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'EX-' || lpad(nextval('sop_exportacion_seq')::text, 6, '0')"),
    )
    reporte: Mapped[str] = mapped_column(String(24), nullable=False)
    formato: Mapped[str] = mapped_column(String(8), nullable=False)
    filtros: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    filas: Mapped[int] = mapped_column(nullable=False)
    huella: Mapped[str] = mapped_column(String(64), nullable=False)
    nombre_archivo: Mapped[str] = mapped_column(String(120), nullable=False)
    pedida_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    pedida_en: Mapped[datetime] = mapped_column(nullable=False)
