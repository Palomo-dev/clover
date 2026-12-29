"""Cómo sale un archivo por la red: qué se puede guardar, qué no se vuelve a bajar y videos por pedazos.

por_partes(db, archivo, flujo, rango=…, cache=…) -> Response     # 200, 206, 304 o 416
"""

import re
from collections.abc import Iterator
from typing import BinaryIO

from fastapi.responses import RedirectResponse, Response, StreamingResponse
from sqlalchemy.orm import Session

from app.core.db import soltar
from app.modulos.archivos.modelos import Archivo

# Un día en el equipo de quien ya la vio y diez minutos en la red de entrega: lo retirado deja de salir ahí en ese rato.
CACHE_PUBLICA = "public, max-age=86400, s-maxage=600"
# Lo que depende de quién mira se pregunta siempre, pero si no cambió no se vuelve a bajar.
CACHE_PRIVADA = "private, no-cache"

_RANGO = re.compile(r"^bytes=(\d*)-(\d*)$")


def etiqueta(archivo: Archivo, ancho: int = 0) -> str:
    return f'"{archivo.sha256[:24]}-{ancho}"'


def coincide(etag: str, if_none_match: str | None) -> bool:
    return bool(if_none_match) and etag in [v.strip().removeprefix("W/") for v in (if_none_match or "").split(",")]


def es_el_comienzo(rango: str | None) -> bool:
    """El navegador pide un video en muchos pedazos: es la misma consulta, y solo el primero se anota."""
    m = _RANGO.match((rango or "").strip())
    return m is None or m.group(1) == "0"


def redirigir(enlace: str) -> Response:
    return RedirectResponse(enlace, status_code=307, headers={"Cache-Control": "private, no-store"})


def por_partes(
    db: Session,
    archivo: Archivo,
    flujo: BinaryIO,
    *,
    rango: str | None = None,
    cache: str = CACHE_PRIVADA,
    if_none_match: str | None = None,
    if_range: str | None = None,
    cabeceras: dict[str, str] | None = None,
) -> Response:
    """Lo que quien llama YA decidió entregar. Suelta la base antes de empezar y cierra el flujo al terminar."""
    etag = etiqueta(archivo)
    comunes = {**(cabeceras or {}), "ETag": etag, "Cache-Control": cache, "X-Content-Type-Options": "nosniff"}
    if coincide(etag, if_none_match):
        flujo.close()
        return Response(status_code=304, headers=comunes)
    if if_range and if_range.strip() != etag:
        rango = None  # lo que tenía a medias es de otro archivo: va completo
    total = archivo.tamano
    inicio, fin, estado = 0, total - 1, 200
    m = _RANGO.match((rango or "").strip())
    if m and (m.group(1) or m.group(2)):
        if m.group(1):
            inicio = int(m.group(1))
            fin = min(int(m.group(2)), total - 1) if m.group(2) else total - 1
        else:
            inicio = max(0, total - int(m.group(2)))
        if inicio > fin or inicio >= total:
            flujo.close()
            return Response(status_code=416, headers={"Content-Range": f"bytes */{total}"})
        estado = 206
    flujo.seek(inicio)
    soltar(db)

    def partes() -> Iterator[bytes]:
        restante = fin - inicio + 1
        with flujo:
            while restante > 0 and (parte := flujo.read(min(1024 * 1024, restante))):
                restante -= len(parte)
                yield parte

    comunes |= {"Accept-Ranges": "bytes", "Content-Length": str(fin - inicio + 1)}
    if estado == 206:
        comunes["Content-Range"] = f"bytes {inicio}-{fin}/{total}"
    return StreamingResponse(partes(), status_code=estado, media_type=archivo.tipo_contenido, headers=comunes)
