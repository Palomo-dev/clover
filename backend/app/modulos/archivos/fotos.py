"""Las fotos que ve la gente, en tres tamaños livianos (WebP).

    reducida(archivo, ancho) -> bytes | None      # None: no se pudo abrir la foto; se entrega la original
    preparar(archivo)                             # las tres de una vez, al subirla y sin hacer esperar a nadie
    responder(db, archivo, ancho, ...) -> Response

- La original no se toca: es la que mira el equipo en el panel.
- La reducida vive al lado, con el mismo nombre y su ancho (`…/ab12….jpg` → `…/ab12…-800.webp`). Si falta (fotos de
  antes), se hace la primera vez que alguien la pide y queda guardada.
- Sale derecha y sin los datos de la cámara: ni el modelo del teléfono ni el lugar donde se tomó.
"""

import io
import threading
from collections.abc import Iterator
from enum import IntEnum

import structlog
from fastapi.responses import Response, StreamingResponse
from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from app.core.db import soltar
from app.core.errores import ErrorClover
from app.modulos.archivos import servicio
from app.modulos.archivos.almacen import almacen_actual, ruta_reducida
from app.modulos.archivos.modelos import Archivo

log = structlog.get_logger("clover.fotos")


class Ancho(IntEnum):
    CHICA = 320  # listas y avatares
    MEDIANA = 800  # tarjetas
    GRANDE = 1600  # ficha a todo el ancho


_CALIDAD = {Ancho.CHICA: 74, Ancho.MEDIANA: 78, Ancho.GRANDE: 80}
# Abrir una foto de celular ocupa decenas de MB: pocas a la vez por proceso.
_turno = threading.BoundedSemaphore(2)


def _hacer(archivo: Archivo, anchos: tuple[Ancho, ...]) -> dict[Ancho, bytes]:
    salida: dict[Ancho, bytes] = {}
    with _turno, servicio.abrir(archivo) as flujo, Image.open(io.BytesIO(flujo.read())) as foto:
        if foto.width * foto.height > servicio.PUNTOS_FOTO_MAXIMO:
            raise ValueError("demasiado grande")
        mayor = int(max(anchos))
        foto.draft("RGB", (mayor, mayor))  # un JPEG se puede abrir ya achicado: mucho más rápido y liviano
        derecha = ImageOps.exif_transpose(foto)
        derecha = derecha.convert("RGBA" if "A" in derecha.getbands() or "transparency" in derecha.info else "RGB")
        for ancho in sorted(anchos, reverse=True):
            # Se achica sobre la anterior. El alto queda libre hasta el doble: las fotos verticales no pierden ancho.
            derecha.thumbnail((int(ancho), int(ancho) * 2), Image.Resampling.LANCZOS)
            f = io.BytesIO()
            derecha.save(f, format="WEBP", quality=_CALIDAD[ancho], method=4)
            salida[ancho] = f.getvalue()
    return salida


def _guardar(archivo: Archivo, hechas: dict[Ancho, bytes]) -> None:
    for ancho, contenido in hechas.items():
        try:
            almacen_actual().guardar_reducida(archivo.ruta_interna, int(ancho), contenido)
        except Exception as exc:  # se volverá a hacer la próxima vez
            log.warning("foto_reducida_sin_guardar", referencia=archivo.referencia, tipo=type(exc).__name__)


def reducida(archivo: Archivo, ancho: Ancho) -> bytes | None:
    try:
        with almacen_actual().abrir(ruta_reducida(archivo.ruta_interna, int(ancho))) as flujo:
            return flujo.read()
    except (FileNotFoundError, ErrorClover):
        pass  # todavía no está, o el almacén no quiso decir si está
    try:
        hechas = _hacer(archivo, (ancho,))
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        log.warning("foto_sin_reducir", referencia=archivo.referencia, tipo=type(exc).__name__)
        return None
    _guardar(archivo, hechas)
    return hechas[ancho]


def preparar(archivo: Archivo) -> None:
    try:
        _guardar(archivo, _hacer(archivo, tuple(Ancho)))
    except Exception as exc:  # corre después de responder: la foto ya está guardada y se reduce al pedirla
        log.warning("foto_sin_preparar", referencia=archivo.referencia, tipo=type(exc).__name__)


# ---- Entrega ---------------------------------------------------------------------------------------------------

# Un día en el equipo de quien la vio y una hora en la red de entrega: una foto retirada deja de salir en una hora.
CACHE_PUBLICA = "public, max-age=86400, s-maxage=3600"
# Lo que depende de quién mira se pregunta siempre, pero si no cambió no se vuelve a bajar.
CACHE_PRIVADA = "private, no-cache"


def etiqueta(archivo: Archivo, ancho: Ancho | None = None) -> str:
    return f'"{archivo.sha256[:24]}-{int(ancho or 0)}"'


def coincide(etag: str, if_none_match: str | None) -> bool:
    return bool(if_none_match) and etag in [v.strip().removeprefix("W/") for v in (if_none_match or "").split(",")]


def responder(
    db: Session, archivo: Archivo, ancho: Ancho | None, *, publico: bool, if_none_match: str | None = None
) -> Response:
    """La foto que quien llama YA decidió mostrar. Suelta la base antes de leer el almacén."""
    soltar(db)
    etag = etiqueta(archivo, ancho)
    cabeceras = {
        "ETag": etag,
        "Cache-Control": CACHE_PUBLICA if publico else CACHE_PRIVADA,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
    }
    if coincide(etag, if_none_match):
        return Response(status_code=304, headers=cabeceras)
    if ancho is not None and (contenido := reducida(archivo, ancho)) is not None:
        return Response(contenido, media_type="image/webp", headers=cabeceras)
    flujo = servicio.abrir(archivo)

    def partes() -> Iterator[bytes]:
        with flujo:
            while parte := flujo.read(256 * 1024):
                yield parte

    cabeceras["Content-Length"] = str(archivo.tamano)
    return StreamingResponse(partes(), media_type=archivo.tipo_contenido, headers=cabeceras)
