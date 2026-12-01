"""Tablas del asistente (prefijo `asi_`). Solo lo mínimo que piden C30–C31, R27–R28 y A16.

- Nada de lo que el filtro bloquea (datos de tarjeta) llega a estas tablas.
- Los mensajes se guardan ya filtrados y se borran al vencer `asistente_retencion_dias`; los casos de A16 guardan su
  propia copia (también filtrada) para que la revisión no dependa del hilo.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    ForeignKey,
    Identity,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class AppAsistente(StrEnum):
    COMPRADORES = "compradores"
    RIFADORES = "rifadores"


class RolMensaje(StrEnum):
    USUARIO = "usuario"
    ASISTENTE = "asistente"
    EQUIPO = "equipo"  # aviso del equipo de Clover tras una corrección (A16)


class TipoAccion(StrEnum):
    RESERVAR = "reservar"  # C31
    APLICAR_DESCRIPCION = "aplicar_descripcion"  # R27 · paso Premio
    APLICAR_FACTURA = "aplicar_factura"  # R27 · paso Evidencias
    USAR_TEXTO = "usar_texto"  # R27 · texto claro en vez de presión
    USAR_GUION = "usar_guion"  # R27 · variante B (se entrega a la app de R20)
    AGREGAR_SUBTITULOS = "agregar_subtitulos"  # R27 · variante B
    PAUSAR_HOY = "pausar_hoy"  # C30 · «Sí, por hoy no»


class EstadoAccion(StrEnum):
    PENDIENTE = "pendiente"
    CONFIRMADA = "confirmada"
    CANCELADA = "cancelada"
    VENCIDA = "vencida"
    DESHECHA = "deshecha"


MAQUINA_ACCION = MaquinaEstados[EstadoAccion](
    "accion del asistente",
    {
        EstadoAccion.PENDIENTE: {EstadoAccion.CONFIRMADA, EstadoAccion.CANCELADA, EstadoAccion.VENCIDA},
        EstadoAccion.CONFIRMADA: {EstadoAccion.DESHECHA},
    },
)


class OrigenCaso(StrEnum):
    QUEJA = "queja"  # «Reportar una respuesta»
    DUDA = "duda"  # «No me sirvió» / «No me gustó»
    DETECCION = "deteccion"  # filtro de salida del servidor
    AUTOMATICA_REPORTADA = "automatica_reportada"  # R28 reportada


class EstadoCaso(StrEnum):
    POR_REVISAR = "por_revisar"
    CORREGIDA = "corregida"
    ESCALADA = "escalada"
    CERRADA = "cerrada"


MAQUINA_CASO = MaquinaEstados[EstadoCaso](
    "caso del asistente",
    {
        EstadoCaso.POR_REVISAR: {EstadoCaso.CORREGIDA, EstadoCaso.ESCALADA, EstadoCaso.CERRADA},
    },
)


class Riesgo(StrEnum):
    ALTO = "alto"
    MEDIO = "medio"
    BAJO = "bajo"


class ModoAutomatica(StrEnum):
    ESPERA = "espera"  # «Si no respondo en 10 minutos»
    AL_INSTANTE = "al_instante"


class EstadoRegistro(StrEnum):
    PENDIENTE = "pendiente"  # esperando a que el rifador conteste (modo espera)
    RESPONDIDA = "respondida"
    PASADA = "pasada"  # no la contestó: se la pasó al rifador
    CANCELADA = "cancelada"  # el rifador contestó antes


class Conversacion(Base):
    __tablename__ = "asi_conversaciones"
    __table_args__ = (
        check_enum("app", AppAsistente),
        Index("ix_asi_conversaciones_usuario", "usuario_id", "actividad_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False)
    app: Mapped[str] = mapped_column(String(16), nullable=False)
    # {rifa_codigo, paso, video} — referencias, nunca datos personales.
    contexto: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    creada_en: Mapped[datetime] = creado_en()
    actividad_en: Mapped[datetime] = creado_en()
    borrada_en: Mapped[datetime | None]


class Mensaje(Base):
    __tablename__ = "asi_mensajes"
    __table_args__ = (
        check_enum("rol", RolMensaje),
        Index("ix_asi_mensajes_conversacion", "conversacion_id", "orden"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    orden: Mapped[int] = mapped_column(BigInteger, Identity(always=False), nullable=False, unique=True)
    conversacion_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("asi_conversaciones.id", ondelete="CASCADE"), nullable=False
    )
    rol: Mapped[str] = mapped_column(String(16), nullable=False)
    texto: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # Tarjetas estructuradas (rifas, garantías, boletos, resumen de compra, sugerencias…), armadas por el servidor.
    bloques: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    sugerencias: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    herramientas: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)  # solo nombres
    # Señales de los filtros del servidor (p. ej. «suerte», «presion», «se_dijo_persona»), sin texto.
    senales: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    tokens_entrada: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tokens_salida: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    costo: Mapped[int] = mapped_column(Integer, nullable=False, default=0)  # pesos
    proveedor: Mapped[str | None] = mapped_column(String(16))
    modelo: Mapped[str | None] = mapped_column(String(64))
    interrumpida: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    valoracion: Mapped[str | None] = mapped_column(String(16))  # util | no_util
    creado_en: Mapped[datetime] = creado_en()


class Accion(Base):
    """Algo que cambia el mundo y que SOLO ocurre cuando la persona lo confirma (C31, R27)."""

    __tablename__ = "asi_acciones"
    __table_args__ = (
        check_enum("tipo", TipoAccion),
        check_enum("estado", EstadoAccion),
        Index("ix_asi_acciones_usuario", "usuario_id", "creada_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False)
    conversacion_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("asi_conversaciones.id", ondelete="SET NULL")
    )
    tipo: Mapped[str] = mapped_column(String(24), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoAccion.PENDIENTE)
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    resultado: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    creada_en: Mapped[datetime] = creado_en()
    resuelta_en: Mapped[datetime | None]


class Caso(Base):
    """A16 · Conversación (o respuesta automática) con queja, duda o detección automática."""

    __tablename__ = "asi_casos"
    __table_args__ = (
        check_enum("origen", OrigenCaso),
        check_enum("estado", EstadoCaso),
        check_enum("riesgo", Riesgo),
        Index("ix_asi_casos_estado", "estado", "recibido_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'AS-' || lpad(nextval('asi_caso_codigo_seq')::text, 5, '0')"),
    )
    origen: Mapped[str] = mapped_column(String(24), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoCaso.POR_REVISAR)
    riesgo: Mapped[str] = mapped_column(String(8), nullable=False)
    fallas: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    # Dueño de la conversación (comprador o rifador) o rifador de la respuesta automática.
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    conversacion_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("asi_conversaciones.id", ondelete="SET NULL")
    )
    mensaje_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("asi_mensajes.id", ondelete="SET NULL"))
    registro_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("asi_automaticas_registro.id", ondelete="SET NULL")
    )
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id", ondelete="SET NULL"))
    # {motivo, detalle, quien_id, cuando} — la queja o el reporte tal como llegó (detalle ya filtrado).
    queja: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    hallazgos: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    # Copia de la conversación (filtrada) con la respuesta en revisión marcada.
    copia: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    respuesta_original: Mapped[str] = mapped_column(Text, nullable=False, default="")
    borrador: Mapped[str | None] = mapped_column(Text)
    correccion: Mapped[str | None] = mapped_column(Text)
    nota: Mapped[str | None] = mapped_column(Text)
    destino: Mapped[str | None] = mapped_column(String(40))
    motivo_codigo: Mapped[str | None] = mapped_column(String(40))
    motivo_detalle: Mapped[str | None] = mapped_column(Text)
    responsable_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    aviso_enviado: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    historial: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    recibido_en: Mapped[datetime] = creado_en()
    resuelto_en: Mapped[datetime | None]


class Consumo(Base):
    """Consumo del asistente por usuario y día (pesos enteros; tokens reales o estimados en ensayo)."""

    __tablename__ = "asi_consumo"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    dia: Mapped[date] = mapped_column(Date, primary_key=True)
    mensajes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tokens_entrada: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    tokens_salida: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    costo: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Limite(Base):
    """«Cambiar límite» de A16: aplica hasta fin de mes; después vuelve el general."""

    __tablename__ = "asi_limites"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    limite_mes: Mapped[int] = mapped_column(Integer, nullable=False)
    hasta: Mapped[date] = mapped_column(Date, nullable=False)
    motivo_codigo: Mapped[str] = mapped_column(String(40), nullable=False)
    motivo_detalle: Mapped[str | None] = mapped_column(Text)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    creado_en: Mapped[datetime] = creado_en()


class Pausa(Base):
    """C30 · «Sí, por hoy no»: el asistente no muestra rifas a esa persona hasta `hasta`."""

    __tablename__ = "asi_pausas"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    hasta: Mapped[datetime] = mapped_column(nullable=False)


class Automatica(Base):
    """R28 · Configuración de respuestas automáticas por rifa."""

    __tablename__ = "asi_automaticas"
    __table_args__ = (check_enum("modo", ModoAutomatica),)

    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True)
    activa: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    modo: Mapped[str] = mapped_column(String(16), nullable=False, default=ModoAutomatica.ESPERA)
    temas: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    # Temas pausados por el equipo (A16) hasta que el rifador los revise.
    temas_pausados: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    activada_en: Mapped[datetime | None]
    actualizada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    actualizada_en: Mapped[datetime] = creado_en()


class RegistroAutomatico(Base):
    """R28 · Registro de lo respondido (o pasado al rifador). El texto se guarda filtrado."""

    __tablename__ = "asi_automaticas_registro"
    __table_args__ = (
        check_enum("estado", EstadoRegistro),
        Index("ix_asi_registro_rifa", "rifa_id", "creada_en"),
        Index("ix_asi_registro_pendientes", "estado", "responder_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), nullable=False)
    conversacion_ref: Mapped[str] = mapped_column(String(64), nullable=False)  # id del módulo de mensajes
    mensaje_ref: Mapped[str | None] = mapped_column(String(64))
    autor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    alias: Mapped[str] = mapped_column(String(60), nullable=False)
    pregunta: Mapped[str] = mapped_column(Text, nullable=False)
    respuesta: Mapped[str | None] = mapped_column(Text)
    tema: Mapped[str | None] = mapped_column(String(24))
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    motivo: Mapped[str | None] = mapped_column(String(40))  # por qué se la pasó al rifador
    responder_en: Mapped[datetime | None]
    enviado_ref: Mapped[str | None] = mapped_column(String(64))  # id del mensaje publicado
    creada_en: Mapped[datetime] = creado_en()
