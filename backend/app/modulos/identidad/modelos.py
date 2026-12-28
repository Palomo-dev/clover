"""Tabla del módulo (prefijo `ide_`): la prueba de vida. Guarda los pasos y las notas, nunca rasgos del rostro."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, Integer, SmallInteger, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid


class Paso(StrEnum):
    FRENTE = "frente"
    IZQUIERDA = "izquierda"  # la izquierda de la persona
    DERECHA = "derecha"
    CERCA = "cerca"


class EstadoPrueba(StrEnum):
    ABIERTA = "abierta"
    COMPLETA = "completa"
    FALLIDA = "fallida"
    VENCIDA = "vencida"


class PruebaVida(Base):
    """La persona hace, en el orden al azar que pide el servidor, lo que una foto no puede hacer."""

    __tablename__ = "ide_pruebas_vida"
    __table_args__ = (
        check_enum("estado", EstadoPrueba),
        CheckConstraint("hechos >= 0 AND intentos >= 0", name="cuentas_positivas"),
        CheckConstraint(
            "estado <> 'completa' OR (completada_en IS NOT NULL AND vida_pb IS NOT NULL)", name="completa_con_nota"
        ),
        Index("uq_ide_pruebas_vida_abierta", "usuario_id", unique=True, postgresql_where=text("estado = 'abierta'")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False, index=True)
    pasos: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    hechos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)  # fotos que no sirvieron
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoPrueba.ABIERTA)
    # La foto de frente: es la que se compara con la cédula. Las de los demás pasos se borran al revisarlas.
    selfie_ref: Mapped[str | None] = mapped_column(String(40), info=SENSIBLE)
    vida_pb: Mapped[int | None] = mapped_column(Integer)
    ultimo_motivo: Mapped[str | None] = mapped_column(String(24))
    creado_en: Mapped[datetime] = creado_en()
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    completada_en: Mapped[datetime | None]
