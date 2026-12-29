"""Motor, sesión y base declarativa de SQLAlchemy."""

from collections.abc import Iterator
from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, MetaData, create_engine
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import obtener_settings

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


_motor: Engine | None = None
_motor_aparte: Engine | None = None
_fabrica: sessionmaker[Session] | None = None


def configurar_motor(url: str | None = None) -> Engine:
    """Crea (o recrea) el motor. Las pruebas lo llaman con la base de pruebas."""
    global _motor, _motor_aparte, _fabrica
    for viejo in (_motor, _motor_aparte):
        if viejo is not None:
            viejo.dispose()
    _motor = create_engine(
        url or obtener_settings().database_url,
        pool_pre_ping=True,
        pool_size=10,
        max_overflow=20,
        pool_timeout=10,
        # Una consulta que lleva un minuto ya no la espera nadie: se corta y devuelve su conexión.
        connect_args={"options": "-c timezone=America/Bogota -c statement_timeout=60000"},
    )
    # Pocas conexiones para sentencias sueltas que se guardan de una vez mientras la petición ya tiene la suya. Con las
    # mismas de `_motor`, muchas peticiones a la vez se quedarían todas esperando la segunda conexión.
    _motor_aparte = create_engine(
        _motor.url,
        pool_pre_ping=True,
        pool_size=2,
        max_overflow=3,
        pool_timeout=5,
        isolation_level="AUTOCOMMIT",
        connect_args={"options": "-c timezone=America/Bogota -c statement_timeout=5000"},
    )
    _fabrica = sessionmaker(bind=_motor, expire_on_commit=False, autoflush=False)
    return _motor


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


def nueva_sesion(conexion: Connection | None = None) -> Session:
    """Con `conexion`, la sesión no la suelta entre un commit y otro (los trabajos guardan ahí su candado)."""
    if _fabrica is None:
        configurar_motor()
    assert _fabrica is not None
    return _fabrica() if conexion is None else _fabrica(bind=conexion)


def soltar(db: Session) -> None:
    """Devuelve la conexión antes de una respuesta larga (un video, unos eventos en vivo). FastAPI cierra la sesión solo
    cuando la respuesta terminó de salir: sin esto, treinta personas mirando dejan sin base a las demás. Lo ya leído se
    puede seguir usando; lo que no se guardó, se pierde."""
    db.close()


def obtener_db() -> Iterator[Session]:
    """Dependencia de FastAPI: una sesión por petición. Los servicios hacen commit explícito."""
    db = nueva_sesion()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
