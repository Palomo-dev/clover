"""Esquemas de la API de archivos."""

from datetime import datetime

from pydantic import BaseModel, Field


class ArchivoSalida(BaseModel):
    """Metadatos de un archivo. La ruta interna del almacén nunca sale por la API."""

    referencia: str = Field(examples=["ARC-7KQ2M9XW4RTB"])
    proposito: str = Field(examples=["evidencia"])
    nombre: str = Field(description="Nombre que traía el archivo (solo para mostrar).", examples=["factura-moto.pdf"])
    tipo_contenido: str = Field(description="Tipo real, reconocido por el contenido.", examples=["application/pdf"])
    tamano: int = Field(description="Bytes.", examples=[184320])
    sha256: str
    creado_en: datetime
    url_contenido: str = Field(examples=["/archivos/ARC-7KQ2M9XW4RTB/contenido"])
