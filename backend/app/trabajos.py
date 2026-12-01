"""Trabajos en segundo plano.

Por ahora corren dentro del proceso de la API, en un ciclo cada CLOVER_TRABAJOS_INTERVALO_SEGUNDOS
(0 = apagado). Cada trabajo es idempotente y seguro de correr en paralelo (usa candados de fila), así
que pasar a una cola con workers aparte (decisión técnica del proyecto) no cambia su código: solo
quién los llama. También se pueden correr a mano: `python -m app.trabajos`.
"""

import asyncio
from collections.abc import Callable

import structlog
from sqlalchemy.orm import Session

from app.core.db import nueva_sesion

log = structlog.get_logger("clover.trabajos")

_TRABAJOS: dict[str, Callable[[Session], int]] = {}


def registrar_trabajo(nombre: str, funcion: Callable[[Session], int]) -> None:
    """`funcion(db) -> cuántos elementos procesó`. Debe hacer su propio commit."""
    _TRABAJOS[nombre] = funcion


def ejecutar_una_vez() -> dict[str, int]:
    resultados: dict[str, int] = {}
    for nombre, funcion in list(_TRABAJOS.items()):
        with nueva_sesion() as db:
            try:
                resultados[nombre] = funcion(db)
            except Exception:
                db.rollback()
                log.exception("trabajo_fallido", trabajo=nombre)
                resultados[nombre] = -1
    if any(v for v in resultados.values()):
        log.info("trabajos", **resultados)
    return resultados


async def ciclo(intervalo: int) -> None:
    while True:
        await asyncio.sleep(intervalo)
        await asyncio.to_thread(ejecutar_una_vez)


if __name__ == "__main__":
    from app.main import crear_app

    crear_app()
    print(ejecutar_una_vez())
