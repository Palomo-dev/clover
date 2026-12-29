"""Cómo entra un video y de dónde se sirve, detrás de un adaptador.

- `VideoPropio` (por defecto y el único en producción): mide el archivo de verdad al recibirlo y lo deja en la cola
  para convertirlo en nuestro servidor (`conversion.py`, trabajo `convertir_videos`). No se publica sin convertir.
- `VideoSimulado` (pruebas): acepta lo que declara la app y sirve el mismo archivo.

Se elige con la variable de entorno `CLOVER_SOCIAL_VIDEO`: `propio` o `simulado`.
"""

import os
from dataclasses import dataclass
from typing import Any, BinaryIO, Protocol

from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import Archivo, PropositoArchivo
from app.modulos.archivos.tipos import JPG, MB, MOV, MP4, PNG, WEBP, LimiteArchivo
from app.modulos.social_contenido import conversion

PROPOSITO_VIDEO = "video_contenido"
PROPOSITO_PORTADA = "portada_video"
# Supuesto de producto (R20): MP4 o MOV de hasta 200 MB; portada JPG, PNG o WEBP de hasta 10 MB.
LIMITE_VIDEO = LimiteArchivo(frozenset({MP4, MOV}), 200 * MB)
LIMITE_PORTADA = LimiteArchivo(frozenset({JPG, PNG, WEBP}), 10 * MB)
# Lo que se sirve al público: el video, su portada y la foto de perfil (C19, C21, C22).
PROPOSITOS_SERVIBLES = frozenset({PROPOSITO_VIDEO, PROPOSITO_PORTADA, PropositoArchivo.FOTO_PERFIL.value})

PENDIENTE, LISTA, FALLIDA, NINGUNA = "pendiente", "lista", "fallida", "ninguna"


@dataclass(frozen=True)
class VideoPreparado:
    archivo_ref: str
    nombre: str | None
    tamano: int | None
    tipo_contenido: str
    fuente: dict[str, Any]
    medidas: conversion.Medidas | None = None  # las del archivo; None: valen las que dice la app


class ServicioVideo(Protocol):
    nombre: str

    def preparar(self, db: Session, rifador_id: Any, archivo_ref: str) -> VideoPreparado:
        """Valida el archivo subido y dice qué falta para servirlo."""

    def abrir(self, db: Session, referencia: str) -> tuple[Archivo, BinaryIO]:
        """Contenido servible (video o portada) de una referencia ya aceptada."""


class VideoSimulado:
    nombre = "simulado"
    al_recibir = NINGUNA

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
            fuente={"servicio": self.nombre, "tipo_contenido": archivo.tipo_contenido, "conversion": self.al_recibir},
            medidas=self._medir(db, archivo.referencia),
        )

    def _medir(self, db: Session, referencia: str) -> conversion.Medidas | None:
        return None

    def abrir(self, db: Session, referencia: str) -> tuple[Archivo, BinaryIO]:
        # Quien llama ya decidió que el contenido es visible; el núcleo lo abre sin leer `ruta_interna` aquí
        # (pedido 1 de INTEGRAR.md, atendido al integrar).
        try:
            return archivos.abrir_publico(db, referencia, PROPOSITOS_SERVIBLES)
        except NoEncontrado:
            raise NoEncontrado("No encontramos ese video.", "VIDEO_NO_ENCONTRADO") from None


class VideoPropio(VideoSimulado):
    nombre = "propio"
    al_recibir = PENDIENTE

    def _medir(self, db: Session, referencia: str) -> conversion.Medidas:
        with self.abrir(db, referencia)[1] as flujo:
            try:
                with conversion.copiar(flujo) as ruta:
                    return conversion.medir(ruta)
            except conversion.VideoNoSirve as e:
                raise ErrorClover("VIDEO_INVALIDO", "No podemos leer este archivo. Usa un video MP4 o MOV.", 422) from e


def servicio_video() -> ServicioVideo:
    modo = os.environ.get("CLOVER_SOCIAL_VIDEO", "propio").strip().lower()
    return VideoSimulado() if modo == "simulado" and not obtener_settings().es_produccion else VideoPropio()
