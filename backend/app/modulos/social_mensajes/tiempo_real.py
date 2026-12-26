"""Tiempo real de los mensajes (PLAN.md §5). Solo de bajada: se envía y se lee por HTTP.

WebSocket `/mensajes/tiempo-real`:
    cliente → {"tipo": "autenticar", "token": "…", "despues": 1234?}   (primero, antes de 10 s; nunca en la URL)
    servidor → {"tipo": "listo", "cursor": n}
    servidor → {"tipo": "mensaje", "mensaje": {…igual que en la lista…}}   (uno por mensaje nuevo, en orden)
    cliente → {"tipo": "ping"}  ·  servidor → {"tipo": "pong"}
    cierre 4401 sin autenticar o con sesión vencida; 4403 cuenta expulsada; 4000 «reconecta» al pasar la duración.

SSE `GET /mensajes/eventos?despues=` (o cabecera `Last-Event-ID`), con `Authorization`: `event: mensaje` con
`id` = secuencia; `: ping` de latido; `event: fin` al pasar la duración (el cliente reconecta).

Autorización: en CADA revisión se calcula en la base a qué conversaciones pertenece la persona en ese momento
(`servicio.conversaciones_visibles`). Nadie elige qué escuchar; si lo quitan de un grupo, deja de recibir.
La base es la fuente (sirve con varias réplicas); el timbre en memoria solo adelanta la revisión.
"""

import asyncio
import contextlib
import json
import threading
import time
import uuid
from collections.abc import AsyncIterator, Iterator
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from fastapi.encoders import jsonable_encoder
from sqlalchemy import func, select
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request

from app.core.db import nueva_sesion
from app.modulos.acceso import servicio as acceso_servicio
from app.modulos.social_mensajes import sanciones, servicio, timbre
from app.modulos.social_mensajes.modelos import EstadoMensaje, Mensaje

ESPERA_AUTENTICACION_SEGUNDOS = 10.0
TICK_SEGUNDOS = 0.25  # cada cuánto se mira el timbre
REVISION_SEGUNDOS = 2.0  # revisión de la base aunque el timbre no suene (otras réplicas)
SESION_SEGUNDOS = 60.0  # cada cuánto se revalida la sesión
LATIDO_SEGUNDOS = 15.0
DURACION_SEGUNDOS = 1800.0
REINTENTO_MS = 3000
LOTE = 100
MAXIMO_CONEXIONES_POR_USUARIO = 3  # WebSocket + SSE abiertos a la vez por persona (en este proceso)

_conexiones: dict[uuid.UUID, int] = {}
_candado_conexiones = threading.Lock()


def hay_cupo(usuario_id: uuid.UUID) -> bool:
    with _candado_conexiones:
        return _conexiones.get(usuario_id, 0) < MAXIMO_CONEXIONES_POR_USUARIO


@contextlib.contextmanager
def _cupo(usuario_id: uuid.UUID) -> Iterator[bool]:
    """Ocupa un cupo de conexión mientras dura el bloque. Rinde False si ya no había cupo."""
    with _candado_conexiones:
        libre = _conexiones.get(usuario_id, 0) < MAXIMO_CONEXIONES_POR_USUARIO
        if libre:
            _conexiones[usuario_id] = _conexiones.get(usuario_id, 0) + 1
    try:
        yield libre
    finally:
        if libre:
            with _candado_conexiones:
                _conexiones[usuario_id] -= 1
                if _conexiones[usuario_id] <= 0:
                    _conexiones.pop(usuario_id, None)


def _cursor_actual() -> int:
    with nueva_sesion() as db:
        return int(db.scalar(select(func.max(Mensaje.secuencia))) or 0)


def _usuario_por_token(token: str) -> tuple[uuid.UUID | None, str | None]:
    """(usuario_id, problema) — problema: «no_autenticado» o «expulsado»."""
    with nueva_sesion() as db:
        usuario, motivo = acceso_servicio.sesion_por_token(db, token)
        if motivo == "expulsada":  # el núcleo ya no acepta la sesión de un expulsado: se cierra con 4403
            return None, "expulsado"
        if usuario is None:
            return None, "no_autenticado"
        ef = sanciones.efecto(db, usuario.id)
        if ef is not None and ef.expulsado:
            return usuario.id, "expulsado"
        return usuario.id, None


def leer_nuevos(usuario_id: uuid.UUID, despues: int) -> tuple[list[dict[str, Any]], int, str | None]:
    """Mensajes nuevos de las conversaciones que la persona puede leer AHORA. (items, cursor, problema)."""
    with nueva_sesion() as db:
        # Una sola foto de la base: si no, entre estas lecturas alguien puede salir de un grupo y recibir lo de después,
        # o llegar un mensaje que el cursor daría por entregado.
        db.connection(execution_options={"isolation_level": "REPEATABLE READ"})
        ef = sanciones.efecto(db, usuario_id)
        if ef is not None and ef.expulsado:
            return [], despues, "expulsado"
        ids, _ = servicio.conversaciones_visibles(db, usuario_id)
        filas: list[Mensaje] = []
        if ids:
            filas = list(
                db.scalars(
                    select(Mensaje)
                    .where(
                        Mensaje.conversacion_id.in_(ids),
                        Mensaje.secuencia > despues,
                        Mensaje.estado != EstadoMensaje.BORRADO,
                    )
                    .order_by(Mensaje.secuencia)
                    .limit(LOTE)
                )
            )
        if len(filas) == LOTE:
            cursor = filas[-1].secuencia
        else:
            # Lo de otras conversaciones no le toca: el cursor avanza hasta lo último confirmado.
            cursor = max(despues, int(db.scalar(select(func.max(Mensaje.secuencia))) or 0))
        return servicio.salidas(db, filas, usuario_id), cursor, None


def _json(datos: dict[str, Any]) -> str:
    return json.dumps(jsonable_encoder(datos), ensure_ascii=False, separators=(",", ":"))


async def websocket(ws: WebSocket) -> None:
    await ws.accept()
    try:
        crudo = await asyncio.wait_for(ws.receive_text(), timeout=ESPERA_AUTENTICACION_SEGUNDOS)
        pedido = json.loads(crudo)
    except (TimeoutError, json.JSONDecodeError, WebSocketDisconnect):
        await _cerrar(ws, 4401, "Autentícate primero.")
        return
    if not isinstance(pedido, dict) or pedido.get("tipo") != "autenticar" or not pedido.get("token"):
        await _cerrar(ws, 4401, "Autentícate primero.")
        return
    token = str(pedido["token"])
    usuario_id, problema = await run_in_threadpool(_usuario_por_token, token)
    if problema == "expulsado":
        await ws.send_text(_json({"tipo": "error", "codigo": "CUENTA_EXPULSADA", "mensaje": "Tu cuenta está cerrada."}))
        await _cerrar(ws, 4403, "Cuenta expulsada.")
        return
    if problema == "no_autenticado" or usuario_id is None:
        await ws.send_text(
            _json({"tipo": "error", "codigo": "NO_AUTENTICADO", "mensaje": "Ingresa de nuevo para seguir."})
        )
        await _cerrar(ws, 4401, "Sesión no válida.")
        return
    with _cupo(usuario_id) as libre:
        if not libre:
            await ws.send_text(
                _json(
                    {
                        "tipo": "error",
                        "codigo": "DEMASIADAS_CONEXIONES",
                        "mensaje": "Ya tienes otras conexiones abiertas.",
                    }
                )
            )
            await _cerrar(ws, 4429, "Demasiadas conexiones.")
            return
        await _atender(ws, pedido, token, usuario_id)


async def _atender(ws: WebSocket, pedido: dict[str, Any], token: str, usuario_id: uuid.UUID) -> None:
    try:
        cursor = (
            int(pedido.get("despues")) if pedido.get("despues") is not None else await run_in_threadpool(_cursor_actual)
        )
    except (TypeError, ValueError):
        cursor = await run_in_threadpool(_cursor_actual)
    await ws.send_text(_json({"tipo": "listo", "cursor": cursor}))

    inicio = ultima_revision = ultima_sesion = ultimo_envio = time.monotonic()
    version = -1
    try:
        while True:
            try:
                crudo = await asyncio.wait_for(ws.receive_text(), timeout=TICK_SEGUNDOS)
                try:
                    entrada = json.loads(crudo)
                except json.JSONDecodeError:
                    entrada = {}
                if isinstance(entrada, dict) and entrada.get("tipo") == "ping":
                    await ws.send_text(_json({"tipo": "pong"}))
                    ultimo_envio = time.monotonic()
            except TimeoutError:
                pass
            ahora = time.monotonic()
            if ahora - inicio >= DURACION_SEGUNDOS:
                await ws.send_text(_json({"tipo": "fin", "motivo": "reconecta", "cursor": cursor}))
                await _cerrar(ws, 4000, "Vuelve a conectarte.")
                return
            if ahora - ultima_sesion >= SESION_SEGUNDOS:
                _, problema = await run_in_threadpool(_usuario_por_token, token)
                ultima_sesion = ahora
                if problema:
                    await _cerrar(ws, 4403 if problema == "expulsado" else 4401, "Sesión terminada.")
                    return
            actual = timbre.version()
            if actual == version and ahora - ultima_revision < REVISION_SEGUNDOS:
                if ahora - ultimo_envio >= LATIDO_SEGUNDOS:
                    await ws.send_text(_json({"tipo": "latido"}))
                    ultimo_envio = ahora
                continue
            version, ultima_revision = actual, ahora
            items, cursor_nuevo, problema = await run_in_threadpool(leer_nuevos, usuario_id, cursor)
            if problema == "expulsado":
                await _cerrar(ws, 4403, "Cuenta expulsada.")
                return
            for item in items:
                await ws.send_text(_json({"tipo": "mensaje", "mensaje": item}))
                ultimo_envio = ahora
            cursor = cursor_nuevo
    except WebSocketDisconnect:
        return


async def _cerrar(ws: WebSocket, codigo: int, razon: str) -> None:
    with contextlib.suppress(RuntimeError):
        await ws.close(code=codigo, reason=razon)


def _evento(nombre: str, datos: dict[str, Any], id_evento: int | None = None) -> str:
    lineas = [f"event: {nombre}"]
    if id_evento is not None:
        lineas.append(f"id: {id_evento}")
    lineas.append("data: " + _json(datos))
    return "\n".join(lineas) + "\n\n"


def autenticar_sse(token: str | None) -> tuple[uuid.UUID | None, str | None]:
    """Para la ruta SSE: valida el token con una sesión propia que se cierra enseguida (el flujo no retiene
    ninguna conexión a la base mientras está abierto)."""
    if not token:
        return None, "no_autenticado"
    return _usuario_por_token(token)


async def flujo_sse(usuario_id: uuid.UUID, token: str, request: Request, despues: int | None) -> AsyncIterator[str]:
    with _cupo(usuario_id) as libre:
        if not libre:
            yield _evento("fin", {"motivo": "demasiadas_conexiones"})
            return
        inicio = ultimo_envio = ultima_revision = ultima_sesion = time.monotonic()
        cursor = despues if despues is not None else await run_in_threadpool(_cursor_actual)
        yield f"retry: {REINTENTO_MS}\n\n"
        yield _evento("listo", {"cursor": cursor}, cursor)
        version = -1
        while True:
            await asyncio.sleep(TICK_SEGUNDOS)
            if await request.is_disconnected():
                return
            ahora = time.monotonic()
            if ahora - inicio >= DURACION_SEGUNDOS:
                yield _evento("fin", {"motivo": "reconecta", "cursor": cursor})
                return
            if ahora - ultima_sesion >= SESION_SEGUNDOS:
                _, problema = await run_in_threadpool(_usuario_por_token, token)
                ultima_sesion = ahora
                if problema:
                    yield _evento("fin", {"motivo": problema})
                    return
            actual = timbre.version()
            if actual == version and ahora - ultima_revision < REVISION_SEGUNDOS:
                if ahora - ultimo_envio >= LATIDO_SEGUNDOS:
                    yield ": ping\n\n"
                    ultimo_envio = ahora
                continue
            version, ultima_revision = actual, ahora
            items, cursor_nuevo, problema = await run_in_threadpool(leer_nuevos, usuario_id, cursor)
            if problema:
                yield _evento("fin", {"motivo": problema})
                return
            for item in items:
                yield _evento("mensaje", item, item["secuencia"])
                ultimo_envio = ahora
            cursor = cursor_nuevo
