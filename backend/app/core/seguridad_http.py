"""Barreras HTTP de la API (middlewares ASGI puros, sin leer cuerpos que no hacen falta).

- `GuardaEnsayo`: qué pasa con `/ensayo/*` según el entorno (ver `Settings.ensayo_en_internet`).
    · producción → todo `/ensayo/*` es 404 antes de autenticar;
    · API en internet (piloto) → `/ensayo/buzon` es 404 y el resto exige sesión con `ensayo.herramientas`;
    · local o ensayo con adaptadores simulados → sin cambios (cada ruta se protege sola).
- `CabecerasSeguridad`: nosniff, sin marcos, sin referer, CSP cerrada (salvo /docs), HSTS fuera de local y
  `Cache-Control: no-store` en las rutas con datos de la persona.
- `LimiteCuerpo`: 413 para cuerpos de más de 1 MB (por Content-Length o contando trozos), salvo `POST /archivos`.
"""

from collections.abc import Awaitable, Callable, MutableMapping
from typing import Any

from starlette.concurrency import run_in_threadpool
from starlette.requests import Request

from app.core import idiomas
from app.core.errores import JSONResponse, cuerpo_error

Scope = MutableMapping[str, Any]
Mensaje = MutableMapping[str, Any]
Receive = Callable[[], Awaitable[Mensaje]]
Send = Callable[[Mensaje], Awaitable[None]]
App = Callable[[Scope, Receive, Send], Awaitable[None]]

PREFIJO_ENSAYO = "/ensayo"
RUTA_BUZON = "/ensayo/buzon"
PERMISO_HERRAMIENTAS = "ensayo.herramientas"
LIMITE_CUERPO = 1024 * 1024
RUTAS_SIN_CACHE = ("/acceso/", "/cuenta/", "/usuarios/", "/admin/", "/avisos")


def es_ensayo(ruta: str) -> bool:
    return ruta == PREFIJO_ENSAYO or ruta.startswith(PREFIJO_ENSAYO + "/")


def _error(estado: int, codigo: str, mensaje: str) -> JSONResponse:
    return JSONResponse(status_code=estado, content=cuerpo_error(codigo, mensaje))


def _permiso_herramientas(token: str) -> int:
    """200 si la sesión tiene `ensayo.herramientas`; 401 sin sesión válida; 403 sin el permiso."""
    from app.core.db import nueva_sesion
    from app.modulos.acceso import permisos
    from app.modulos.acceso.servicio import sesion_por_token

    with nueva_sesion() as db:
        usuario, _ = sesion_por_token(db, token)
        if usuario is None:
            return 401
        return 200 if permisos.puede(db, usuario, PERMISO_HERRAMIENTAS) else 403


class GuardaEnsayo:
    def __init__(self, app: App, modo: str) -> None:
        assert modo in ("cerrado", "panel")
        self.app = app
        self.modo = modo

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not es_ensayo(scope["path"]):
            return await self.app(scope, receive, send)
        ruta = scope["path"].rstrip("/")
        if self.modo == "cerrado" or ruta == RUTA_BUZON:
            return await _error(404, "NO_ENCONTRADO", "No encontramos lo que buscas.")(scope, receive, send)
        if scope["method"] == "OPTIONS":
            return await self.app(scope, receive, send)
        autorizacion = ""
        for nombre, valor in scope.get("headers") or []:
            if nombre == b"authorization":
                autorizacion = valor.decode("latin-1")
        token = autorizacion[7:].strip() if autorizacion.lower().startswith("bearer ") else ""
        estado = await run_in_threadpool(_permiso_herramientas, token) if token else 401
        if estado == 401:
            respuesta = _error(401, "NO_AUTENTICADO", "Ingresa de nuevo para seguir.")
        elif estado == 403:
            respuesta = _error(
                403, "SIN_PERMISO", "Las herramientas de ensayo son solo para el equipo del panel con permiso."
            )
        else:
            return await self.app(scope, receive, send)
        return await respuesta(scope, receive, send)


def quitar_del_openapi(app: Any, predicado: Callable[[str], bool]) -> None:
    original = app.openapi

    def _openapi():  # type: ignore[no-untyped-def]
        esquema = original()
        for ruta in [r for r in esquema.get("paths", {}) if predicado(r)]:
            esquema["paths"].pop(ruta)
        return esquema

    app.openapi = _openapi


class CabecerasSeguridad:
    def __init__(self, app: App, hsts: bool) -> None:
        self.app = app
        self.hsts = hsts

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        ruta: str = scope["path"]
        documentos = ruta.startswith("/docs") or ruta.startswith("/redoc")

        async def enviar(mensaje: Mensaje) -> None:
            if mensaje["type"] == "http.response.start":
                cabeceras = list(mensaje.get("headers") or [])
                presentes = {n.lower() for n, _ in cabeceras}
                extra = [
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"no-referrer"),
                ]
                if not documentos:
                    extra.append((b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"))
                if self.hsts:
                    extra.append((b"strict-transport-security", b"max-age=31536000; includeSubDomains"))
                if ruta.startswith(RUTAS_SIN_CACHE) or ruta in ("/acceso", "/cuenta", "/usuarios", "/admin"):
                    extra.append((b"cache-control", b"no-store"))
                cabeceras += [(n, v) for n, v in extra if n not in presentes]
                mensaje["headers"] = cabeceras
            await send(mensaje)

        await self.app(scope, receive, enviar)


class LimiteCuerpo:
    def __init__(self, app: App, maximo: int = LIMITE_CUERPO) -> None:
        self.app = app
        self.maximo = maximo

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] in ("GET", "HEAD", "OPTIONS", "DELETE"):
            return await self.app(scope, receive, send)
        if scope["method"] == "POST" and scope["path"].rstrip("/") == "/archivos":
            return await self.app(scope, receive, send)  # tiene sus propios límites por propósito
        texto, idioma = idiomas.mensaje(
            f"El cuerpo de la petición pasa de {self.maximo // 1024} KB.", idiomas.de_peticion(Request(scope))
        )
        demasiado = _error(413, "CUERPO_DEMASIADO_GRANDE", texto)
        demasiado.headers.update(idiomas.cabeceras(idioma))
        largo = None
        for nombre, valor in scope.get("headers") or []:
            if nombre == b"content-length":
                try:
                    largo = int(valor)
                except ValueError:
                    largo = None
        if largo is not None:
            if largo > self.maximo:
                return await demasiado(scope, receive, send)
            return await self.app(scope, receive, send)
        # Sin Content-Length (por trozos): se lee hasta el límite y se reenvía tal cual.
        partes: list[bytes] = []
        total = 0
        while True:
            mensaje = await receive()
            if mensaje["type"] != "http.request":
                break
            cuerpo = mensaje.get("body", b"")
            total += len(cuerpo)
            if total > self.maximo:
                return await demasiado(scope, receive, send)
            partes.append(cuerpo)
            if not mensaje.get("more_body", False):
                break
        entregado = False

        async def recibir() -> Mensaje:
            nonlocal entregado
            if not entregado:
                entregado = True
                return {"type": "http.request", "body": b"".join(partes), "more_body": False}
            return await receive()

        await self.app(scope, recibir, send)
