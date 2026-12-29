"""Ningún texto suelto pasa de `TOPE_TEXTO`, tenga o no tope propio su campo.

Las revisiones de texto (teléfonos, enlaces, lenguaje) tardan mucho más mientras más largo es el texto: uno enorme
ocuparía al servidor varios segundos. Aplica a todas las rutas que reciben JSON y a lo que se escribe en la dirección.
"""

import json
from typing import Any

from fastapi import Request
from starlette.requests import HTTPConnection

from app.core.errores import ErrorClover

TOPE_TEXTO = 10_000


def _mas_largo(valor: Any, campo: str = "") -> tuple[int, str]:
    if isinstance(valor, str):
        return len(valor), campo
    if isinstance(valor, dict):
        return max((_mas_largo(v, str(k)) for k, v in valor.items()), default=(0, campo))
    if isinstance(valor, list):
        return max((_mas_largo(v, campo) for v in valor), default=(0, campo))
    return 0, campo


async def tope_de_textos(peticion: HTTPConnection) -> None:
    if len(peticion.scope.get("query_string", b"")) > TOPE_TEXTO:
        raise _error("la dirección")
    if not isinstance(peticion, Request):
        return  # la conexión en vivo del chat no trae cuerpo
    ruta = peticion.scope.get("route")
    if getattr(ruta, "body_field", None) is None or "json" not in peticion.headers.get("content-type", ""):
        return  # los avisos de los proveedores llegan firmados y completos
    cuerpo = await peticion.body()
    if len(cuerpo) <= TOPE_TEXTO:
        return
    try:
        largo, campo = _mas_largo(json.loads(cuerpo))
    except (ValueError, RecursionError):
        return  # el error de siempre lo da FastAPI
    if largo > TOPE_TEXTO:
        raise _error(campo)


def _error(campo: str) -> ErrorClover:
    return ErrorClover(
        "TEXTO_MUY_LARGO",
        f"El texto no puede pasar de {TOPE_TEXTO} caracteres.",
        422,
        detalles={"campo": campo, "maximo": TOPE_TEXTO},
    )
