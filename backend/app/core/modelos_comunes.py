"""Piezas comunes para los modelos de todos los módulos."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, Computed, DateTime, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column


def check_enum(columna: str, enum: type[StrEnum], nombre: str | None = None) -> CheckConstraint:
    """CHECK en la base con los valores válidos del enum (la base también defiende los estados)."""
    valores = ", ".join(f"'{e.value}'" for e in enum)
    return CheckConstraint(f"{columna} IN ({valores})", name=nombre or f"{columna}_valido")


def col_enum(largo: int = 32) -> Mapped[str]:
    return mapped_column(String(largo), nullable=False)


def id_uuid() -> Mapped[uuid.UUID]:
    return mapped_column(primary_key=True, default=uuid.uuid4)


def creado_en() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


def para_buscar(columna: str) -> Mapped[str | None]:
    """El texto de esa columna sin tildes ni signos (función `clover_sencillo`, migración 0073). Lo llena la base."""
    return mapped_column(Text, Computed(f"clover_sencillo({columna})", persisted=True), deferred=True)


# Marca de columnas con datos personales sensibles (documento, cuenta bancaria, biometría).
# Se usa en `info=` de mapped_column; las pruebas de seguridad verifican que ninguna respuesta
# de la API los exponga completos.
SENSIBLE = {"sensible": True}
