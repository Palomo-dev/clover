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
_fabrica: sessionmaker[Session] | None = None


def configurar_motor(url: str | None = None) -> Engine:
    """Crea (o recrea) el motor. Las pruebas lo llaman con la base de pruebas."""
    global _motor, _fabrica
    if _motor is not None:
        _motor.dispose()
    _motor = create_engine(
        url or obtener_settings().database_url,
        pool_pre_ping=True,
        pool_size=10,
        max_overflow=20,
        connect_args={"options": "-c timezone=America/Bogota"},
    )
    _fabrica = sessionmaker(bind=_motor, expire_on_commit=False, autoflush=False)
    return _motor


def motor() -> Engine:
    if _motor is None:
        configurar_motor()
    assert _motor is not None
    return _motor


def nueva_sesion(conexion: Connection | None = None) -> Session:
    """Con `conexion`, la sesión no la suelta entre un commit y otro (los trabajos guardan ahí su candado)."""
    if _fabrica is None:
        configurar_motor()
    assert _fabrica is not None
    return _fabrica() if conexion is None else _fabrica(bind=conexion)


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
