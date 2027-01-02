"""Los dos aprendizajes de la noche (`red_gustos.py` y `correcciones.py`): cuándo tocan y qué pasa si fallan.

- Leer y guardar van en transacciones aparte, y la cuenta se hace sin ninguna abierta: puede durar minutos, y la base
  de internet corta la transacción que se queda quieta 60 segundos.
- Cada intento queda anotado antes de empezar: si el proceso se muere a la mitad, también cuenta.
- Como mucho `INTENTOS` cada noche, con `ESPERA` entre uno y otro. Después se deja para mañana, con la falla anotada.
"""

from collections.abc import Callable
from datetime import timedelta

import structlog
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.db import nueva_sesion
from app.modulos.social_contenido.modelos import AprendizajeNoche

log = structlog.get_logger("clover.descubrir")

DESDE, HASTA = 2, 5  # hora de Bogotá
INTENTOS = 3
ESPERA = timedelta(minutes=30)


def intentar(db: Session, trabajo: str, toca: Callable[[], bool], hacer: Callable[[], bool]) -> int:
    """`hacer`: lee, cierra su transacción, calcula y guarda en otra. Devuelve si guardó algo. Si falla, lanza."""
    ahora = reloj.ahora()
    local = ahora.astimezone(reloj.ZONA_NEGOCIO)
    if not DESDE <= local.hour < HASTA:
        return 0
    llave = {"trabajo": trabajo, "noche": local.date()}
    fila = db.get(AprendizajeNoche, llave, populate_existing=True)
    if fila is not None and (
        fila.listo or fila.intentos >= INTENTOS or (fila.intento_en and ahora - fila.intento_en < ESPERA)
    ):
        return 0
    if not toca():
        return 0
    una_mas = {"intentos": AprendizajeNoche.intentos + 1, "intento_en": ahora}
    db.execute(
        insert(AprendizajeNoche)
        .values(**llave, intentos=1, intento_en=ahora)
        .on_conflict_do_update(index_elements=["trabajo", "noche"], set_=una_mas)
    )
    db.commit()
    try:
        guardo = hacer()
    except Exception as e:
        _anotar(llave, falla=type(e).__name__)
        raise
    _anotar(llave, listo=True, falla=None)
    return int(guardo)


def turno(db: Session, trabajo: str) -> None:
    """Para guardar de a uno: quien llega después espera y ve lo que guardó el otro. Se suelta con el commit."""
    db.execute(select(func.pg_advisory_xact_lock(func.hashtext(f"soc_noche_{trabajo}"))))


def _anotar(llave: dict[str, object], **valores: object) -> None:
    """Por otra conexión: la del trabajo pudo quedar cortada."""
    try:
        with nueva_sesion() as db:
            db.execute(update(AprendizajeNoche).filter_by(**llave).values(**valores))
            db.commit()
    except Exception:  # lo que importa es la falla de verdad, y el intento ya quedó contado
        log.exception("aprendizaje_sin_anotar", trabajo=llave["trabajo"])
