"""Trabajos en segundo plano, por carriles.

Corren dentro del proceso de la API (CLOVER_TRABAJOS_INTERVALO_SEGUNDOS = 0 los apaga). También se pueden correr a mano,
una vez y en orden: `python -m app.trabajos`.

- **Carriles.** Cada uno tiene su hilo: lo que espera una persona nunca queda detrás de un trabajo largo. Los
  trabajos de un mismo carril van uno tras otro, en el orden de `CARRILES`. El que no está en la lista va a «fondo».
- **Una sola vez.** Antes de correr, cada trabajo toma su candado en PostgreSQL. Con varias instancias de la API, si
  otra lo está corriendo, este lo salta. El candado vive en la conexión del trabajo: si se corta, se suelta solo. Pide
  conexión directa a la base (con un PgBouncer por transacción no funciona).
- **Turnos cortos.** Un trabajo largo guarda por tandas y pregunta `sigue()` entre una y otra: si se acaba su turno,
  o la API se está apagando, termina ahí y vuelve en un momento.
- **Fallas.** El trabajo que falla queda en el registro (`trabajo_fallido`) y no detiene a los demás.
"""

import asyncio
import threading
import time
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from contextvars import ContextVar

import structlog
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.db import motor, nueva_sesion

log = structlog.get_logger("clover.trabajos")

FONDO = "fondo"
CARRILES: dict[str, tuple[str, ...]] = {
    "sorteo": (
        "cerrar_ventas_vencidas",
        "transparencia.transparencia_sorteos",
        "transparencia.transparencia_transmisiones",
    ),
    "personas": (
        "liberar_reservas_vencidas",
        "aprobar_pagos_simulados",
        "regalos.elegir_regalos",
        "regalos.vigilar_regalos",
        "asistente.vencer_acciones",
        "juego_responsable.terminar_pausas",
    ),
    "avisos": ("avisos.avisos_programados", "avisos.avisos_repartir", "avisos.avisos_celular"),
    # Salen por red y pueden tardar: aparte, para no frenar el celular.
    "correos": (
        "avisos.avisos_correo",
        "piloto.enviar_correos",
        "transparencia.transparencia_avisos_autoridad",
        "recordar_cuenta_bancaria",
    ),
    "plazos": (
        "reintentar_eventos",
        "dinero_entrega.crear_entregas",
        "dinero_entrega.vencer_entregas",
        "respaldo.vigilar_respaldos",
        "soporte_control.aplicar_cambios_programados",
        "dinero_entrega.sincronizar_desembolsos",
        "dinero_entrega.programar_pagos_solos",
        "dinero_entrega.sacar_pagos_solos",
        "juego_responsable.preguntar_cambios",
        "juego_responsable.cumplir_plazos",
        "juego_responsable.buscar_cobros_tarde",
    ),
    # Le hablan por red a la pasarela, al banco y al operador: un proveedor lento no frena los plazos ni los sorteos.
    "dinero": ("dinero_entrega.enviar_ordenes", "preguntar_pagos_pendientes", "dinero_entrega.leer_cortes"),
    "operador": ("insistir_al_operador",),
    # Le preguntan a un modelo.
    "respuestas": (
        "asistente.responder_automaticas",
        "revision_automatica.revision_automatica",
        "revision_automatica.revision_muestra",
    ),
    # Convierte y mira los videos en este mismo procesador: hasta un minuto por video.
    "videos": ("social_contenido.convertir_videos", "social_contenido.reconocer_contenido"),
    "sellado": ("transparencia.transparencia_sellos",),
    FONDO: (),
}
RAPIDOS = {"sorteo", "personas", "avisos", "correos"}  # cada CLOVER_TRABAJOS_INTERVALO_RAPIDO_SEGUNDOS

TURNO_SEGUNDOS = 10.0
RESPIRO_SEGUNDOS = 0.05  # entre tandas: deja pasar a las peticiones y a los otros carriles
VUELVE_EN_SEGUNDOS = 1.0  # si quedó algo por hacer
LENTO_SEGUNDOS = 30.0
_ESPACIO_CANDADO = 7_310_002  # primer número de pg_try_advisory_lock(espacio, trabajo)

_TRABAJOS: dict[str, Callable[[Session], int]] = {}


def registrar_trabajo(nombre: str, funcion: Callable[[Session], int]) -> None:
    """`funcion(db) -> cuántos elementos procesó`. Debe hacer su propio commit."""
    _TRABAJOS[nombre] = funcion


def del_carril(carril: str) -> list[str]:
    if carril != FONDO:
        return [n for n in CARRILES[carril] if n in _TRABAJOS]
    con_carril = {n for nombres in CARRILES.values() for n in nombres}
    return [n for n in _TRABAJOS if n not in con_carril]


# ---- turnos ------------------------------------------------------------------------------------------------------


class _Turno:
    def __init__(self, parar: threading.Event | None) -> None:
        self.parar, self.hasta, self.quedo = parar, 0.0, False


_turno: ContextVar[_Turno | None] = ContextVar("turno_de_trabajo", default=None)


def sigue() -> bool:
    """¿Alcanza para otra tanda? Se pregunta DESPUÉS del commit. Fuera de un carril (pruebas, a mano) siempre sí."""
    turno = _turno.get()
    if turno is None:
        return True
    if (turno.parar is not None and turno.parar.is_set()) or time.monotonic() >= turno.hasta:
        turno.quedo = True
        return False
    time.sleep(RESPIRO_SEGUNDOS)
    return True


def apagando() -> bool:
    """¿Se está cerrando el servidor? Para lo que no se puede partir en tandas y toca dejar a medias."""
    turno = _turno.get()
    return turno is not None and turno.parar is not None and turno.parar.is_set()


# ---- correr ------------------------------------------------------------------------------------------------------


@contextmanager
def _con_candado(nombre: str) -> Iterator[Session | None]:
    """La sesión del trabajo, o `None` si otra instancia lo tiene. Trabajo y candado comparten conexión."""
    llave = {"e": _ESPACIO_CANDADO, "n": nombre}
    with motor().connect() as conexion:
        es_mio = conexion.scalar(text("SELECT pg_try_advisory_lock(:e, hashtext(:n))"), llave)
        conexion.commit()
        if not es_mio:
            yield None
            return
        try:
            with nueva_sesion(conexion) as db:
                yield db
        finally:
            try:
                conexion.rollback()
                conexion.execute(text("SELECT pg_advisory_unlock(:e, hashtext(:n))"), llave)
                conexion.commit()
            except Exception:  # la conexión se cortó: cerrarla de verdad también suelta el candado
                conexion.invalidate()


def _correr(nombre: str) -> int | None:
    """Cuántos procesó; -1 si falló; `None` si lo está corriendo otra instancia. Nunca lanza."""
    empezo = time.monotonic()
    try:
        with _con_candado(nombre) as db:
            hechos = None if db is None else _TRABAJOS[nombre](db)
    except Exception:
        log.exception("trabajo_fallido", trabajo=nombre)
        hechos = -1
    if (segundos := time.monotonic() - empezo) > LENTO_SEGUNDOS:
        log.warning("trabajo_lento", trabajo=nombre, segundos=round(segundos, 1))
    return hechos


def ejecutar_carril(carril: str, parar: threading.Event | None = None) -> tuple[dict[str, int | None], bool]:
    """Una vuelta del carril. Devuelve lo que hizo cada trabajo y si a alguno se le acabó el turno."""
    turno = _Turno(parar)
    marca = _turno.set(turno)
    resultados: dict[str, int | None] = {}
    try:
        for nombre in del_carril(carril):
            if parar is not None and parar.is_set():
                break
            turno.hasta = time.monotonic() + TURNO_SEGUNDOS
            resultados[nombre] = _correr(nombre)
    finally:
        _turno.reset(marca)
    if any(resultados.values()):
        log.info("trabajos", carril=carril, **{n: v for n, v in resultados.items() if v})
    return resultados, turno.quedo


def ejecutar_una_vez() -> dict[str, int | None]:
    """Todos, uno tras otro y sin límite de turno."""
    return {nombre: _correr(nombre) for carril in CARRILES for nombre in del_carril(carril)}


async def _atender(carril: str, cada: float, hilos: ThreadPoolExecutor, parar: threading.Event) -> None:
    espera = cada
    while True:
        await asyncio.sleep(espera)
        espera = cada
        try:
            _, quedo = await asyncio.get_running_loop().run_in_executor(hilos, ejecutar_carril, carril, parar)
            if quedo:
                espera = min(cada, VUELVE_EN_SEGUNDOS)
        except Exception:  # un carril no se muere nunca: lo intenta en la próxima vuelta
            log.exception("carril_fallido", carril=carril)


async def ciclo(intervalo: float, intervalo_rapido: float = 5) -> None:
    """Todos los carriles a la vez, hasta que se cancele. Al apagar espera la tanda que esté a medias."""
    parar = threading.Event()
    rapido = min(intervalo, intervalo_rapido)
    hilos = ThreadPoolExecutor(max_workers=len(CARRILES), thread_name_prefix="trabajos")  # propios: uno por carril
    try:
        await asyncio.gather(*(_atender(c, rapido if c in RAPIDOS else intervalo, hilos, parar) for c in CARRILES))
    finally:
        parar.set()
        hilos.shutdown(wait=True, cancel_futures=True)


if __name__ == "__main__":
    from app.main import crear_app

    crear_app()
    print(ejecutar_una_vez())
