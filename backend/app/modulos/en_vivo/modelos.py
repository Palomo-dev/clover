"""Tablas del en vivo (prefijo `viv_`). «Reconectando» no se guarda: se deduce de la última señal del rifador."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import BigInteger, Date, ForeignKey, Index, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class EstadoVivo(StrEnum):
    PROGRAMADO = "programado"
    EN_PRUEBA = "en_prueba"  # solo lo ve el rifador
    EN_VIVO = "en_vivo"
    TERMINADO = "terminado"
    CORTADO = "cortado"  # lo cerró una persona de Clover, con motivo
    CANCELADO = "cancelado"  # nunca salió al aire


ABIERTOS = (EstadoVivo.PROGRAMADO, EstadoVivo.EN_PRUEBA, EstadoVivo.EN_VIVO)
SALIO = (EstadoVivo.TERMINADO, EstadoVivo.CORTADO)

MAQUINA_VIVO = MaquinaEstados[EstadoVivo](
    "el en vivo",
    {
        EstadoVivo.PROGRAMADO: [EstadoVivo.EN_PRUEBA, EstadoVivo.CANCELADO],
        EstadoVivo.EN_PRUEBA: [EstadoVivo.EN_VIVO, EstadoVivo.PROGRAMADO, EstadoVivo.CANCELADO],
        EstadoVivo.EN_VIVO: [EstadoVivo.TERMINADO, EstadoVivo.CORTADO],
        EstadoVivo.TERMINADO: [],
        EstadoVivo.CORTADO: [],
        EstadoVivo.CANCELADO: [],
    },
)


class Fin(StrEnum):
    RIFADOR = "rifador"  # tocó «Terminar»
    SIN_SENAL = "sin_senal"  # no volvió a tiempo
    TIEMPO = "tiempo"  # llegó al máximo
    RIFA = "rifa"  # la rifa dejó de estar abierta
    CLOVER = "clover"


class EstadoReporte(StrEnum):
    ABIERTO = "abierto"
    CON_CORTE = "con_corte"
    SIN_FALTA = "sin_falta"


class EnVivo(Base):
    __tablename__ = "viv_en_vivos"
    __table_args__ = (
        check_enum("estado", EstadoVivo),
        # Una rifa tiene un solo en vivo abierto a la vez.
        Index(
            "uq_viv_en_vivos_abierto",
            "rifa_id",
            unique=True,
            postgresql_where=text("estado IN ('programado', 'en_prueba', 'en_vivo')"),
        ),
        Index("ix_viv_en_vivos_rifador", "rifador_id", "creado_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, index=True)
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    programado_para: Mapped[datetime | None]
    prueba_en: Mapped[datetime | None]
    inicio_en: Mapped[datetime | None]
    fin_en: Mapped[datetime | None]
    fin_motivo: Mapped[str | None] = mapped_column(String(16))
    senal_en: Mapped[datetime | None]  # la última vez que el navegador del rifador avisó que sigue ahí
    avisar: Mapped[bool] = mapped_column(nullable=False, default=True, server_default=text("true"))
    fijado_id: Mapped[int | None] = mapped_column(BigInteger)
    pico: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # Lo de los servicios de video (`estudio.py`): sala, señal y transmisión. Nunca claves ni permisos.
    estudio: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'"))
    resumen: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    grabacion: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    grabacion_hasta: Mapped[date | None] = mapped_column(Date)
    corte_motivo: Mapped[str | None] = mapped_column(String(40))
    corte_detalle: Mapped[str | None] = mapped_column(Text)
    corte_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    levantado_en: Mapped[datetime | None]  # otra persona revisó el corte: el rifador puede volver a salir
    levantado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    creado_en: Mapped[datetime] = creado_en()


class Comentario(Base):
    __tablename__ = "viv_comentarios"
    __table_args__ = (
        Index("ix_viv_comentarios_en_vivo", "en_vivo_id", "id"),
        # Los del rifador y los de Clover salen siempre en el pulso: se buscan sin leer los de toda la gente.
        Index("ix_viv_comentarios_de_la_casa", "en_vivo_id", "id", postgresql_where=text("del_rifador OR de_clover")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    en_vivo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("viv_en_vivos.id", ondelete="CASCADE"), nullable=False)
    autor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    del_rifador: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    de_clover: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    texto: Mapped[str] = mapped_column(String(200), nullable=False)
    responde_a: Mapped[int | None] = mapped_column(BigInteger)
    en: Mapped[datetime] = mapped_column(nullable=False)
    quitado_en: Mapped[datetime | None]
    quitado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class MeGusta(Base):
    __tablename__ = "viv_me_gusta"

    en_vivo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("viv_en_vivos.id", ondelete="CASCADE"), primary_key=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), primary_key=True)
    en: Mapped[datetime] = mapped_column(nullable=False)


class Recordatorio(Base):
    __tablename__ = "viv_recordatorios"

    en_vivo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("viv_en_vivos.id", ondelete="CASCADE"), primary_key=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), primary_key=True)
    en: Mapped[datetime] = mapped_column(nullable=False)


class Callado(Base):
    """A quien el rifador no deja escribir más en su en vivo. Puede seguir viéndolo."""

    __tablename__ = "viv_callados"

    en_vivo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("viv_en_vivos.id", ondelete="CASCADE"), primary_key=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), primary_key=True)
    en: Mapped[datetime] = mapped_column(nullable=False)


class Presencia(Base):
    """Un reproductor abierto, con un código al azar que no dice quién es. Se borra al terminar."""

    __tablename__ = "viv_presencias"

    en_vivo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("viv_en_vivos.id", ondelete="CASCADE"), primary_key=True)
    sesion: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    ultima_en: Mapped[datetime] = mapped_column(nullable=False)
    # A cuántas personas representa: el N más pequeño de la muestra con el que avisó (`multitud.py`).
    peso: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")


class Medida(Base):
    """Lo que cambia a cada rato mientras mira mucha gente. Va aparte para no tocar la fila del en vivo."""

    __tablename__ = "viv_medidas"

    en_vivo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("viv_en_vivos.id", ondelete="CASCADE"), primary_key=True)
    uno_de: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    antes: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    desde: Mapped[datetime | None]
    me_gusta: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # Sube con cada cosa que debe verse ya (quitar, callar, fijar): ninguna copia de la API entrega un pulso anterior.
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")


class Reporte(Base):
    __tablename__ = "viv_reportes"
    __table_args__ = (
        check_enum("estado", EstadoReporte),
        # Cada persona reporta una vez el en vivo y una vez cada comentario.
        UniqueConstraint("en_vivo_id", "usuario_id", "comentario_id", postgresql_nulls_not_distinct=True),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    en_vivo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("viv_en_vivos.id"), nullable=False)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    comentario_id: Mapped[int | None] = mapped_column(ForeignKey("viv_comentarios.id"))
    motivo: Mapped[str] = mapped_column(String(40), nullable=False)
    detalle: Mapped[str | None] = mapped_column(String(500))
    en: Mapped[datetime] = mapped_column(nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoReporte.ABIERTO)
    resuelto_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelto_en: Mapped[datetime | None]
