"""Eventos entre módulos (en el mismo proceso y en la MISMA transacción de quien publica).

    publicar(db, "sorteo.confirmado", {...})   # quien publica no sabe quién escucha
    suscribir("sorteo.confirmado", fn)         # fn(db, datos) -> None; se registra en Modulo.al_iniciar

Reglas:
- Cada suscriptor corre dentro de un SAVEPOINT. Si falla, se deshace solo lo suyo, queda en los registros y
  la operación de quien publicó sigue: un módulo con un error no rompe al núcleo ni a otro módulo.
- Los suscriptores NO hacen commit (lo hace quien publicó).
- Los datos de un evento son JSON simple (códigos y ids en texto), nunca objetos de SQLAlchemy ni datos sensibles.
- Catálogo de eventos: docs/backend-modulos.md §6. Un módulo puede publicar eventos propios con prefijo de su
  nombre de dominio («mensaje.recibido», «entrega.cerrada»…) y los documenta allí vía su INTEGRAR.md.
"""

from collections import defaultdict
from collections.abc import Callable
from typing import Any

import structlog
from sqlalchemy.orm import Session

log = structlog.get_logger("clover.eventos")

Suscriptor = Callable[[Session, dict[str, Any]], None]
_suscriptores: dict[str, list[Suscriptor]] = defaultdict(list)


def suscribir(nombre: str, funcion: Suscriptor) -> None:
    if funcion not in _suscriptores[nombre]:
        _suscriptores[nombre].append(funcion)


def suscriptores(nombre: str) -> list[Suscriptor]:
    return list(_suscriptores.get(nombre, []))


def publicar(db: Session, nombre: str, datos: dict[str, Any]) -> int:
    """Llama a cada suscriptor en su propio savepoint. Devuelve cuántos terminaron bien."""
    bien = 0
    for funcion in suscriptores(nombre):
        punto = db.begin_nested()
        try:
            funcion(db, datos)
            punto.commit()
            bien += 1
        except Exception:
            punto.rollback()
            log.exception("suscriptor_fallido", evento=nombre, suscriptor=getattr(funcion, "__qualname__", "?"))
    return bien


def limpiar() -> None:
    """Solo para pruebas."""
    _suscriptores.clear()
