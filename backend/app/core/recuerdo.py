"""Lo que una petición ya leyó y no tiene que volver a pedir: parámetros, tamaños, categorías y loterías.

Vive en la sesión de base de datos, no en el proceso: la petición siguiente la lee de nuevo, así que un cambio en el
panel se ve de una y ninguna copia del servidor se queda con lo viejo. Se olvida al guardar o cambiar algo y al cerrar.
"""

from collections.abc import Callable
from typing import Any

from sqlalchemy import event
from sqlalchemy.orm import ORMExecuteState, Session, SessionTransaction

_LUGAR = "recuerdo"


def una_vez[T](db: Session, clave: str, leer: Callable[[], T]) -> T:
    guardado: dict[str, Any] = db.info.setdefault(_LUGAR, {})
    if clave not in guardado:
        guardado[clave] = leer()
    return guardado[clave]


def olvidar(db: Session) -> None:
    db.info.pop(_LUGAR, None)


@event.listens_for(Session, "after_flush")
def _al_escribir(db: Session, *_: Any) -> None:
    olvidar(db)


@event.listens_for(Session, "after_transaction_end")
def _al_terminar(db: Session, _: SessionTransaction) -> None:
    olvidar(db)


@event.listens_for(Session, "do_orm_execute")
def _al_cambiar(estado: ORMExecuteState) -> None:
    if not estado.is_select:
        olvidar(estado.session)
