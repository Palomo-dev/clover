"""Registro del jugador (Coljuegos, Requerimientos técnicos de rifas 2025, §3.3.2.1), municipios DIVIPOLA y ubicación
de cada compra."""

import uuid
from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any

from sqlalchemy import Boolean, CheckConstraint, Date, ForeignKey, Index, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid


class Genero(StrEnum):
    FEMENINO = "femenino"
    MASCULINO = "masculino"
    OTRO = "otro"


class OrigenDato(StrEnum):
    DOCUMENTO = "documento"  # leído del documento y confirmado por la persona
    CONFIRMADO = "confirmado"  # propuesto por Clover (correo de la cuenta, municipio de la ubicación) y confirmado
    MANUAL = "manual"  # escrito a mano por la persona


class FuenteLectura(StrEnum):
    CODIGO_BARRAS = "codigo_barras"  # PDF417 del reverso de la cédula amarilla
    ZONA_MECANICA = "zona_lectura_mecanica"  # MRZ de la cédula digital, la de extranjería y el pasaporte
    TEXTO_IMPRESO = "texto_impreso"  # reconocimiento del texto impreso
    NO_LEIDO = "no_leido"


class Municipio(Base):
    """DIVIPOLA del DANE (catálogo): `datos/divipola_municipios.csv`, fuente en `datos/FUENTE.md`."""

    __tablename__ = "municipios"
    __table_args__ = (Index("ix_municipios_departamento", "departamento_codigo"),)

    codigo: Mapped[str] = mapped_column(String(5), primary_key=True)  # 05001
    nombre: Mapped[str] = mapped_column(String(80), nullable=False)
    departamento_codigo: Mapped[str] = mapped_column(String(2), nullable=False)
    departamento: Mapped[str] = mapped_column(String(80), nullable=False)
    tipo: Mapped[str] = mapped_column(String(40), nullable=False)
    latitud: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)  # cabecera municipal
    longitud: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    nombre_busqueda: Mapped[str] = mapped_column(String(200), nullable=False)  # sin tildes, minúsculas, con dpto


class LimiteMunicipio(Base):
    """Polígono del Marco Geoestadístico Nacional (MGN) del DANE, cuando se carga (catálogo, opcional)."""

    __tablename__ = "municipios_limites"

    codigo: Mapped[str] = mapped_column(ForeignKey("municipios.codigo"), primary_key=True)
    geometria: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)  # GeoJSON Polygon o MultiPolygon
    lat_min: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    lat_max: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    lon_min: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    lon_max: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    fuente: Mapped[str] = mapped_column(String(200), nullable=False)


class DatosJugador(Base):
    """Formulario de registro del jugador. Nada entra aquí sin que la persona lo confirme."""

    __tablename__ = "datos_jugador"
    __table_args__ = (
        check_enum("genero", Genero),
        CheckConstraint("tipo_documento IN ('cc', 'ce', 'ppt', 'pasaporte')", name="tipo_documento_valido"),
    )

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    tipo_documento: Mapped[str] = mapped_column(String(16), nullable=False)
    numero_documento: Mapped[str] = mapped_column(String(20), nullable=False, info=SENSIBLE)
    primer_nombre: Mapped[str] = mapped_column(String(60), nullable=False)
    segundo_nombre: Mapped[str | None] = mapped_column(String(60))
    primer_apellido: Mapped[str] = mapped_column(String(60), nullable=False)
    segundo_apellido: Mapped[str | None] = mapped_column(String(60))
    genero: Mapped[str] = mapped_column(String(12), nullable=False)
    fecha_nacimiento: Mapped[date] = mapped_column(Date, nullable=False, info=SENSIBLE)
    # Lugar: municipio DIVIPOLA o, si fue fuera de Colombia, el país.
    nacimiento_municipio: Mapped[str | None] = mapped_column(ForeignKey("municipios.codigo"))
    nacimiento_pais: Mapped[str | None] = mapped_column(String(60))
    expedicion_fecha: Mapped[date] = mapped_column(Date, nullable=False)
    expedicion_municipio: Mapped[str | None] = mapped_column(ForeignKey("municipios.codigo"))
    expedicion_pais: Mapped[str | None] = mapped_column(String(60))
    vencimiento_documento: Mapped[date | None] = mapped_column(Date)  # cédula de extranjería y PPT
    correo: Mapped[str] = mapped_column(String(254), nullable=False)
    celular: Mapped[str] = mapped_column(String(16), nullable=False)
    municipio: Mapped[str] = mapped_column(ForeignKey("municipios.codigo"), nullable=False)  # ubicación (DANE)
    direccion: Mapped[str | None] = mapped_column(String(160), info=SENSIBLE)  # de residencia
    # La persona declara si es expuesta políticamente. null: todavía no se le ha preguntado.
    expuesta_politicamente: Mapped[bool | None]
    # {campo: {"origen": documento|confirmado|manual, "fuente": codigo_barras|…|null}}
    origenes: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    confirmado_en: Mapped[datetime] = mapped_column(nullable=False)  # última confirmación (actualización de 12 meses)
    creado_en: Mapped[datetime] = creado_en()


class LecturaDocumento(Base):
    """Lo que el lector sacó de las fotos. Temporal: se borra (y las fotos) al confirmar o al vencer la retención."""

    __tablename__ = "lecturas_documento"

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    lector: Mapped[str] = mapped_column(String(24), nullable=False)
    archivos: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False
    )  # referencias ARC-… (propósito documento_registro)
    campos: Mapped[dict[str, Any] | None] = mapped_column(JSONB, info=SENSIBLE)  # null cuando ya se purgó
    menor_de_edad: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    creada_en: Mapped[datetime] = creado_en()
    borrar_en: Mapped[datetime] = mapped_column(nullable=False)
    purgada_en: Mapped[datetime | None]


class UbicacionCompra(Base):
    """Dónde estaba la persona al reservar y al pagar (§3.3.2.1: latitud y longitud de la compra, código DANE)."""

    __tablename__ = "ubicaciones_compra"
    __table_args__ = (
        CheckConstraint("etapa IN ('reserva', 'pago')", name="etapa_valida"),
        CheckConstraint("sin_ubicacion OR (latitud IS NOT NULL AND longitud IS NOT NULL)", name="ubicacion_o_marca"),
        Index("ix_ubicaciones_compra_reserva", "reserva_id"),
        Index("ix_ubicaciones_compra_pago", "pago_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    etapa: Mapped[str] = mapped_column(String(8), nullable=False)
    reserva_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reservas.id", ondelete="CASCADE"), nullable=False)
    pago_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("pagos.id"))
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    latitud: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    longitud: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    precision_m: Mapped[int | None]
    capturada_en: Mapped[datetime | None]  # la hora que dice el dispositivo
    registrada_en: Mapped[datetime] = mapped_column(nullable=False)  # la hora del servidor
    municipio: Mapped[str | None] = mapped_column(ForeignKey("municipios.codigo"))
    metodo: Mapped[str | None] = mapped_column(String(32))  # limite_oficial | cabecera_mas_cercana | fuera_de_cobertura
    sin_ubicacion: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    motivo: Mapped[str | None] = mapped_column(String(120))  # por qué no hay ubicación (marca de ensayo)
