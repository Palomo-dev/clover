"""Tablas de la capa social de contenido (prefijo `soc_`): perfiles sociales, seguimientos, bloqueos, videos,
vistas, guardados, compartidos, descartes, territorio de cada rifa y preguntas.

Solo este módulo escribe estas tablas. Las llaves foráneas apuntan al núcleo (`usuarios`, `rifas`), nunca al revés.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    ARRAY,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    Sequence,
    SmallInteger,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, id_uuid
from app.core.modelos_comunes import creado_en as _momento_servidor


class QuienEscribe(StrEnum):
    TODOS = "todos"
    SEGUIDOS = "seguidos"  # «Personas que sigo»
    NADIE = "nadie"


class EstadoVideo(StrEnum):
    EN_REVISION = "en_revision"
    PUBLICADO = "publicado"
    RECHAZADO = "rechazado"
    RETIRADO = "retirado"


class Riesgo(StrEnum):
    ALTO = "alto"
    MEDIO = "medio"
    BAJO = "bajo"


class OrigenRetiro(StrEnum):
    RIFADOR = "rifador"
    SISTEMA = "sistema"  # cierre de ventas
    MODERACION = "moderacion"


class AlcanceTerritorio(StrEnum):
    NACIONAL = "nacional"
    DEPARTAMENTAL = "departamental"


class OrigenOcultamiento(StrEnum):
    RIFADOR = "rifador"
    MODERACION = "moderacion"


V = EstadoVideo
MAQUINA_VIDEO = MaquinaEstados[EstadoVideo](
    "el video",
    {
        V.EN_REVISION: [V.PUBLICADO, V.RECHAZADO, V.RETIRADO],
        # en_revision solo por «Deshacer» del panel dentro de los 10 segundos.
        V.PUBLICADO: [V.RETIRADO, V.EN_REVISION],
        V.RECHAZADO: [],
        V.RETIRADO: [],
    },
)

VIDEO_CODIGO_SEQ = Sequence("soc_video_codigo_seq", start=1)
PREGUNTA_CODIGO_SEQ = Sequence("soc_pregunta_codigo_seq", start=1)


class PerfilSocial(Base):
    """Alias público, foto y privacidad. Privado por defecto: solo el alias se ve."""

    __tablename__ = "soc_perfiles"
    __table_args__ = (
        check_enum("quien_escribe", QuienEscribe),
        CheckConstraint("alias ~ '^[a-z0-9._]{3,20}$'", name="alias_formato"),
        Index("uq_soc_perfiles_alias", text("lower(alias)"), unique=True),
    )

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    alias: Mapped[str] = mapped_column(String(20), nullable=False)
    foto_ref: Mapped[str | None] = mapped_column(String(40))
    mostrar_foto: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_intereses: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_siguiendo: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_premios: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    quien_escribe: Mapped[str] = mapped_column(String(12), nullable=False, default=QuienEscribe.SEGUIDOS)
    creado_en: Mapped[datetime] = _momento_servidor()
    actualizado_en: Mapped[datetime] = _momento_servidor()


class Seguimiento(Base):
    __tablename__ = "soc_seguimientos"
    __table_args__ = (
        CheckConstraint("seguidor_id <> seguido_id", name="no_a_si_mismo"),
        Index("ix_soc_seguimientos_seguido", "seguido_id", "creado_en"),
    )

    seguidor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    seguido_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    creado_en: Mapped[datetime] = _momento_servidor()


class Bloqueo(Base):
    __tablename__ = "soc_bloqueos"
    __table_args__ = (
        CheckConstraint("bloqueador_id <> bloqueado_id", name="no_a_si_mismo"),
        Index("ix_soc_bloqueos_bloqueado", "bloqueado_id"),
    )

    bloqueador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    bloqueado_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    creado_en: Mapped[datetime] = _momento_servidor()


class Video(Base):
    __tablename__ = "soc_videos"
    __table_args__ = (
        check_enum("estado", EstadoVideo),
        check_enum("riesgo", Riesgo),
        CheckConstraint(
            "retiro_origen IS NULL OR retiro_origen IN ('rifador', 'sistema', 'moderacion')",
            name="retiro_origen_valido",
        ),
        CheckConstraint("duracion_segundos > 0 AND ancho > 0 AND alto > 0", name="medidas_positivas"),
        Index("ix_soc_videos_estado_publicado", "estado", "publicado_en"),
        Index("ix_soc_videos_rifador_recibido", "rifador_id", "recibido_en"),
        Index("ix_soc_videos_rifa_estado", "rifa_id", "estado"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(12),
        unique=True,
        nullable=False,
        server_default=text("'VD-' || lpad(nextval('soc_video_codigo_seq')::text, 5, '0')"),
    )
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoVideo.EN_REVISION)
    texto: Mapped[str] = mapped_column(String(150), nullable=False)
    archivo_ref: Mapped[str] = mapped_column(String(40), nullable=False)
    nombre_archivo: Mapped[str | None] = mapped_column(String(160))
    tamano: Mapped[int | None]
    portada_ref: Mapped[str | None] = mapped_column(String(40))
    portada_segundo: Mapped[int | None] = mapped_column(SmallInteger)
    duracion_segundos: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    ancho: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    alto: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    fuente: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)  # lo que devuelve el adaptador
    chequeos: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    riesgo: Mapped[str] = mapped_column(String(8), nullable=False, default=Riesgo.BAJO)
    recibido_en: Mapped[datetime] = mapped_column(nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    responsable_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    tomado_en: Mapped[datetime | None]
    decidido_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    decidido_en: Mapped[datetime | None]
    motivos_rechazo: Mapped[list[str] | None] = mapped_column(ARRAY(String(40)))
    nota_rifador: Mapped[str | None] = mapped_column(String(500))
    nota_interna: Mapped[str | None] = mapped_column(String(500))
    motivo_aprobacion: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    publicado_en: Mapped[datetime | None]
    retirado_en: Mapped[datetime | None]
    retiro_origen: Mapped[str | None] = mapped_column(String(12))
    retiro_motivo: Mapped[str | None] = mapped_column(String(500))
    historial: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    creado_en: Mapped[datetime] = _momento_servidor()


class Vista(Base):
    """Una vista por persona y video: registrar dos veces no cuenta dos (idempotente por llave primaria)."""

    __tablename__ = "soc_vistas"
    __table_args__ = (Index("ix_soc_vistas_video", "video_id"),)

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    vista_en: Mapped[datetime] = mapped_column(nullable=False)
    segundos: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Guardado(Base):
    __tablename__ = "soc_guardados"
    __table_args__ = (Index("ix_soc_guardados_video", "video_id"),)

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    guardado_en: Mapped[datetime] = mapped_column(nullable=False)


class Compartido(Base):
    __tablename__ = "soc_compartidos"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), index=True)
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    compartido_en: Mapped[datetime] = mapped_column(nullable=False)


class Descarte(Base):
    """«No me interesa»: el video sale del feed de esa persona."""

    __tablename__ = "soc_descartes"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    creado_en: Mapped[datetime] = _momento_servidor()


class TerritorioRifa(Base):
    """Dónde está autorizada una rifa. Sin fila = nacional (supuesto, ver PLAN.md §1.9)."""

    __tablename__ = "soc_territorios_rifa"
    __table_args__ = (
        check_enum("alcance", AlcanceTerritorio),
        CheckConstraint(
            "alcance = 'nacional' OR cardinality(departamentos) > 0", name="departamental_con_departamentos"
        ),
    )

    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True)
    alcance: Mapped[str] = mapped_column(String(16), nullable=False)
    departamentos: Mapped[list[str]] = mapped_column(ARRAY(String(2)), nullable=False, default=list)
    fuente: Mapped[str] = mapped_column(String(120), nullable=False)
    actualizado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    actualizado_en: Mapped[datetime] = _momento_servidor()


class Pregunta(Base):
    __tablename__ = "soc_preguntas"
    __table_args__ = (
        CheckConstraint(
            "oculta_origen IS NULL OR oculta_origen IN ('rifador', 'moderacion')", name="oculta_origen_valido"
        ),
        Index("ix_soc_preguntas_rifa_creada", "rifa_id", "creada_en"),
        Index("ix_soc_preguntas_autor_creada", "autor_id", "creada_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(12),
        unique=True,
        nullable=False,
        server_default=text("'PR-' || lpad(nextval('soc_pregunta_codigo_seq')::text, 5, '0')"),
    )
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    autor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    texto: Mapped[str] = mapped_column(String(280), nullable=False)
    creada_en: Mapped[datetime] = mapped_column(nullable=False)
    respuesta: Mapped[str | None] = mapped_column(String(500))
    respondida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    respondida_en: Mapped[datetime | None]
    respuesta_editada_en: Mapped[datetime | None]
    respuesta_automatica: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    oculta: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    oculta_origen: Mapped[str | None] = mapped_column(String(12))
    oculta_motivo: Mapped[str | None] = mapped_column(Text)
    oculta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    oculta_en: Mapped[datetime | None]
