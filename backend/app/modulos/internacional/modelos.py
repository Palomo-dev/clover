"""Países, textos legales por país e idioma, y qué versión aceptó cada persona."""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import creado_en, id_uuid


class Pais(Base):
    """Un país donde Clover puede llegar a vender. Sin autoridad que lo autorice no se puede activar."""

    __tablename__ = "paises"
    __table_args__ = (
        CheckConstraint("codigo ~ '^[A-Z]{2}$'", name="codigo_iso"),
        CheckConstraint("moneda ~ '^[A-Z]{3}$'", name="moneda_iso"),
        CheckConstraint("idioma_legal IN ('es', 'en', 'pt')", name="idioma_legal_valido"),
        CheckConstraint("NOT activo OR autoridad IS NOT NULL", name="activo_con_autoridad"),
    )

    codigo: Mapped[str] = mapped_column(String(2), primary_key=True)  # ISO 3166-1
    nombre: Mapped[str] = mapped_column(String(60), nullable=False)
    moneda: Mapped[str] = mapped_column(String(3), nullable=False)  # ISO 4217
    moneda_simbolo: Mapped[str] = mapped_column(String(4), nullable=False)
    moneda_decimales: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    zona_horaria: Mapped[str] = mapped_column(String(40), nullable=False)
    indicativo: Mapped[str] = mapped_column(String(5), nullable=False)
    autoridad: Mapped[str | None] = mapped_column(String(80))
    idioma_legal: Mapped[str] = mapped_column(String(2), nullable=False)  # en el que valen los textos legales
    activo: Mapped[bool] = mapped_column(nullable=False, default=False, server_default="false")


class InteresPais(Base):
    """«Avísame cuando abran»: quién quiere saber cuándo se pueda usar Clover en otro país. Una vez por país."""

    __tablename__ = "paises_intereses"

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    pais: Mapped[str] = mapped_column(ForeignKey("paises.codigo"), primary_key=True, index=True)
    pedido_en: Mapped[datetime] = mapped_column(nullable=False)


class TextoLegal(Base):
    """Una versión publicada. No se edita: si cambia algo, es otra versión."""

    __tablename__ = "textos_legales"
    __table_args__ = (
        UniqueConstraint("clave", "pais", "idioma", "version"),
        CheckConstraint("idioma IN ('es', 'en', 'pt')", name="idioma_valido"),
        CheckConstraint("revision IN ('por_revisar', 'revisado')", name="revision_valida"),
        CheckConstraint(
            "cargado_por IS NULL OR NOT publicado OR (revisado_por IS NOT NULL AND abogado IS NOT NULL)",
            name="publicado_con_revision",
        ),
        CheckConstraint("revisado_por <> cargado_por", name="revisa_otra_persona"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    clave: Mapped[str] = mapped_column(String(40), nullable=False)
    pais: Mapped[str] = mapped_column(ForeignKey("paises.codigo"), nullable=False)
    idioma: Mapped[str] = mapped_column(String(2), nullable=False)
    version: Mapped[str] = mapped_column(String(20), nullable=False)
    titulo: Mapped[str] = mapped_column(String(120), nullable=False)
    contenido: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)  # {"corto": [[t, d]], "puntos": […]}
    huella: Mapped[str] = mapped_column(String(64), nullable=False)
    revision: Mapped[str] = mapped_column(String(16), nullable=False, default="por_revisar")
    vigente_desde: Mapped[date] = mapped_column(nullable=False)
    creado_en: Mapped[datetime] = creado_en()
    # Lo que carga el equipo (`carga.py`). Los textos de base no tienen quién los cargó y salen publicados.
    publicado: Mapped[bool] = mapped_column(nullable=False, default=True, server_default="true")
    cargado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    revisado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    revisado_en: Mapped[datetime | None] = mapped_column()
    abogado: Mapped[str | None] = mapped_column(String(120))
    tarjeta_profesional: Mapped[str | None] = mapped_column(String(40))


class AceptacionLegal(Base):
    """Qué texto exacto aceptó una persona, y cuándo. Es la prueba de su autorización: no se borra con la cuenta."""

    __tablename__ = "aceptaciones_legales"
    __table_args__ = (UniqueConstraint("usuario_id", "texto_id"),)

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False, index=True)
    texto_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("textos_legales.id"), nullable=False)
    # Copia: la prueba se lee sin depender de otra tabla.
    clave: Mapped[str] = mapped_column(String(40), nullable=False)
    pais: Mapped[str] = mapped_column(String(2), nullable=False)
    idioma: Mapped[str] = mapped_column(String(2), nullable=False)
    version: Mapped[str] = mapped_column(String(20), nullable=False)
    huella: Mapped[str] = mapped_column(String(64), nullable=False)
    aceptado_en: Mapped[datetime] = mapped_column(nullable=False)
