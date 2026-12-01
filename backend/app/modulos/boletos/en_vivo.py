"""Disponibilidad en vivo de una rifa (C2 y C4) por Server-Sent Events.

`GET /rifas/{codigo}/numeros/eventos` responde `text/event-stream`:
- al conectar envía `event: conteos` con los conteos y su `version` (el `id` del evento es la versión);
- revisa cada `INTERVALO_SEGUNDOS` y vuelve a enviar `conteos` solo si la versión cambió;
- si pasan `LATIDO_SEGUNDOS` sin enviar nada, manda el comentario `: ping` (mantiene viva la conexión en
  proxies y balanceadores);
- a los `DURACION_SEGUNDOS` envía `event: fin` y cierra: el cliente reconecta (EventSource lo hace solo,
  tras `retry` milisegundos). Así ninguna conexión vive para siempre en un proceso.

Cada revisión abre su propia sesión de base de datos en un hilo (el bucle de eventos no se bloquea y la
conexión no queda tomada entre revisiones). Los tiempos son de la API, no reglas del negocio; las pruebas
los acortan.
"""

import asyncio
import json
import time
from collections.abc import AsyncIterator, Callable
from typing import Any

from fastapi.encoders import jsonable_encoder
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request

from app.core.db import nueva_sesion
from app.modulos.boletos import servicio

INTERVALO_SEGUNDOS = 2.0
LATIDO_SEGUNDOS = 15.0
DURACION_SEGUNDOS = 300.0
REINTENTO_MS = 3000


def evento(nombre: str, datos: dict[str, Any], id_evento: str | None = None) -> str:
    lineas = [f"event: {nombre}"]
    if id_evento is not None:
        lineas.append(f"id: {id_evento}")
    lineas.append("data: " + json.dumps(jsonable_encoder(datos), ensure_ascii=False, separators=(",", ":")))
    return "\n".join(lineas) + "\n\n"


def _leer_conteos(codigo: str) -> dict[str, Any]:
    with nueva_sesion() as db:
        return servicio.conteos_en_vivo(db, codigo)


async def flujo_conteos(
    codigo: str,
    request: Request,
    leer: Callable[[str], dict[str, Any]] = _leer_conteos,
) -> AsyncIterator[str]:
    inicio = time.monotonic()
    datos = await run_in_threadpool(leer, codigo)
    version = datos["version"]
    yield f"retry: {REINTENTO_MS}\n\n"
    yield evento("conteos", datos, str(version))
    ultimo_envio = time.monotonic()
    while True:
        await asyncio.sleep(INTERVALO_SEGUNDOS)
        if await request.is_disconnected():
            return
        ahora = time.monotonic()
        if ahora - inicio >= DURACION_SEGUNDOS:
            yield evento("fin", {"motivo": "reconecta", "texto": "Vuelve a conectarte para seguir en vivo."})
            return
        try:
            datos = await run_in_threadpool(leer, codigo)
        except Exception:  # la rifa dejó de ser pública o la base no respondió: el cliente reconecta
            yield evento("fin", {"motivo": "error", "texto": "Se cortó la conexión en vivo. Vuelve a conectarte."})
            return
        if datos["version"] != version:
            version = datos["version"]
            yield evento("conteos", datos, str(version))
            ultimo_envio = ahora
        elif ahora - ultimo_envio >= LATIDO_SEGUNDOS:
            yield ": ping\n\n"
            ultimo_envio = ahora
