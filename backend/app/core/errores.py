"""Formato único de error: {"error": {"codigo", "mensaje", "detalles"}}.

`codigo` es estable (los clientes deciden con él); `mensaje` va en español, tuteando,
y se puede mostrar tal cual.
"""

from typing import Any

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse as _JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException


class JSONResponse(_JSONResponse):
    """JSON con `charset=utf-8` explícito (algunos clientes decodificaban la «ú» como Latin-1)."""

    media_type = "application/json; charset=utf-8"


class DetalleError(BaseModel):
    codigo: str
    mensaje: str
    detalles: dict[str, Any] = {}


class ErrorRespuesta(BaseModel):
    """Formato único de error. `codigo` es estable; ver docs/api/ERRORES.md."""

    error: DetalleError


def _r(descripcion: str) -> dict[str, Any]:
    return {"model": ErrorRespuesta, "description": descripcion}


RESPUESTAS_ERROR: dict[int | str, dict[str, Any]] = {
    400: _r("Datos que no cumplen una regla del negocio"),
    401: _r("Sin sesión o sesión vencida (NO_AUTENTICADO)"),
    403: _r("Sin permiso (SIN_PERMISO, SOLO_LECTURA, SEPARACION_DE_FUNCIONES…)"),
    404: _r("No existe o no es tuyo"),
    409: _r("Conflicto de estado (TRANSICION_NO_PERMITIDA, NUMEROS_NO_DISPONIBLES…)"),
    422: _r("Datos inválidos (DATOS_INVALIDOS con detalles.campos) o regla incumplida"),
    429: _r("Demasiadas consultas o intentos"),
}

log = structlog.get_logger("clover.errores")


class ErrorClover(Exception):
    """Error de negocio con código estable."""

    estado_http = 400

    def __init__(
        self,
        codigo: str,
        mensaje: str,
        estado_http: int | None = None,
        detalles: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.detalles = detalles or {}
        if estado_http is not None:
            self.estado_http = estado_http


class NoEncontrado(ErrorClover):
    estado_http = 404

    def __init__(self, mensaje: str = "No encontramos lo que buscas.", codigo: str = "NO_ENCONTRADO") -> None:
        super().__init__(codigo, mensaje)


class NoAutenticado(ErrorClover):
    estado_http = 401

    def __init__(self, mensaje: str = "Ingresa de nuevo para seguir.") -> None:
        super().__init__("NO_AUTENTICADO", mensaje)


class SinPermiso(ErrorClover):
    estado_http = 403

    def __init__(self, mensaje: str = "No tienes permiso para hacer esto.") -> None:
        super().__init__("SIN_PERMISO", mensaje)


class Conflicto(ErrorClover):
    estado_http = 409


class TransicionNoPermitida(ErrorClover):
    estado_http = 409

    def __init__(self, entidad: str, desde: str, hacia: str) -> None:
        super().__init__(
            "TRANSICION_NO_PERMITIDA",
            f"No se puede pasar {entidad} de «{desde}» a «{hacia}».",
            detalles={"entidad": entidad, "desde": desde, "hacia": hacia},
        )


def cuerpo_error(codigo: str, mensaje: str, detalles: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"error": {"codigo": codigo, "mensaje": mensaje, "detalles": detalles or {}}}


_MENSAJES_HTTP = {
    401: ("NO_AUTENTICADO", "Ingresa de nuevo para seguir."),
    403: ("SIN_PERMISO", "No tienes permiso para hacer esto."),
    404: ("NO_ENCONTRADO", "No encontramos lo que buscas."),
    405: ("METODO_NO_PERMITIDO", "Esta acción no está disponible por este medio."),
    429: (
        "DEMASIADAS_CONSULTAS",
        "Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.",
    ),
}


def instalar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(ErrorClover)
    async def _clover(_: Request, exc: ErrorClover) -> JSONResponse:
        return JSONResponse(status_code=exc.estado_http, content=cuerpo_error(exc.codigo, exc.mensaje, exc.detalles))

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError) -> JSONResponse:
        campos = []
        for e in exc.errors():
            ubicacion = [str(p) for p in e.get("loc", ()) if p not in ("body", "query", "path")]
            campos.append({"campo": ".".join(ubicacion), "problema": e.get("msg", ""), "tipo": e.get("type", "")})
        return JSONResponse(
            status_code=422,
            content=cuerpo_error(
                "DATOS_INVALIDOS",
                "Revisa los datos: hay campos que faltan o no son válidos.",
                {"campos": campos},
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        codigo, mensaje = _MENSAJES_HTTP.get(exc.status_code, ("ERROR_HTTP", "No pudimos atender la solicitud."))
        return JSONResponse(status_code=exc.status_code, content=cuerpo_error(codigo, mensaje))

    @app.exception_handler(Exception)
    async def _inesperado(_: Request, exc: Exception) -> JSONResponse:
        log.exception("error_inesperado", tipo=type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content=cuerpo_error("ERROR_INTERNO", "Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento."),
        )
