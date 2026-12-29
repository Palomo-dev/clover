"""Tablas de la revisión automática (prefijo `rev_`): cada revisión con sus razones, la muestra que vuelve a mirar una
persona y los cambios del interruptor de cada área.

Aquí solo quedan códigos, porcentajes y razones escritas: nunca fotos, documentos, números de cuenta, fechas de
nacimiento ni lo que devuelve el proveedor de identidad.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, Index, Sequence, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import check_enum, id_uuid


class Area(StrEnum):
    IDENTIDAD = "identidad"
    PAPELES = "papeles"
    VIDEOS = "videos"
    RIFAS = "rifas"
    FOTOS = "fotos"  # de grupos, novedades y grupos públicos


class Modo(StrEnum):
    APAGADA = "apagada"  # todo lo ve una persona
    OBSERVACION = "observacion"  # revisa en silencio y se compara con lo que decide el equipo
    ENCENDIDA = "encendida"


class Color(StrEnum):
    VERDE = "verde"
    AMARILLO = "amarillo"
    ROJO = "rojo"


class Accion(StrEnum):
    PENDIENTE = "pendiente"  # en la fila del trabajo
    SOLO_ANOTADA = "solo_anotada"  # en observación, o ya lo había decidido una persona
    APROBADA_SOLA = "aprobada_sola"
    LISTA_PARA_APROBAR = "lista_para_aprobar"  # una rifa en verde: la publica una persona
    A_UNA_PERSONA = "a_una_persona"
    FRENADA = "frenada"
    DESCARTADA = "descartada"  # el objeto cambió antes de revisarlo


class DecisionPersona(StrEnum):
    APROBO = "aprobo"
    NO_APROBO = "no_aprobo"


class EstadoMuestra(StrEnum):
    PENDIENTE = "pendiente"
    BIEN = "bien"
    ERROR = "error"


REVISION_CODIGO_SEQ = Sequence("rev_revision_codigo_seq", start=1)


class Revision(Base):
    __tablename__ = "rev_revisiones"
    __table_args__ = (
        check_enum("area", Area),
        check_enum("modo", Modo),
        check_enum("accion", Accion),
        CheckConstraint("color IS NULL OR color IN ('verde', 'amarillo', 'rojo')", name="color_valido"),
        CheckConstraint(
            "decision_persona IS NULL OR decision_persona IN ('aprobo', 'no_aprobo')", name="decision_valida"
        ),
        # Una rifa nunca queda aprobada por el sistema, ni por error.
        CheckConstraint("area <> 'rifas' OR accion <> 'aprobada_sola'", name="rifa_la_aprueba_una_persona"),
        CheckConstraint("accion <> 'aprobada_sola' OR color = 'verde'", name="solo_lo_claro_pasa_solo"),
        Index("ix_rev_revisiones_objeto", "area", "objeto_id", "creada_en"),
        Index("ix_rev_revisiones_area_dia", "area", "creada_en"),
        Index("ix_rev_revisiones_pendientes", "reintentar_en", postgresql_where=text("reintentar_en IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'RV-' || lpad(nextval('rev_revision_codigo_seq')::text, 6, '0')"),
    )
    area: Mapped[str] = mapped_column(String(16), nullable=False)
    objeto_id: Mapped[str] = mapped_column(String(64), nullable=False)  # id interno
    objeto_codigo: Mapped[str] = mapped_column(String(64), nullable=False)  # lo que ve el panel: VD-…, RF-…
    objeto_nombre: Mapped[str | None] = mapped_column(String(160))
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), index=True, nullable=False)
    modo: Mapped[str] = mapped_column(String(16), nullable=False)
    color: Mapped[str | None] = mapped_column(String(10))
    accion: Mapped[str] = mapped_column(String(24), nullable=False, default=Accion.PENDIENTE)
    # [{clave, titulo, color, detalle, valor_pb, minimo_pb}]: todas las condiciones, también las que se cumplen.
    condiciones: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    version_reglas: Mapped[str | None] = mapped_column(String(32))
    minimos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    sin_analisis: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    reintentar_en: Mapped[datetime | None]
    creada_en: Mapped[datetime] = mapped_column(nullable=False)
    revisada_en: Mapped[datetime | None]
    # Lo que decidió después una persona, para comparar.
    decision_persona: Mapped[str | None] = mapped_column(String(12))
    decidida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    decidida_en: Mapped[datetime | None]


class Muestra(Base):
    """De lo que pasó solo, lo que vuelve a mirar una persona."""

    __tablename__ = "rev_muestras"
    __table_args__ = (
        check_enum("estado", EstadoMuestra),
        CheckConstraint("origen IN ('azar', 'reportes')", name="origen_valido"),
        CheckConstraint("estado <> 'error' OR explicacion IS NOT NULL", name="error_con_explicacion"),
        Index("ix_rev_muestras_area_estado", "area", "estado", "elegida_en"),
    )

    revision_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rev_revisiones.id", ondelete="CASCADE"), primary_key=True
    )
    area: Mapped[str] = mapped_column(String(16), nullable=False)
    origen: Mapped[str] = mapped_column(String(12), nullable=False, default="azar")
    elegida_en: Mapped[datetime] = mapped_column(nullable=False)
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoMuestra.PENDIENTE)
    condicion: Mapped[str | None] = mapped_column(String(40))
    explicacion: Mapped[str | None] = mapped_column(Text)
    mirada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    mirada_en: Mapped[datetime | None]


class CambioArea(Base):
    """Cada vez que un área se apaga o se enciende: quién, cuándo y por qué. El modo vigente es un parámetro."""

    __tablename__ = "rev_cambios_area"
    __table_args__ = (check_enum("area", Area), check_enum("hacia", Modo), Index("ix_rev_cambios_area", "area", "en"))

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    area: Mapped[str] = mapped_column(String(16), nullable=False)
    desde: Mapped[str] = mapped_column(String(16), nullable=False)
    hacia: Mapped[str] = mapped_column(String(16), nullable=False)
    motivo_codigo: Mapped[str] = mapped_column(String(48), nullable=False)
    explicacion: Mapped[str] = mapped_column(Text, nullable=False)
    por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))  # vacío: se apagó sola
    aprobado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    en: Mapped[datetime] = mapped_column(nullable=False)
