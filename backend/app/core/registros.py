"""Registros estructurados (JSON) con identificador de petición."""

import logging
import sys
import time
import uuid

import structlog
from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import obtener_settings


def configurar_registros() -> None:
    s = obtener_settings()
    nivel = getattr(logging, s.log_nivel.upper(), logging.INFO)
    logging.basicConfig(format="%(message)s", stream=sys.stdout, level=nivel)
    render = structlog.processors.JSONRenderer() if s.log_json else structlog.dev.ConsoleRenderer()
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            structlog.processors.format_exc_info,
            render,
        ],
        wrapper_class=structlog.make_filtering_bound_logger(nivel),
        logger_factory=structlog.PrintLoggerFactory(),
        cache_logger_on_first_use=True,
    )


class MiddlewarePeticion:
    """Asigna un id a cada petición y registra método, ruta, estado y duración (sin cuerpos ni tokens)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        id_peticion = Headers(scope=scope).get("x-request-id") or uuid.uuid4().hex[:16]
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(id_peticion=id_peticion)
        inicio = time.perf_counter()

        async def enviar(mensaje: Message) -> None:
            if mensaje["type"] == "http.response.start":
                MutableHeaders(scope=mensaje)["x-request-id"] = id_peticion
                structlog.get_logger("clover.http").info(
                    "peticion",
                    metodo=scope["method"],
                    ruta=scope["path"],
                    estado=mensaje["status"],
                    ms=round((time.perf_counter() - inicio) * 1000, 1),
                )
            await send(mensaje)

        await self.app(scope, receive, enviar)
