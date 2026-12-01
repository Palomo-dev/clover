"""Almacenamiento y conversión de los videos detrás de un adaptador.

- `VideoSimulado` (local y ensayo): usa la subida de archivos que ya existe (`POST /archivos` con el propósito
  `video_contenido`). No convierte: valida la duración y las medidas que declara la app y sirve el mismo archivo.
- `VideoServicioReal`: declarado para un servicio de video real (almacenamiento privado, conversión a HLS,
  miniaturas, URL firmadas). No está implementado: falla con 503 y dice qué falta.

Se elige con la variable de entorno `CLOVER_SOCIAL_VIDEO` (`simulado` por defecto). En producción no puede ser
simulado.
"""

import os
from dataclasses import dataclass
from typing import Any, BinaryIO, Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.almacen import almacen_actual
from app.modulos.archivos.modelos import Archivo
from app.modulos.archivos.tipos import JPG, MB, MOV, MP4, PNG, WEBP, LimiteArchivo

PROPOSITO_VIDEO = "video_contenido"
PROPOSITO_PORTADA = "portada_video"
# Supuesto de producto (R20): MP4 o MOV de hasta 200 MB; portada JPG, PNG o WEBP de hasta 10 MB.
LIMITE_VIDEO = LimiteArchivo(frozenset({MP4, MOV}), 200 * MB)
LIMITE_PORTADA = LimiteArchivo(frozenset({JPG, PNG, WEBP}), 10 * MB)


@dataclass(frozen=True)
class VideoPreparado:
    archivo_ref: str
    nombre: str | None
    tamano: int | None
    tipo_contenido: str
    fuente: dict[str, Any]


class ServicioVideo(Protocol):
    nombre: str

    def preparar(self, db: Session, rifador_id: Any, archivo_ref: str) -> VideoPreparado:
        """Valida el archivo subido y lo deja listo para servir."""

    def abrir(self, db: Session, referencia: str) -> tuple[Archivo, BinaryIO]:
        """Contenido servible (video o portada) de una referencia ya aceptada."""


class VideoSimulado:
    nombre = "simulado"

    def preparar(self, db: Session, rifador_id: Any, archivo_ref: str) -> VideoPreparado:
        ref = (archivo_ref or "").strip()
        if not ref.startswith(archivos.PREFIJO_REFERENCIA):
            raise ErrorClover(
                "ARCHIVO_INVALIDO", "Sube el video antes de enviarlo.", 422, detalles={"campo": "archivo_ref"}
            )
        archivo = archivos.validar_referencia(db, ref, rifador_id, {PROPOSITO_VIDEO})
        assert archivo is not None
        return VideoPreparado(
            archivo_ref=archivo.referencia,
            nombre=archivo.nombre_original,
            tamano=archivo.tamano,
            tipo_contenido=archivo.tipo_contenido,
            fuente={"servicio": self.nombre, "tipo_contenido": archivo.tipo_contenido, "conversion": "ninguna"},
        )

    def abrir(self, db: Session, referencia: str) -> tuple[Archivo, BinaryIO]:
        # Lectura de la tabla de archivos (del núcleo) para servir un contenido que ya es público. Ver INTEGRAR.md:
        # se pide a archivos un contrato `abrir_publico` para no leer `ruta_interna` desde aquí.
        archivo = db.scalar(select(Archivo).where(Archivo.referencia == referencia, Archivo.eliminado_en.is_(None)))
        if archivo is None:
            raise NoEncontrado("No encontramos ese video.", "VIDEO_NO_ENCONTRADO")
        return archivo, almacen_actual().abrir(archivo.ruta_interna)


class VideoServicioReal:
    """Servicio de video de producción: pendiente de elegir proveedor (decisión del usuario)."""

    nombre = "real"

    def _no_disponible(self) -> ErrorClover:
        return ErrorClover(
            "VIDEO_NO_DISPONIBLE",
            "El servicio de video todavía no está conectado.",
            503,
            detalles={
                "falta": [
                    "Elegir el proveedor de almacenamiento y conversión de video",
                    "Credenciales en el gestor de secretos",
                    "Conversión a formatos de reproducción y miniaturas",
                    "Enlaces firmados con vencimiento para reproducir",
                ]
            },
        )

    def preparar(self, db: Session, rifador_id: Any, archivo_ref: str) -> VideoPreparado:
        raise self._no_disponible()

    def abrir(self, db: Session, referencia: str) -> tuple[Archivo, BinaryIO]:
        raise self._no_disponible()


def servicio_video() -> ServicioVideo:
    modo = os.environ.get("CLOVER_SOCIAL_VIDEO", "simulado").strip().lower()
    if obtener_settings().es_produccion and modo == "simulado":
        return VideoServicioReal()
    return VideoServicioReal() if modo == "real" else VideoSimulado()
