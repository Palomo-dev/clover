"""Archivos subidos (fotos, videos, facturas, certificados, pólizas, documentos de verificación).

El contenido vive en un almacén (en ensayo, una carpeta local); en la base solo quedan los metadatos y
la ruta interna, que NUNCA sale por la API. Hacia afuera un archivo es su `referencia` opaca (ARC-…).
"""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import SENSIBLE, creado_en, id_uuid


class PropositoArchivo(StrEnum):
    FOTO_PREMIO = "foto_premio"  # R7
    VIDEO_PREMIO = "video_premio"  # R7
    EVIDENCIA = "evidencia"  # R10: factura, serial, propiedad
    POLIZA = "poliza"  # R11: póliza propia
    CERTIFICADO_CAMARA = "certificado_camara"  # R2
    CERTIFICACION_BANCARIA = "certificacion_bancaria"  # R5
    IDENTIDAD = "identidad"  # R3 y C13: cédula y selfie (sensible)
    FOTO_PERFIL = "foto_perfil"  # R19, C21
    EVIDENCIA_RESULTADO = "evidencia_resultado"  # A6: captura del resultado oficial
    DOCUMENTO_REGISTRO = "documento_registro"  # registro del jugador: fotos del documento (sensible, se borran)


class Archivo(Base):
    __tablename__ = "archivos"
    __table_args__ = (
        # Los módulos registran propósitos nuevos (archivos.tipos.registrar_proposito): la base solo pide formato.
        CheckConstraint("proposito ~ '^[a-z][a-z0-9_]{2,31}$'", name="proposito_formato"),
        CheckConstraint("tamano > 0", name="tamano_positivo"),
        CheckConstraint("lado_cedula IN ('frente', 'respaldo')", name="lado_cedula_valido"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    referencia: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)  # ARC-XXXXXXXXXXXX
    propietario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), index=True, nullable=False)
    proposito: Mapped[str] = mapped_column(String(32), nullable=False)
    nombre_original: Mapped[str] = mapped_column(String(160), nullable=False)
    tipo_contenido: Mapped[str] = mapped_column(String(80), nullable=False)
    tamano: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    # Ruta relativa dentro del almacén, generada por el servidor (nunca la del usuario). No sale por la API.
    ruta_interna: Mapped[str] = mapped_column(String(200), nullable=False, info=SENSIBLE)
    sensible: Mapped[bool] = mapped_column(nullable=False, default=False)
    # Foto de una cédula que ya se revisó y sirve: qué lado es. Vacío en todo lo demás.
    lado_cedula: Mapped[str | None] = mapped_column(String(8))
    creado_en: Mapped[datetime] = creado_en()
    eliminado_en: Mapped[datetime | None]
