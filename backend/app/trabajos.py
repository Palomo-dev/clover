"""Trabajos en segundo plano, por carriles.

En internet corren en su propio proceso (`python -m app.modulos.piloto.arranque trabajos`), para que un video que se
convierte no le quite procesador a quien está comprando; ahí la API lleva CLOVER_TRABAJOS_INTERVALO_SEGUNDOS = 0. En el
computador, con un solo proceso, corren dentro de la API. A mano, una vez y en orden: `python -m app.trabajos`.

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
import contextlib
import signal
import tempfile
import threading
import time
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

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
        "avisos.avisos_recibos",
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
    # El correo del banco confirma la compra de alguien que está mirando la pantalla. Lee por red: en su propio carril.
    "banco": ("breb.leer_correos", "breb.vencer"),
    "operador": ("insistir_al_operador",),
    # Lee las páginas de las loterías y, si está claro, confirma el resultado.
    "resultados": ("leer_resultados",),
    # Le preguntan a un modelo.
    "respuestas": (
        "asistente.responder_automaticas",
        "revision_automatica.revision_automatica",
        "revision_automatica.revision_muestra",
    ),
    # Convierte y mira los videos en este mismo procesador: hasta un minuto por video.
    "videos": ("social_contenido.convertir_videos", "social_contenido.reconocer_contenido"),
    "sellado": ("transparencia.transparencia_sellos",),
    # Le habla por red al empaque del video: aparte y seguido, porque es lo que ve la gente mientras mira.
    "pulsos": ("en_vivo.pulsos_en_vivo",),
    # Vuelve a prender el video que se cayó e insiste en el corte que falló.
    "vivos": ("en_vivo.vigilar_en_vivos",),
    FONDO: (),
}
RAPIDOS = {
    "sorteo",
    "personas",
    "avisos",
    "correos",
    "banco",
    "pulsos",
    "vivos",
}  # cada CLOVER_TRABAJOS_INTERVALO_RAPIDO_SEGUNDOS

TURNO_SEGUNDOS = 10.0
RESPIRO_SEGUNDOS = 0.05  # entre tandas: deja pasar a las peticiones y a los otros carriles
VUELVE_EN_SEGUNDOS = 1.0  # si quedó algo por hacer
LENTO_SEGUNDOS = 30.0
ATRASO_SEGUNDOS = 300.0  # un carril rápido que no termina una vuelta en este tiempo está pegado
ANOTA_CADA_SEGUNDOS = 60.0
LATIDO = Path(tempfile.gettempdir()) / "clover-trabajos"  # lo mira la comprobación de vida del contenedor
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


async def _atender(
    carril: str, cada: float, hilos: ThreadPoolExecutor, parar: threading.Event, vueltas: dict[str, float]
) -> None:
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
        vueltas[carril] = time.monotonic()


async def ciclo(intervalo: float, intervalo_rapido: float = 5, vueltas: dict[str, float] | None = None) -> None:
    """Todos los carriles a la vez, hasta que se cancele. Al apagar espera la tanda que esté a medias. En `vueltas`
    anota cuándo terminó cada carril la última."""
    vueltas = {} if vueltas is None else vueltas
    parar = threading.Event()
    rapido = min(intervalo, intervalo_rapido)
    hilos = ThreadPoolExecutor(max_workers=len(CARRILES), thread_name_prefix="trabajos")  # propios: uno por carril
    try:
        await asyncio.gather(
            *(_atender(c, rapido if c in RAPIDOS else intervalo, hilos, parar, vueltas) for c in CARRILES)
        )
    finally:
        parar.set()
        hilos.shutdown(wait=True, cancel_futures=True)


# ---- proceso propio ----------------------------------------------------------------------------------------------


def _leer_reloj() -> None:
    """El reloj de ensayo lo cambian desde la API, que es otro proceso."""
    from app.modulos.catalogo.servicio import cargar_reloj

    with nueva_sesion() as db:
        cargar_reloj(db)


async def servir(parar: asyncio.Event, intervalo: float, intervalo_rapido: float, latido: Path = LATIDO) -> None:
    """Los carriles hasta que suene `parar`. Mientras ninguno rápido esté pegado, toca el archivo `latido`."""
    vueltas = dict.fromkeys(RAPIDOS, time.monotonic())
    anotado = -ANOTA_CADA_SEGUNDOS
    tarea = asyncio.create_task(ciclo(intervalo, intervalo_rapido, vueltas))
    try:
        while not parar.is_set() and not tarea.done():
            try:
                await asyncio.to_thread(_leer_reloj)
            except Exception:  # la base no responde: los carriles también lo anotan y siguen intentando
                log.exception("reloj_sin_leer")
            ya = time.monotonic()
            if pegados := sorted(c for c in RAPIDOS if ya - vueltas[c] > ATRASO_SEGUNDOS):
                log.error("trabajos_pegados", carriles=pegados)
            else:
                latido.touch()
                if ya - anotado >= ANOTA_CADA_SEGUNDOS:
                    log.info("trabajos_al_dia")  # si deja de salir, en AWS suena una alarma
                    anotado = ya
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(parar.wait(), intervalo_rapido)
    finally:
        tarea.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await tarea


def correr_siempre() -> None:
    """Hasta que el sistema pida apagar. Quien llama ya registró los trabajos (`import app.main`)."""
    from app.core.config import obtener_settings

    s = obtener_settings()

    async def todo() -> None:
        parar, bucle = asyncio.Event(), asyncio.get_running_loop()
        for senal in (signal.SIGTERM, signal.SIGINT):
            signal.signal(senal, lambda *_: bucle.call_soon_threadsafe(parar.set))
        # 0 apaga los de la API: este proceso existe para correrlos.
        await servir(parar, s.trabajos_intervalo_segundos or 30, s.trabajos_intervalo_rapido_segundos)

    asyncio.run(todo())


if __name__ == "__main__":
    import app.main  # noqa: F401  (registra los trabajos)
    from app import trabajos  # este archivo corre como `__main__`: los registrados están en el módulo de verdad

    print(trabajos.ejecutar_una_vez())
