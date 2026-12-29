"""Disponibilidad en vivo por Server-Sent Events (C2, C4).

Una rifa que miran mil personas se consulta igual que una que mira una: cada proceso tiene un solo «canal» por rifa, que
lee los conteos cada `INTERVALO_SEGUNDOS` y se los pasa a todos los que la miran. Nadie que mira retiene una conexión de
la base, y el canal se apaga cuando se va el último. Con el cupo lleno (`MAXIMO_MIRANDO`) la app consulta los conteos
cada tanto, que es lo mismo que hace cuando los eventos fallan.
"""

import asyncio
import contextlib
import json
import time
from collections.abc import AsyncIterator, Callable
from typing import Any

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.encoders import jsonable_encoder

from app.core.db import nueva_sesion
from app.modulos.boletos import servicio

INTERVALO_SEGUNDOS = 2.0
LATIDO_SEGUNDOS = 15.0
DURACION_SEGUNDOS = 300.0
REINTENTO_MS = 3000
# Por proceso. Tiene que quedar por debajo de CLOVER_LIMITE_CONCURRENCIA: si no, los que miran dejan sin puesto a los
# que compran.
MAXIMO_MIRANDO = 600

Leer = Callable[[str], dict[str, Any]]


def evento(nombre: str, datos: dict[str, Any], id_evento: str | None = None) -> str:
    lineas = [f"event: {nombre}"]
    if id_evento is not None:
        lineas.append(f"id: {id_evento}")
    lineas.append("data: " + json.dumps(jsonable_encoder(datos), ensure_ascii=False, separators=(",", ":")))
    return "\n".join(lineas) + "\n\n"


def _leer_conteos(codigo: str) -> dict[str, Any]:
    with nueva_sesion() as db:
        return servicio.conteos_en_vivo(db, codigo)


class _Canal:
    """Los conteos de una rifa para todos los que la miran en este proceso."""

    def __init__(self, codigo: str, leer: Leer, primero: dict[str, Any]) -> None:
        self.codigo, self.leer = codigo, leer
        self.datos = primero
        self.texto = evento("conteos", primero, str(primero["version"]))
        self.cortado = False
        self.mirando = 0
        self.cambio = asyncio.Event()
        self.tarea = asyncio.create_task(self._vigilar())

    def _avisar(self) -> None:
        anterior, self.cambio = self.cambio, asyncio.Event()
        anterior.set()

    async def _vigilar(self) -> None:
        while True:
            await asyncio.sleep(INTERVALO_SEGUNDOS)
            try:
                datos = await run_in_threadpool(self.leer, self.codigo)
            except Exception:  # la rifa dejó de ser pública o la base no respondió: cada quien se reconecta
                self.cortado = True
                _canales.pop(self.codigo, None)
                self._avisar()
                return
            if datos["version"] != self.datos["version"]:
                self.datos = datos
                self.texto = evento("conteos", datos, str(datos["version"]))
                self._avisar()


_canales: dict[str, _Canal] = {}
_abriendo: dict[str, asyncio.Task[_Canal]] = {}  # si mil personas entran a la vez, la primera lectura también es una
_mirando = 0


def hay_cupo() -> bool:
    return _mirando < MAXIMO_MIRANDO


async def _abrir(codigo: str, leer: Leer) -> _Canal:
    try:
        canal = _canales[codigo] = _Canal(codigo, leer, await run_in_threadpool(leer, codigo))
        return canal
    finally:
        _abriendo.pop(codigo, None)


async def _entrar(codigo: str, leer: Leer) -> _Canal:
    canal = _canales.get(codigo)
    if canal is None:
        tarea = _abriendo.get(codigo)
        if tarea is None:
            tarea = _abriendo[codigo] = asyncio.create_task(_abrir(codigo, leer))
        # `shield`: si quien la abrió se va, las demás siguen esperándola.
        canal = await asyncio.shield(tarea)
    canal.mirando += 1
    return canal


def _salir(canal: _Canal) -> None:
    canal.mirando -= 1
    if canal.mirando <= 0:
        canal.tarea.cancel()
        if _canales.get(canal.codigo) is canal:
            del _canales[canal.codigo]


async def flujo_conteos(codigo: str, request: Request, leer: Leer = _leer_conteos) -> AsyncIterator[str]:
    global _mirando
    _mirando += 1
    canal: _Canal | None = None
    try:
        inicio = time.monotonic()
        canal = await _entrar(codigo, leer)
        yield f"retry: {REINTENTO_MS}\n\n"
        version = canal.datos["version"]
        yield canal.texto
        ultimo_envio = time.monotonic()
        while True:
            cambio = canal.cambio
            if canal.cortado:
                yield evento("fin", {"motivo": "error", "texto": "Se cortó la conexión en vivo. Vuelve a conectarte."})
                return
            if canal.datos["version"] != version:
                version = canal.datos["version"]
                yield canal.texto
                ultimo_envio = time.monotonic()
                continue
            ahora = time.monotonic()
            if ahora - inicio >= DURACION_SEGUNDOS:
                yield evento("fin", {"motivo": "reconecta", "texto": "Vuelve a conectarte para seguir en vivo."})
                return
            if ahora - ultimo_envio >= LATIDO_SEGUNDOS:
                yield ": ping\n\n"
                ultimo_envio = ahora
            if await request.is_disconnected():
                return
            espera = min(LATIDO_SEGUNDOS - (ahora - ultimo_envio), DURACION_SEGUNDOS - (ahora - inicio), 5.0)
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(cambio.wait(), timeout=max(espera, 0.01))
    finally:
        _mirando -= 1
        if canal is not None:
            _salir(canal)
