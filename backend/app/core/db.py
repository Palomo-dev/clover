"""Motor, sesión y base declarativa de SQLAlchemy."""

import asyncio
import os
from collections.abc import AsyncIterator
from datetime import datetime
from typing import Any
from weakref import WeakKeyDictionary

from anyio import CancelScope
from sqlalchemy import BigInteger, DateTime, MetaData, create_engine
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from starlette.concurrency import run_in_threadpool

from app.core import recuerdo
from app.core.config import obtener_settings
from app.core.errores import ErrorClover

CONVENCION_NOMBRES = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=CONVENCION_NOMBRES)
    type_annotation_map: dict[Any, Any] = {  # noqa: RUF012
        datetime: DateTime(timezone=True),
        int: BigInteger,
    }


# Las que abre cada copia de la API, sumadas, son las que caben en la base de Amazon con dos copias (`POR_COPIA`; lo
# cuida `tests/test_entrega.py`). Si se sube un grupo, se baja otro o se agranda la base. La copia de ensayo vive en el
# mismo servidor y abre la mitad (`infra/aws/plantillas/70-ensayo.yaml`).
_ENTRE = 2 if os.environ.get("CLOVER_BD_MITAD") == "true" else 1
CONEXIONES, CONEXIONES_EXTRA = 10 // _ENTRE, 16 // _ENTRE
APARTE, APARTE_EXTRA = 2 // _ENTRE, 3 // _ENTRE
EN_VIVO, EN_VIVO_EXTRA = 2 // _ENTRE, 2 // _ENTRE
POR_COPIA = CONEXIONES + CONEXIONES_EXTRA + APARTE + APARTE_EXTRA + EN_VIVO + EN_VIVO_EXTRA
# Cuántas peticiones usan la base al mismo tiempo. Las demás hacen fila sin ocupar ni conexión ni hilo: si entraran
# todas, unas tendrían la conexión y otras el hilo que la primera necesita para seguir, y se vencería la espera de
# todas. Quedan libres unas conexiones para los trabajos de fondo y para cerrar las que van terminando.
TURNOS = CONEXIONES + CONEXIONES_EXTRA - 6
ESPERA_TURNO = 25.0  # segundos; menos que lo que espera el balanceador
_filas: WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = WeakKeyDictionary()

_motor: Engine | None = None
_motor_aparte: Engine | None = None
_motor_en_vivo: Engine | None = None


class Sesion(Session):
    def expire_all(self) -> None:
        """Pedir que todo se lea de nuevo incluye lo que la petición ya recordaba."""
        super().expire_all()
        recuerdo.olvidar(self)


_fabrica: sessionmaker[Sesion] | None = None


def configurar_motor(url: str | None = None) -> Engine:
    """Crea (o recrea) el motor. Las pruebas lo llaman con la base de pruebas."""
    global _motor, _motor_aparte, _motor_en_vivo, _fabrica
    for viejo in (_motor, _motor_aparte, _motor_en_vivo):
        if viejo is not None:
            viejo.dispose()
    _motor = create_engine(
        url or obtener_settings().database_url,
        pool_pre_ping=True,
        pool_size=CONEXIONES,
        max_overflow=CONEXIONES_EXTRA,
        pool_timeout=10,
        # Una consulta que lleva un minuto ya no la espera nadie: se corta y devuelve su conexión.
        connect_args={"options": "-c timezone=America/Bogota -c statement_timeout=60000"},
    )
    # Pocas conexiones para sentencias sueltas que se guardan de una vez mientras la petición ya tiene la suya. Con las
    # mismas de `_motor`, muchas peticiones a la vez se quedarían todas esperando la segunda conexión.
    _motor_aparte = _de_a_una(_motor, APARTE, APARTE_EXTRA)
    # Mirar un en vivo (el pulso, la página de todos, los avisos y los me gusta) va por las suyas: con cien mil
    # personas, ni le quita un turno a quien compra ni hace esperar los límites con los que se aparta un boleto.
    _motor_en_vivo = _de_a_una(_motor, EN_VIVO, EN_VIVO_EXTRA)
    _fabrica = sessionmaker(bind=_motor, class_=Sesion, expire_on_commit=False, autoflush=False)
    return _motor


def _de_a_una(principal: Engine, fijas: int, extra: int) -> Engine:
    """Un grupo pequeño de conexiones donde cada sentencia se guarda sola."""
    return create_engine(
        principal.url,
        pool_pre_ping=True,
        pool_size=fijas,
        max_overflow=extra,
        pool_timeout=5,
        isolation_level="AUTOCOMMIT",
        connect_args={"options": "-c timezone=America/Bogota -c statement_timeout=5000"},
    )


def motor() -> Engine:
    if _motor is None:
        configurar_motor()
    assert _motor is not None
    return _motor


def motor_aparte() -> Engine:
    if _motor_aparte is None:
        configurar_motor()
    assert _motor_aparte is not None
    return _motor_aparte


def motor_en_vivo() -> Engine:
    if _motor_en_vivo is None:
        configurar_motor()
    assert _motor_en_vivo is not None
    return _motor_en_vivo


def nueva_sesion(conexion: Connection | Engine | None = None) -> Session:
    """Con una conexión, la sesión no la suelta entre un commit y otro (los trabajos guardan ahí su candado). Con un
    motor, usa las de ese grupo."""
    if _fabrica is None:
        configurar_motor()
    assert _fabrica is not None
    return _fabrica() if conexion is None else _fabrica(bind=conexion)


def soltar(db: Session) -> None:
    """Devuelve la conexión antes de una respuesta larga (un video, unos eventos en vivo). FastAPI cierra la sesión solo
    cuando la respuesta terminó de salir: sin esto, treinta personas mirando dejan sin base a las demás. Lo ya leído se
    puede seguir usando; lo que no se guardó, se pierde."""
    db.close()
    turno = db.info.pop("turno", None)
    if turno is not None:
        turno.dejar_desde_otro_hilo()


class _Turno:
    """El lugar de una petición entre las que usan la base. Se deja una sola vez."""

    def __init__(self, fila: asyncio.Semaphore) -> None:
        self._fila, self._bucle, self._puesto = fila, asyncio.get_running_loop(), True

    def dejar(self) -> None:
        if self._puesto:
            self._puesto = False
            self._fila.release()

    def dejar_desde_otro_hilo(self) -> None:
        self._bucle.call_soon_threadsafe(self.dejar)


async def _tomar_turno() -> _Turno:
    bucle = asyncio.get_running_loop()
    fila = _filas.get(bucle)
    if fila is None:
        fila = _filas[bucle] = asyncio.Semaphore(TURNOS)
    try:
        async with asyncio.timeout(ESPERA_TURNO):
            await fila.acquire()
    except TimeoutError:
        raise ErrorClover(
            "MUCHA_GENTE", "Hay mucha gente al mismo tiempo. Espera un momento e inténtalo de nuevo.", 503
        ) from None
    return _Turno(fila)


async def obtener_db() -> AsyncIterator[Session]:
    """Dependencia de FastAPI: una sesión por petición, cuando le toca su turno. Los servicios hacen commit."""
    turno = await _tomar_turno()
    db = nueva_sesion()
    db.info["turno"] = turno
    try:
        yield db
    finally:
        # Aunque la persona haya cerrado la página, la conexión se devuelve. `close` deshace lo que no se guardó.
        try:
            with CancelScope(shield=True):
                await run_in_threadpool(db.close)
        finally:
            turno.dejar()
