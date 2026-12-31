"""Rutas de archivos: subir (multipart), ver metadatos, descargar y borrar.

La subida se lee en flujo: el cuerpo se corta apenas pasa el límite (del propósito si ya llegó ese campo;
si no, el mayor de todos), sin cargarlo entero en memoria. Conviene que los clientes manden `proposito`
ANTES de `archivo` en el formulario para que el corte use el límite exacto desde el primer byte.
"""

import re
from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from app.core.db import obtener_db, soltar
from app.core.errores import ErrorClover
from app.core.limites import limitar
from app.modulos.acceso.dependencias import usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import entrega, fotos, servicio, tipos
from app.modulos.archivos.esquemas import ArchivoSalida
from app.modulos.archivos.modelos import PropositoArchivo

router = APIRouter(tags=["Archivos"])

# Margen para las cabeceras del multipart y el campo `proposito`.
MARGEN_CUERPO = 64 * 1024
# Las que ve la gente: se dejan listas en sus tres tamaños apenas se suben.
PROPOSITOS_CON_REDUCIDAS = {PropositoArchivo.FOTO_PREMIO, PropositoArchivo.FOTO_PERFIL, "foto_grupo"}

_EXTENSION_POR_TIPO = {
    t.tipo_contenido: t.extension for t in (tipos.PDF, tipos.JPG, tipos.PNG, tipos.WEBP, tipos.MP4, tipos.MOV)
}

_CUERPO_SUBIDA: dict[str, Any] = {
    "requestBody": {
        "required": True,
        "content": {
            "multipart/form-data": {
                "schema": {
                    "type": "object",
                    "required": ["proposito", "archivo"],
                    "properties": {
                        "proposito": {
                            "type": "string",
                            "enum": tipos.NOMBRES_PROPOSITOS,
                            "description": "Mándalo antes de `archivo`.",
                        },
                        "archivo": {"type": "string", "format": "binary"},
                    },
                }
            }
        },
    }
}


def _datos_invalidos(campo: str, problema: str) -> ErrorClover:
    return ErrorClover(
        "DATOS_INVALIDOS",
        "Revisa los datos: hay campos que faltan o no son válidos.",
        422,
        {"campos": [{"campo": campo, "problema": problema, "tipo": "multipart"}]},
    )


class _LectorSubida(MultiPartParser):
    """Lector multipart de Starlette con tope por propósito sobre los bytes del archivo."""

    def __init__(self, request: Request) -> None:
        super().__init__(request.headers, _cuerpo_con_tope(request), max_files=1, max_fields=4, max_part_size=1024)
        self.proposito: str | None = None
        self.bytes_archivo = 0

    def on_part_data(self, data: bytes, start: int, end: int) -> None:
        if self._current_part.file is not None:
            self.bytes_archivo += end - start
            limite = tipos.LIMITES_POR_PROPOSITO.get(self.proposito or "")
            tope = limite.tamano_maximo if limite else tipos.tamano_maximo_global()
            if self.bytes_archivo > tope:
                raise servicio.error_demasiado_grande(limite or tipos.LimiteArchivo(frozenset(), tope))
        super().on_part_data(data, start, end)

    def on_part_end(self) -> None:
        super().on_part_end()
        nombre, valor = self.items[-1]
        if nombre == "proposito" and isinstance(valor, str):
            self.proposito = valor.strip()


async def _cuerpo_con_tope(request: Request) -> AsyncIterator[bytes]:
    tope = tipos.tamano_maximo_global() + MARGEN_CUERPO
    leidos = 0
    async for parte in request.stream():
        leidos += len(parte)
        if leidos > tope:
            raise servicio.error_demasiado_grande(tipos.LimiteArchivo(frozenset(), tipos.tamano_maximo_global()))
        yield parte


async def _leer_subida(request: Request) -> tuple[str | None, UploadFile]:
    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        raise _datos_invalidos("archivo", "Envía el archivo como multipart/form-data.")
    largo = request.headers.get("content-length")
    if largo and largo.isdigit() and int(largo) > tipos.tamano_maximo_global() + MARGEN_CUERPO:
        raise servicio.error_demasiado_grande(tipos.LimiteArchivo(frozenset(), tipos.tamano_maximo_global()))
    lector = _LectorSubida(request)
    try:
        formulario = await lector.parse()
    except MultiPartException as exc:
        raise _datos_invalidos("archivo", exc.message) from exc
    archivos = [v for k, v in formulario.multi_items() if isinstance(v, UploadFile)]
    archivo = next((v for k, v in formulario.multi_items() if k == "archivo" and isinstance(v, UploadFile)), None)
    if archivo is None:
        for v in archivos:
            await v.close()
        raise _datos_invalidos("archivo", "Adjunta el archivo en el campo «archivo».")
    proposito = formulario.get("proposito")
    return (proposito.strip() if isinstance(proposito, str) else None), archivo


@router.post(
    "/archivos",
    status_code=201,
    response_model=ArchivoSalida,
    summary="Subir un archivo (R2, R3, R5, R7, R10, R11, R19, C13, C21, A6)",
    description=(
        "Multipart con `proposito` y `archivo`. El tipo se reconoce por el contenido. Devuelve la referencia "
        "`ARC-…` que luego se manda en el paso que la usa. Límites por propósito: fotos JPG/PNG/WEBP 10 MB; "
        "video MP4/MOV 100 MB; documentos PDF/JPG/PNG 10 MB; identidad JPG/PNG 10 MB."
    ),
    dependencies=[Depends(limitar("archivos"))],
    openapi_extra=_CUERPO_SUBIDA,
)
async def subir(
    request: Request,
    despues: BackgroundTasks,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    # Un archivo puede tardar minutos en llegar por datos móviles: mientras tanto no se ocupa una conexión de la base.
    db.commit()
    proposito, archivo = await _leer_subida(request)
    try:
        creado = await run_in_threadpool(
            servicio.subir, db, usuario, proposito, archivo.filename, archivo.file, archivo.size or 0
        )
    finally:
        await archivo.close()
    salida = servicio.a_salida(creado)
    if creado.proposito in PROPOSITOS_CON_REDUCIDAS:
        soltar(db)
        despues.add_task(fotos.preparar, creado)
    return salida


@router.get(
    "/archivos/{referencia}",
    response_model=ArchivoSalida,
    summary="Metadatos de un archivo (dueño o panel)",
)
def ver(referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Any:
    return servicio.a_salida(servicio.obtener_visible(db, usuario, referencia))


def _disposicion(nombre: str, extension: str) -> str:
    raiz = nombre.rsplit(".", 1)[0] if "." in nombre else nombre
    final = f"{raiz or 'archivo'}.{extension}"
    ascii_ = re.sub(r"[^A-Za-z0-9._ -]", "_", final)
    return f"attachment; filename=\"{ascii_}\"; filename*=UTF-8''{quote(final, safe='')}"


@router.get(
    "/archivos/{referencia}/contenido",
    response_class=StreamingResponse,
    summary="Descargar el contenido de un archivo (dueño o panel; la autoridad, solo factura, póliza y resolución)",
    responses={200: {"content": {"application/octet-stream": {}}, "description": "El archivo, con su tipo real."}},
)
def contenido(
    referencia: str,
    enlace: bool = Query(
        False, description="Si el almacén da enlaces firmados, responde 307 al archivo (15 minutos) en vez de mandarlo"
    ),
    ancho: fotos.Ancho | None = Query(None, description="Una foto propia, más liviana y en WebP: 320, 800 o 1600"),
    range_: str | None = Header(None, alias="Range"),
    if_range: str | None = Header(None, alias="If-Range"),
    if_none_match: str | None = Header(None, alias="If-None-Match"),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Response:
    archivo, flujo = servicio.abrir_contenido(db, usuario, referencia, anotar=entrega.es_el_comienzo(range_))
    if ancho and archivo.propietario_id == usuario.id and archivo.tipo_contenido.startswith("image/"):
        flujo.close()
        return fotos.responder(db, archivo, ancho, publico=False, if_none_match=if_none_match)
    if enlace and (directo := servicio.enlace_firmado(archivo)):
        flujo.close()
        return entrega.redirigir(directo)
    extension = _EXTENSION_POR_TIPO.get(archivo.tipo_contenido, "bin")
    return entrega.por_partes(
        db,
        archivo,
        flujo,
        rango=range_,
        if_range=if_range,
        cache="private, no-store",
        cabeceras={
            "Content-Disposition": _disposicion(archivo.nombre_original, extension),
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )


@router.delete("/archivos/{referencia}", status_code=204, summary="Borrar un archivo propio que no esté en uso")
def borrar(referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Response:
    servicio.eliminar(db, usuario, referencia)
    return Response(status_code=204)
