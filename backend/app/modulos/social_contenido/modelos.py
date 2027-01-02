"""Tablas de la capa social de contenido (prefijo `soc_`): perfiles sociales, seguimientos, bloqueos, videos,
vistas, guardados, compartidos, descartes, territorio de cada rifa y preguntas.

Solo este módulo escribe estas tablas. Las llaves foráneas apuntan al núcleo (`usuarios`, `rifas`), nunca al revés.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    ARRAY,
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Sequence,
    SmallInteger,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, id_uuid, para_buscar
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
        CheckConstraint("char_length(alias) BETWEEN 3 AND 20 AND alias = btrim(alias)", name="alias_formato"),
        Index("uq_soc_perfiles_alias", text("lower(alias)"), unique=True),
        Index("ix_soc_perfiles_buscar", text("alias_buscar gin_trgm_ops"), postgresql_using="gin"),
    )

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    alias: Mapped[str] = mapped_column(String(20), nullable=False)
    alias_buscar: Mapped[str | None] = para_buscar("alias")
    foto_ref: Mapped[str | None] = mapped_column(String(40))
    mostrar_foto: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_intereses: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_siguiendo: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_premios: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_ciudad: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_grupos: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    mostrar_rifas: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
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
    titulo: Mapped[str | None] = mapped_column(String(80))  # optativo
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
    # Los premios que el rifador dijo que salen. null: no lo dijo; vacía: muestra otra cosa de la rifa.
    premios_dichos: Mapped[list[uuid.UUID] | None] = mapped_column(ARRAY(Uuid()))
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
    # Lo que se oye y se lee en el video, según el análisis: {transcripcion, texto_en_pantalla, analizado_en}.
    analisis: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    creado_en: Mapped[datetime] = _momento_servidor()


class Vista(Base):
    """Una vista por persona y video: registrar dos veces no cuenta dos (idempotente por llave primaria)."""

    __tablename__ = "soc_vistas"
    __table_args__ = (Index("ix_soc_vistas_video", "video_id"),)

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    vista_en: Mapped[datetime] = mapped_column(nullable=False)
    segundos: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # Lo pasó en menos de 3 segundos: no cuenta como vista en las cifras de nadie.
    rapida: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))


class Guardado(Base):
    __tablename__ = "soc_guardados"
    __table_args__ = (Index("ix_soc_guardados_video", "video_id"),)

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    guardado_en: Mapped[datetime] = mapped_column(nullable=False)


class RifaGuardada(Base):
    """Las rifas que guardó cada persona, tengan video o no. Guardar un video guarda su rifa."""

    __tablename__ = "soc_rifas_guardadas"
    __table_args__ = (Index("ix_soc_rifas_guardadas_rifa", "rifa_id"),)

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True)
    guardada_en: Mapped[datetime] = mapped_column(nullable=False)


class Compartido(Base):
    __tablename__ = "soc_compartidos"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), index=True)
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    compartido_en: Mapped[datetime] = mapped_column(nullable=False)


class Descarte(Base):
    """«No me interesa»: el video sale del feed de esa persona. `motivo`: precio o combo, si lo dijo."""

    __tablename__ = "soc_descartes"
    __table_args__ = (CheckConstraint("motivo IS NULL OR motivo IN ('precio', 'combo')", name="motivo_valido"),)

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    motivo: Mapped[str | None] = mapped_column(String(10))
    creado_en: Mapped[datetime] = _momento_servidor()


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


# ---- Descubrir según el gusto ---------------------------------------------------------------------------------


class EstadoReconocimiento(StrEnum):
    RECONOCIDO = "reconocido"  # el análisis está seguro
    POR_CONFIRMAR = "por_confirmar"  # poca seguridad o no se vio: lo confirma una persona
    CONFIRMADO = "confirmado"
    NO_APARECE = "no_aparece"  # una persona dijo que ese premio no sale en el video


class VideoPremio(Base):
    """En qué segundos sale cada premio de la rifa."""

    __tablename__ = "soc_video_premios"
    __table_args__ = (
        check_enum("estado", EstadoReconocimiento),
        CheckConstraint("desde IS NULL OR (desde >= 0 AND hasta > desde)", name="segundos_en_orden"),
        Index("ix_soc_video_premios_por_confirmar", "video_id", postgresql_where=text("estado = 'por_confirmar'")),
    )

    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    premio_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("premios_rifa.id", ondelete="CASCADE"), primary_key=True)
    desde: Mapped[int | None] = mapped_column(SmallInteger)
    hasta: Mapped[int | None] = mapped_column(SmallInteger)
    seguridad_pb: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    revisado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    revisado_en: Mapped[datetime | None]


class Origen(StrEnum):
    DECLARADO = "declarado"  # lo escribió el rifador en el premio
    RECONOCIDO = "reconocido"  # se vio en un video, con seguridad suficiente
    PERSONA = "persona"  # lo dijo alguien del panel: no se vuelve a tocar


class PremioDetalle(Base):
    """Qué producto y qué marca es cada premio, con códigos de `vision/catalogo.py`."""

    __tablename__ = "soc_premios_detalle"
    __table_args__ = (
        check_enum("producto_origen", Origen),
        check_enum("marca_origen", Origen),
        Index("ix_soc_premios_detalle_por_confirmar", "premio_id", postgresql_where=text("sugerido IS NOT NULL")),
    )

    premio_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("premios_rifa.id", ondelete="CASCADE"), primary_key=True)
    producto: Mapped[str | None] = mapped_column(String(40))
    producto_origen: Mapped[str | None] = mapped_column(String(12))
    producto_pb: Mapped[int | None] = mapped_column(SmallInteger)
    marca: Mapped[str | None] = mapped_column(String(40))
    marca_origen: Mapped[str | None] = mapped_column(String(12))
    marca_pb: Mapped[int | None] = mapped_column(SmallInteger)
    # {producto, seguridad_pb, contradice, video}: lo que se vio y no se usa hasta que alguien lo confirme.
    sugerido: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    huella: Mapped[str] = mapped_column(String(32), nullable=False)  # del texto leído: si cambia, se lee otra vez
    actualizado_en: Mapped[datetime] = mapped_column(nullable=False)
    revisado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class VideoContenido(Base):
    """Qué se vio en cada video al mirarlo. Una vez por video y por versión del reconocedor."""

    __tablename__ = "soc_video_contenido"
    __table_args__ = (CheckConstraint("estado IN ('listo', 'fallo')", name="estado_valido"),)

    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("soc_videos.id", ondelete="CASCADE"), primary_key=True)
    estado: Mapped[str] = mapped_column(String(8), nullable=False)
    formato: Mapped[str | None] = mapped_column(String(24))  # solo si se está seguro o lo dijo una persona
    formato_origen: Mapped[str | None] = mapped_column(String(12))
    # {formato: [código, seguridad], otros: [[código, seguridad, segundos]], cuadros}. Nada de personas ni textos.
    visto: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'"))
    # {para qué sirve el premio: desde qué segundo se dice}. Aparte de `visto`, que es largo: se lee al abrir Descubrir
    temas: Mapped[dict[str, int]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'"))
    version: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1, server_default="1")
    analizado_en: Mapped[datetime | None]
    # El video en números, un byte por número (`vision/copias.py`): el promedio y cada foto. No es de personas.
    vector: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    vector_cuadros: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)


class TipoSenal(StrEnum):
    VISTA = "vista"
    GUARDADO = "guardado"
    COMPARTIDO = "compartido"
    PREGUNTA = "pregunta"
    COMPRA = "compra"  # solo que compró: nunca cuánto ni cuántos boletos
    DESCARTE = "descarte"
    RIFA = "rifa"  # abrió la página de la rifa
    RESERVA = "reserva"  # apartó números; si compra, queda solo la compra


class SenalGusto(Base):
    """Una por persona, tipo, video o rifa y categoría: repetir lo mismo no suma."""

    __tablename__ = "soc_gustos_senales"
    __table_args__ = (check_enum("tipo", TipoSenal), Index("ix_soc_gustos_senales_en", "en"))

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    tipo: Mapped[str] = mapped_column(String(12), primary_key=True)
    objeto_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)  # el video o la rifa
    categoria: Mapped[str] = mapped_column(String(40), primary_key=True)
    fuerza: Mapped[float] = mapped_column(Float, nullable=False)
    en: Mapped[datetime] = mapped_column(nullable=False)


class PropuestaGusto(Base):
    """«Has visto varias motos, ¿quieres ver más?»: qué se le propuso, cuándo y qué dijo. Una por categoría."""

    __tablename__ = "soc_gustos_propuestas"
    __table_args__ = (
        CheckConstraint("respuesta IS NULL OR respuesta IN ('si', 'no', 'ignorada')", name="respuesta_valida"),
    )

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    categoria: Mapped[str] = mapped_column(String(40), primary_key=True)
    propuesta_en: Mapped[datetime] = mapped_column(nullable=False)
    respuesta: Mapped[str | None] = mapped_column(String(10))
    respondida_en: Mapped[datetime | None]


class GustoPersona(Base):
    """Lo que Descubrir usa de cada persona. Sin fila: aprende y todavía no sabe nada."""

    __tablename__ = "soc_gustos_persona"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    aprender: Mapped[bool] = mapped_column(nullable=False, default=True, server_default=text("true"))
    cierran_pronto: Mapped[bool] = mapped_column(nullable=False, default=True, server_default=text("true"))
    nuevas: Mapped[bool] = mapped_column(nullable=False, default=True, server_default=text("true"))
    distinto: Mapped[bool] = mapped_column(nullable=False, default=True, server_default=text("true"))
    ajustes: Mapped[dict[str, str]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'"))
    aprendido: Mapped[dict[str, float]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'")
    )  # categoría → puntos de lo que hizo, sin lo elegido
    # {producto|marca|formato|tema: {código: de −0,5 a 1}}, y lo que la persona quitó: ["producto:moto-deportiva"]
    detalle: Mapped[dict[str, dict[str, float]]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'")
    )
    detalle_fuera: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'"))
    # {categoría: el promedio en números de los videos que le gustaron, en base64}: cómo se ve lo que le gusta
    parecido: Mapped[dict[str, str]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'"))
    calculado_en: Mapped[datetime | None]
    pendiente: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    borrado_en: Mapped[datetime | None]


class PulsoRifa(Base):
    """A cuánta gente distinta le interesó cada rifa en venta en los últimos días."""

    __tablename__ = "soc_rifas_pulso"

    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True)
    personas: Mapped[int] = mapped_column(Integer, nullable=False)
    interes: Mapped[float] = mapped_column(Float, nullable=False)  # de 0 a 1
    calculado_en: Mapped[datetime] = mapped_column(nullable=False)


class ListaDescubrir(Base):
    """El orden que se le armó a alguien, para no repetirle mientras baja. Dura pocas horas."""

    __tablename__ = "soc_listas_descubrir"
    __table_args__ = (
        Index("ix_soc_listas_descubrir_creada", "creada_en"),
        Index("ix_soc_listas_descubrir_clave", "clave", "creada_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    clave: Mapped[str | None] = mapped_column(String(40))  # sin sesión: el lugar; se comparte unos minutos
    creada_en: Mapped[datetime] = mapped_column(nullable=False)
    videos: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    corte: Mapped[dict[str, Any] | None] = mapped_column(JSONB)  # desde dónde sigue la siguiente parte
    apartados: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    pesos: Mapped[dict[str, float] | None] = mapped_column(JSONB)  # con los que se armó: lo que sigue usa los mismos


class PruebaOrden(Base):
    """Otros pesos de Descubrir, probados unos días con una parte de las personas. Una sola en curso."""

    __tablename__ = "soc_pruebas_orden"
    __table_args__ = (
        CheckConstraint("parte_pb BETWEEN 0 AND 10000", name="parte_valida"),
        CheckConstraint(
            "motivo_fin IS NULL OR motivo_fin IN ('tiempo', 'equipo', 'cambio_de_pesos')", name="motivo_fin_valido"
        ),
        Index(
            "uq_soc_pruebas_orden_activa",
            text("(termino_en IS NULL)"),
            unique=True,
            postgresql_where=text("termino_en IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    pesos: Mapped[dict[str, int]] = mapped_column(JSONB, nullable=False)
    pesos_de_hoy: Mapped[dict[str, int]] = mapped_column(JSONB, nullable=False)
    parte_pb: Mapped[int] = mapped_column(Integer, nullable=False)
    empezo_en: Mapped[datetime] = mapped_column(nullable=False)
    termina_en: Mapped[datetime] = mapped_column(nullable=False)
    termino_en: Mapped[datetime | None]
    motivo_fin: Mapped[str | None] = mapped_column(String(20))
    resultado: Mapped[dict[str, Any] | None] = mapped_column(JSONB)  # cifras de cada lado; de nadie en particular
    # Lo aprendido que se prueba: el mismo de principio a fin, aunque cada noche se aprenda otra vez.
    red_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("soc_redes_gustos.id", ondelete="SET NULL"))


class RedGustos(Base):
    """Lo que se aprendió cada noche de todos juntos (`red_gustos.py`), con su nota en el examen. De nadie."""

    __tablename__ = "soc_redes_gustos"
    __table_args__ = (Index("ix_soc_redes_gustos_entrenada_en", "entrenada_en"),)

    id: Mapped[uuid.UUID] = id_uuid()
    entrenada_en: Mapped[datetime] = mapped_column(nullable=False)
    version: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    media: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    pesos: Mapped[list[float]] = mapped_column(JSONB, nullable=False)
    sirve: Mapped[bool] = mapped_column(nullable=False)
    nota: Mapped[float] = mapped_column(Float, nullable=False)
    nota_de_hoy: Mapped[float] = mapped_column(Float, nullable=False)
    personas: Mapped[int] = mapped_column(Integer, nullable=False)
    vistas: Mapped[int] = mapped_column(Integer, nullable=False)


class AjusteVision(Base):
    """Lo que el reconocedor aprendió cada noche de las correcciones del panel (`correcciones.py`), con sus notas."""

    __tablename__ = "soc_ajustes_vision"
    __table_args__ = (Index("ix_soc_ajustes_vision_aprendido_en", "aprendido_en"),)

    id: Mapped[uuid.UUID] = id_uuid()
    aprendido_en: Mapped[datetime] = mapped_column(nullable=False)
    version: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    ajuste: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    sirve: Mapped[bool] = mapped_column(nullable=False)
    nota: Mapped[float] = mapped_column(Float, nullable=False)
    nota_de_hoy: Mapped[float] = mapped_column(Float, nullable=False)
    examen_fijo: Mapped[float] = mapped_column(Float, nullable=False)
    examen_fijo_de_hoy: Mapped[float] = mapped_column(Float, nullable=False)
    videos: Mapped[int] = mapped_column(Integer, nullable=False)


class AprendizajeNoche(Base):
    """Cada aprendizaje de cada noche (`noche.py`): cuántas veces se intentó y, si falló, por qué."""

    __tablename__ = "soc_aprendizajes_noche"

    trabajo: Mapped[str] = mapped_column(String(40), primary_key=True)
    noche: Mapped[date] = mapped_column(primary_key=True)
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    intento_en: Mapped[datetime | None]
    listo: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    falla: Mapped[str | None] = mapped_column(String(120))


class PersonaPruebaOrden(Base):
    """Quién está en la prueba en curso y con qué pesos ve Descubrir. Se borra al terminar."""

    __tablename__ = "soc_pruebas_orden_personas"

    prueba_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("soc_pruebas_orden.id", ondelete="CASCADE"), primary_key=True
    )
    usuario_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    con_otros: Mapped[bool] = mapped_column(nullable=False)
    entro_en: Mapped[datetime] = mapped_column(nullable=False)
