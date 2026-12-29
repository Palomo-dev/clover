"""Tablas de social_mensajes (prefijo `msj_`). Ver PLAN.md §2.

Conversaciones uno a uno (`directa` entre compradores, `rifador` comprador ↔ rifador), grupos y el canal de cada
rifa; mensajes con el texto ya filtrado (el original solo para moderación); señales del filtro; reportes
agrupados en casos (A14); sanciones y apelaciones (A15).
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Identity,
    Index,
    Sequence,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid

# ---- Enumeraciones ------------------------------------------------------------------------------------------


class TipoConversacion(StrEnum):
    DIRECTA = "directa"  # entre compradores (C25 variante comprador)
    RIFADOR = "rifador"  # comprador ↔ rifador, con la rifa a la vista (C25, R23)
    GRUPO = "grupo"  # C26, R25
    CANAL = "canal"  # C28, R24: solo publica el rifador (y Clover)


class EstadoConversacion(StrEnum):
    ACTIVA = "activa"
    EN_REVISION = "en_revision"  # grupo: nadie escribe mientras moderación lo revisa
    CERRADA = "cerrada"  # grupo cerrado por moderación; canal de una rifa liquidada


class EntradaGrupo(StrEnum):
    INVITACION = "invitacion"  # entra quien recibe una invitación o el enlace y lo acepta
    SEGUIDORES = "seguidores"  # además, cualquier seguidor del creador puede pedir entrar (grupos de rifadores, R25)


class EstadoSolicitud(StrEnum):
    """Solicitud de mensaje: quien escribe a una persona que solo recibe de quienes sigue."""

    PENDIENTE = "pendiente"
    ACEPTADA = "aceptada"
    RECHAZADA = "rechazada"  # quien la mandó nunca lo sabe: la sigue viendo como enviada


class RolParticipante(StrEnum):
    MIEMBRO = "miembro"
    ADMINISTRADOR = "administrador"
    CREADOR = "creador"
    RIFADOR = "rifador"  # canal: quien publica
    LECTOR = "lector"  # canal: comprador


class EstadoParticipante(StrEnum):
    ACTIVO = "activo"
    INVITADO = "invitado"
    SOLICITADO = "solicitado"  # pidió entrar; falta que un administrador lo acepte
    RECHAZO = "rechazo"
    SALIO = "salio"
    QUITADO = "quitado"


class TipoMensaje(StrEnum):
    TEXTO = "texto"
    SISTEMA = "sistema"  # «andres.m agregó a caro.g.»
    RIFA = "rifa"  # rifa compartida (tarjeta)
    AUTOMATICO = "automatico"  # respuesta automática del asistente en nombre del rifador (R28)
    NOVEDAD = "novedad"  # publicación del rifador en el canal (R24)
    DATO_CLOVER = "dato_clover"  # publicación de Clover en el canal (ventas cerradas, resultado)


class EstadoMensaje(StrEnum):
    VISIBLE = "visible"
    OCULTO = "oculto"  # por moderación o por expulsión de su autor
    BORRADO = "borrado"  # por su autor (novedad del canal)


class TipoIntento(StrEnum):
    TELEFONO = "telefono"
    CORREO = "correo"
    ENLACE_PAGO = "enlace_pago"
    DATO_PAGO = "dato_pago"
    CONTACTO = "contacto"
    CANAL_RECHAZADO = "canal_rechazado"
    NOMBRE_RECHAZADO = "nombre_rechazado"
    BLOQUEADO_POR_SANCION = "bloqueado_por_sancion"
    BLOQUEADO_POR_RELACION = "bloqueado_por_relacion"


class EstadoCaso(StrEnum):
    POR_REVISAR = "por_revisar"
    SANCIONADO = "sancionado"
    DESCARTADO = "descartado"


class Riesgo(StrEnum):
    ALTO = "alto"
    MEDIO = "medio"
    BAJO = "bajo"


class TipoSancion(StrEnum):
    ADVERTENCIA = "advertencia"
    SUSPENSION = "suspension"
    EXPULSION = "expulsion"


class EstadoSancion(StrEnum):
    POR_APROBAR = "por_aprobar"  # expulsión pedida: falta la segunda aprobación (suspensión preventiva)
    VIGENTE = "vigente"
    LEVANTADA = "levantada"
    RECHAZADA = "rechazada"  # expulsión que la segunda persona no aprobó
    REEMPLAZADA = "reemplazada"  # una sanción nueva o un cambio por apelación la reemplazó


class EstadoApelacion(StrEnum):
    POR_RESOLVER = "por_resolver"
    CONFIRMADA = "confirmada"
    LEVANTADA = "levantada"
    CAMBIADA = "cambiada"


MAQUINA_PARTICIPANTE = MaquinaEstados[EstadoParticipante](
    "la participación",
    {
        EstadoParticipante.INVITADO: [EstadoParticipante.ACTIVO, EstadoParticipante.RECHAZO],
        EstadoParticipante.SOLICITADO: [
            EstadoParticipante.ACTIVO,
            EstadoParticipante.RECHAZO,
            EstadoParticipante.INVITADO,
        ],
        EstadoParticipante.ACTIVO: [EstadoParticipante.SALIO, EstadoParticipante.QUITADO],
        EstadoParticipante.RECHAZO: [EstadoParticipante.INVITADO, EstadoParticipante.SOLICITADO],
        EstadoParticipante.SALIO: [EstadoParticipante.INVITADO],  # «Para volver, alguien tiene que invitarte»
        EstadoParticipante.QUITADO: [EstadoParticipante.INVITADO],
    },
)

MAQUINA_CONVERSACION = MaquinaEstados[EstadoConversacion](
    "el grupo",
    {
        EstadoConversacion.ACTIVA: [EstadoConversacion.EN_REVISION, EstadoConversacion.CERRADA],
        EstadoConversacion.EN_REVISION: [EstadoConversacion.ACTIVA, EstadoConversacion.CERRADA],
        EstadoConversacion.CERRADA: [],
    },
)

MAQUINA_CASO = MaquinaEstados[EstadoCaso](
    "el reporte",
    {
        EstadoCaso.POR_REVISAR: [EstadoCaso.SANCIONADO, EstadoCaso.DESCARTADO],
        EstadoCaso.SANCIONADO: [],
        EstadoCaso.DESCARTADO: [],
    },
)

MAQUINA_SANCION = MaquinaEstados[EstadoSancion](
    "la sanción",
    {
        EstadoSancion.POR_APROBAR: [EstadoSancion.VIGENTE, EstadoSancion.RECHAZADA],
        EstadoSancion.VIGENTE: [EstadoSancion.LEVANTADA, EstadoSancion.REEMPLAZADA],
        EstadoSancion.LEVANTADA: [],
        EstadoSancion.RECHAZADA: [],
        EstadoSancion.REEMPLAZADA: [],
    },
)

MAQUINA_APELACION = MaquinaEstados[EstadoApelacion](
    "la apelación",
    {
        EstadoApelacion.POR_RESOLVER: [EstadoApelacion.CONFIRMADA, EstadoApelacion.LEVANTADA, EstadoApelacion.CAMBIADA],
        EstadoApelacion.CONFIRMADA: [],
        EstadoApelacion.LEVANTADA: [],
        EstadoApelacion.CAMBIADA: [],
    },
)

CODIGO_CONVERSACION_SEQ = Sequence("msj_conversacion_codigo_seq", start=1)
CODIGO_REPORTE_SEQ = Sequence("msj_reporte_codigo_seq", start=1)
CODIGO_SANCION_SEQ = Sequence("msj_sancion_codigo_seq", start=1)
CODIGO_APELACION_SEQ = Sequence("msj_apelacion_codigo_seq", start=1)


def _codigo(prefijo: str, secuencia: str, cifras: int) -> Any:
    return text(f"'{prefijo}-' || lpad(nextval('{secuencia}')::text, {cifras}, '0')")


# ---- Conversaciones -----------------------------------------------------------------------------------------


class Conversacion(Base):
    __tablename__ = "msj_conversaciones"
    __table_args__ = (
        check_enum("tipo", TipoConversacion),
        check_enum("estado", EstadoConversacion),
        check_enum("entrada", EntradaGrupo),
        Index(
            "uq_msj_conversaciones_clave_par", "clave_par", unique=True, postgresql_where=text("clave_par IS NOT NULL")
        ),
        Index(
            "uq_msj_conversaciones_canal_rifa",
            "rifa_id",
            unique=True,
            postgresql_where=text("tipo = 'canal'"),
        ),
        Index(
            "uq_msj_conversaciones_enlace",
            "enlace_codigo",
            unique=True,
            postgresql_where=text("enlace_codigo IS NOT NULL"),
        ),
        Index("ix_msj_conversaciones_creador", "creado_por", "tipo"),
        CheckConstraint(
            "solicitud IS NULL OR (solicitud IN ('pendiente', 'aceptada', 'rechazada') AND solicitud_de IS NOT NULL)",
            name="solicitud_valida",
        ),
        CheckConstraint("NOT publico OR (tipo = 'grupo' AND categoria IS NOT NULL)", name="publico_solo_grupo"),
        Index("ix_msj_conversaciones_publicas", "categoria", postgresql_where=text("publico")),
        Index(
            "ix_msj_conversaciones_solicitud",
            "solicitud_de",
            "creada_en",
            postgresql_where=text("solicitud IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16), unique=True, nullable=False, server_default=_codigo("CV", "msj_conversacion_codigo_seq", 6)
    )
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    # Uno a uno: «menor_uuid:mayor_uuid» para que haya una sola conversación por par.
    clave_par: Mapped[str | None] = mapped_column(String(80))
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"))
    nombre: Mapped[str | None] = mapped_column(String(40))
    descripcion: Mapped[str | None] = mapped_column(String(200))
    foto_ref: Mapped[str | None] = mapped_column(String(40))
    creado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    entrada: Mapped[str] = mapped_column(String(16), nullable=False, default=EntradaGrupo.INVITACION)
    enlace_codigo: Mapped[str | None] = mapped_column(String(12))
    enlace_activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # Un enlace sin fecha de vencimiento no sirve: todo enlace vence (`grupos.enlace_vigente`).
    enlace_vence_en: Mapped[datetime | None]
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoConversacion.ACTIVA)
    ultima_secuencia: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    ultimo_mensaje_en: Mapped[datetime | None]
    # Solicitud de mensaje (solo uno a uno): None si se escribieron directo.
    solicitud: Mapped[str | None] = mapped_column(String(12))
    solicitud_de: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    solicitud_respondida_en: Mapped[datetime | None]
    # Grupo público: sale en la búsqueda y cualquiera puede pedir entrar. `categoria`: grupo de interés del catálogo.
    publico: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    categoria: Mapped[str | None] = mapped_column(String(40))
    creada_en: Mapped[datetime] = creado_en()


class Participante(Base):
    __tablename__ = "msj_participantes"
    __table_args__ = (
        check_enum("rol", RolParticipante),
        check_enum("estado", EstadoParticipante),
        Index("ix_msj_participantes_usuario", "usuario_id", "estado"),
    )

    conversacion_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("msj_conversaciones.id", ondelete="CASCADE"), primary_key=True
    )
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), primary_key=True)
    rol: Mapped[str] = mapped_column(String(16), nullable=False, default=RolParticipante.MIEMBRO)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoParticipante.ACTIVO)
    invitado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    invitado_en: Mapped[datetime | None]
    unido_en: Mapped[datetime | None]
    salio_en: Mapped[datetime | None]
    leido_hasta: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    silenciada: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    archivada: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    marcada_no_leida: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    solicitado_en: Mapped[datetime | None]
    solicitud_rechazada_en: Mapped[datetime | None]
    # ¿El grupo sale en mi perfil? None: solo si el grupo es público.
    en_perfil: Mapped[bool | None]


class Mensaje(Base):
    __tablename__ = "msj_mensajes"
    __table_args__ = (
        check_enum("tipo", TipoMensaje),
        check_enum("estado", EstadoMensaje),
        UniqueConstraint("autor_id", "id_cliente", name="uq_msj_mensajes_autor_cliente"),
        Index("ix_msj_mensajes_conversacion", "conversacion_id", "secuencia"),
        Index("ix_msj_mensajes_autor", "autor_id", "creado_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    # Global y creciente. Se asigna con un candado de transacción (servicio.enviar), así que el orden de la
    # secuencia es el orden de confirmación: el cursor de reconexión nunca se salta un mensaje.
    secuencia: Mapped[int] = mapped_column(BigInteger, Identity(), unique=True, nullable=False)
    conversacion_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("msj_conversaciones.id", ondelete="CASCADE"), nullable=False
    )
    autor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))  # None: Clover
    tipo: Mapped[str] = mapped_column(String(16), nullable=False, default=TipoMensaje.TEXTO)
    texto: Mapped[str] = mapped_column(Text, nullable=False, default="")  # ya filtrado: lo único que ven
    fragmentos: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    # Original, solo si el filtro ocultó algo. Sale enmascarado y solo al panel, dentro de un reporte.
    original: Mapped[str | None] = mapped_column(Text, info=SENSIBLE)
    adjuntos: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"))
    titulo: Mapped[str | None] = mapped_column(String(80))
    etiqueta: Mapped[str | None] = mapped_column(String(80))
    en_nombre_de: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoMensaje.VISIBLE)
    oculto_motivo: Mapped[str | None] = mapped_column(String(48))
    cambiado_en: Mapped[datetime | None]
    id_cliente: Mapped[str | None] = mapped_column(String(64))
    creado_en: Mapped[datetime] = creado_en()


class EstadoFoto(StrEnum):
    EN_REVISION = "en_revision"
    PUBLICADA = "publicada"
    RECHAZADA = "rechazada"
    RETIRADA = "retirada"  # la quitó o la cambió quien la subió


MSJ_FOTO_CODIGO_SEQ = Sequence("msj_foto_codigo_seq", start=1)


class Foto(Base):
    """Una foto que verá mucha gente: la de un grupo (sin mensaje) o la de una novedad o un grupo público."""

    __tablename__ = "msj_fotos"
    __table_args__ = (
        check_enum("estado", EstadoFoto),
        CheckConstraint("estado <> 'rechazada' OR motivo_codigo IS NOT NULL", name="rechazada_con_motivo"),
        UniqueConstraint("mensaje_id", "referencia", name="uq_msj_fotos_mensaje_referencia"),
        Index("ix_msj_fotos_estado", "estado", "subida_en"),
        Index("ix_msj_fotos_conversacion", "conversacion_id", "subida_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16), unique=True, nullable=False, server_default=_codigo("FT", "msj_foto_codigo_seq", 6)
    )
    referencia: Mapped[str] = mapped_column(String(40), nullable=False)
    conversacion_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("msj_conversaciones.id", ondelete="CASCADE"), nullable=False
    )
    mensaje_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("msj_mensajes.id", ondelete="CASCADE"))
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoFoto.EN_REVISION)
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    motivo_texto: Mapped[str | None] = mapped_column(String(200))
    motivo_detalle: Mapped[str | None] = mapped_column(String(500))  # solo lo lee el equipo
    decidida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    decidida_en: Mapped[datetime | None]
    subida_en: Mapped[datetime] = mapped_column(nullable=False)


class Intento(Base):
    """Señales del filtro y de escrituras negadas. Nunca guarda el texto."""

    __tablename__ = "msj_intentos"
    __table_args__ = (
        check_enum("tipo", TipoIntento),
        Index("ix_msj_intentos_usuario", "usuario_id", "creado_en"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    conversacion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("msj_conversaciones.id", ondelete="SET NULL"))
    mensaje_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("msj_mensajes.id", ondelete="SET NULL"))
    tipo: Mapped[str] = mapped_column(String(24), nullable=False)
    creado_en: Mapped[datetime] = creado_en()


# ---- Reportes y casos (A14) ---------------------------------------------------------------------------------


class Caso(Base):
    """Agrupa los reportes de un mismo objetivo mientras está por revisar (una fila de la cola de A14)."""

    __tablename__ = "msj_casos"
    __table_args__ = (
        check_enum("estado", EstadoCaso),
        check_enum("riesgo", Riesgo),
        Index(
            "uq_msj_casos_objetivo_abierto",
            "objeto_tipo",
            "objeto_id",
            unique=True,
            postgresql_where=text("estado = 'por_revisar'"),
        ),
        Index("ix_msj_casos_cola", "estado", "riesgo", "vence_en"),
        Index("ix_msj_casos_reportado", "reportado_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False)  # el del primer reporte
    objeto_tipo: Mapped[str] = mapped_column(String(24), nullable=False)
    objeto_id: Mapped[str] = mapped_column(String(64), nullable=False)
    reportado_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoCaso.POR_REVISAR)
    riesgo: Mapped[str] = mapped_column(String(8), nullable=False, default=Riesgo.BAJO)
    motivo_principal: Mapped[str] = mapped_column(String(48), nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    responsable_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    tomado_en: Mapped[datetime | None]
    resuelto_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelto_en: Mapped[datetime | None]
    decision: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    sancion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("msj_sanciones.id", use_alter=True))
    reclamo_pasado_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class Reporte(Base):
    __tablename__ = "msj_reportes"
    __table_args__ = (
        Index("ix_msj_reportes_caso", "caso_id"),
        Index("ix_msj_reportes_reportante", "reportante_id", "creado_en"),
        Index("ix_msj_reportes_objetivo", "objeto_tipo", "objeto_id", "reportante_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16), unique=True, nullable=False, server_default=_codigo("RP", "msj_reporte_codigo_seq", 5)
    )
    caso_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("msj_casos.id"), nullable=False)
    reportante_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    objeto_tipo: Mapped[str] = mapped_column(String(24), nullable=False)
    objeto_id: Mapped[str] = mapped_column(String(64), nullable=False)
    motivo_codigo: Mapped[str] = mapped_column(String(48), nullable=False)
    detalle: Mapped[str | None] = mapped_column(Text)
    evidencias: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    # Copia congelada al reportar (el mensaje y los anteriores, con su original). Dato sensible: sale enmascarada.
    contexto: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, info=SENSIBLE)
    agregados: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    creado_en: Mapped[datetime] = creado_en()


# ---- Sanciones y apelaciones (A15) --------------------------------------------------------------------------


class Sancion(Base):
    __tablename__ = "msj_sanciones"
    __table_args__ = (
        check_enum("tipo", TipoSancion),
        check_enum("estado", EstadoSancion),
        Index("ix_msj_sanciones_usuario", "usuario_id", "estado"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16), unique=True, nullable=False, server_default=_codigo("SN", "msj_sancion_codigo_seq", 5)
    )
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    dias: Mapped[int | None]
    desde: Mapped[datetime] = mapped_column(nullable=False)
    hasta: Mapped[datetime | None]  # suspensión: fin; expulsión y advertencia: None
    motivo_codigo: Mapped[str] = mapped_column(String(48), nullable=False)
    detalle_usuario: Mapped[str] = mapped_column(Text, nullable=False)
    nota_interna: Mapped[str | None] = mapped_column(Text)
    decidida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    caso_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("msj_casos.id"))
    aprobacion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("aprobaciones.id"))
    levantamiento_aprobacion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("aprobaciones.id"))
    reemplaza_a: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("msj_sanciones.id"))
    levantada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    levantada_en: Mapped[datetime | None]
    levantada_motivo: Mapped[str | None] = mapped_column(String(48))
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    creada_en: Mapped[datetime] = creado_en()


class Apelacion(Base):
    __tablename__ = "msj_apelaciones"
    __table_args__ = (
        check_enum("estado", EstadoApelacion),
        UniqueConstraint("sancion_id", name="uq_msj_apelaciones_sancion"),
        Index("ix_msj_apelaciones_estado", "estado", "vence_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16), unique=True, nullable=False, server_default=_codigo("AP", "msj_apelacion_codigo_seq", 5)
    )
    sancion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("msj_sanciones.id"), nullable=False)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    texto: Mapped[str] = mapped_column(Text, nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoApelacion.POR_RESOLVER)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    responsable_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelta_en: Mapped[datetime | None]
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    respuesta: Mapped[str | None] = mapped_column(Text)
    creada_en: Mapped[datetime] = creado_en()
