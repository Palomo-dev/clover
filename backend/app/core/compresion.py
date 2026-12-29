"""Respuestas de texto comprimidas (JSON, CSV): pesan entre cinco y diez veces menos en el celular.

Solo lo que sale completo de una vez. Los eventos en vivo, los videos y las descargas por partes pasan sin tocarse: un
flujo comprimido se queda esperando y no llega a tiempo. Lo de `/acceso` tampoco: lleva llaves de sesión.
"""

import gzip
import re

from starlette.concurrency import run_in_threadpool

from app.core.seguridad_http import App, Mensaje, Receive, Scope, Send

MINIMO = 1024
EN_HILO = 256 * 1024  # con más de esto se comprime en un hilo, para no frenar a los demás
_TEXTO = re.compile(rb"^(application/(json|problem\+json|geo\+json)|text/(csv|plain|html))\b", re.IGNORECASE)


def _acepta(scope: Scope) -> bool:
    for nombre, valor in scope.get("headers") or []:
        if nombre == b"accept-encoding":
            return any(
                v.split(";")[0].strip() == "gzip" and v.replace(" ", "").partition(";q=")[2] not in ("0", "0.0")
                for v in valor.decode("latin-1").lower().split(",")
            )
    return False


class Comprimir:
    def __init__(self, app: App) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["path"].startswith("/acceso") or not _acepta(scope):
            return await self.app(scope, receive, send)
        inicio: Mensaje | None = None

        async def enviar(mensaje: Mensaje) -> None:
            nonlocal inicio
            if mensaje["type"] == "http.response.start":
                cabeceras = {n.lower(): v for n, v in mensaje["headers"]}
                if (
                    mensaje["status"] in (204, 206, 304)
                    or b"content-encoding" in cabeceras
                    or not _TEXTO.match(cabeceras.get(b"content-type", b""))
                ):
                    return await send(mensaje)
                inicio = mensaje  # se guarda hasta ver si el cuerpo viene completo
                return None
            if inicio is None or mensaje["type"] != "http.response.body":
                return await send(mensaje)
            primero, inicio = inicio, None
            cuerpo = mensaje.get("body", b"")
            largo = next((v for n, v in primero["headers"] if n.lower() == b"content-length"), b"")
            # Con el largo anunciado ya se sabe que vino todo, aunque después llegue un aviso vacío de cierre.
            completo = not mensaje.get("more_body") or largo == str(len(cuerpo)).encode()
            if completo and len(cuerpo) >= MINIMO:
                cuerpo = (
                    await run_in_threadpool(gzip.compress, cuerpo, 5)
                    if len(cuerpo) >= EN_HILO
                    else gzip.compress(cuerpo, 5)
                )
                mensaje = {**mensaje, "body": cuerpo}
                primero["headers"] = [
                    *((n, _debil(n, v)) for n, v in primero["headers"] if n.lower() != b"content-length"),
                    (b"content-encoding", b"gzip"),
                    (b"content-length", str(len(cuerpo)).encode()),
                ]
            primero["headers"] = [*primero["headers"], (b"vary", b"Accept-Encoding")]
            await send(primero)
            await send(mensaje)

        await self.app(scope, receive, enviar)


def _debil(nombre: bytes, valor: bytes) -> bytes:
    """La etiqueta ya no es de los mismos bytes, sino del mismo contenido."""
    return b"W/" + valor if nombre.lower() == b"etag" and not valor.startswith(b"W/") else valor
