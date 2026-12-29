"""Límite de consultas por dirección IP o por cuenta en el último minuto, en PostgreSQL: el cupo es uno solo aunque
haya varias copias de la API.

- Una fila por clave, con la hora de cada consulta que pasó. Una sola sentencia cuenta y anota; el candado de la fila
  hace esperar a las que llegan a la vez, así que ninguna se cuela. La que no pasa no escribe nada.
- La clave se guarda como huella con secreto: ni la dirección ni la cuenta quedan en la base.
- La tabla es UNLOGGED: no gasta en el registro de la base, y si el servidor se cae los conteos empiezan de cero.
- Va por conexiones propias (`motor_aparte`) y se guarda de una vez: una consulta que después falla también cuenta.
"""

from datetime import datetime

import structlog
from fastapi import Request
from sqlalchemy import String, delete, func, text
from sqlalchemy.dialects.postgresql import ARRAY, TIMESTAMP
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core.config import obtener_settings
from app.core.db import Base, motor_aparte
from app.core.errores import ErrorClover
from app.core.seguridad import huella_con_secreto

log = structlog.get_logger("clover.limites")


class ConsultasRecientes(Base):
    __tablename__ = "consultas_recientes"
    __table_args__ = {"prefixes": ["UNLOGGED"]}  # noqa: RUF012

    clave: Mapped[str] = mapped_column(String(64), primary_key=True)
    momentos: Mapped[list[datetime]] = mapped_column(ARRAY(TIMESTAMP(timezone=True)), nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)


# La hora es la de la base, la misma para todos los procesos. Sin fila de vuelta: ya iba en el máximo.
_ANOTAR = text(
    """
    INSERT INTO consultas_recientes AS c (clave, momentos, vence_en)
    VALUES (:clave, ARRAY[clock_timestamp()], clock_timestamp() + interval '60 seconds')
    ON CONFLICT (clave) DO UPDATE SET
        momentos = ARRAY(SELECT m FROM unnest(c.momentos) m WHERE m > clock_timestamp() - interval '60 seconds')
                   || clock_timestamp(),
        vence_en = clock_timestamp() + interval '60 seconds'
    WHERE (SELECT count(*) FROM unnest(c.momentos) m WHERE m > clock_timestamp() - interval '60 seconds') < :maximo
    RETURNING 1
    """
)


def reiniciar() -> None:
    """Solo para pruebas."""
    with motor_aparte().connect() as conexion:
        conexion.execute(delete(ConsultasRecientes))


def direccion(request: Request) -> str:
    """La de quien llama. Detrás de un proxy la pone uvicorn, que solo le cree a los de `CLOVER_PROXIES_CONFIABLES`."""
    return request.client.host if request.client else "desconocida"


def contar(clave: str, maximo: int) -> None:
    """Suma una petición a `clave` y lanza 429 si ya iba en `maximo` en el último minuto."""
    s = obtener_settings()
    if s.limite_consultas_minuto <= 0:
        return
    try:
        with motor_aparte().connect() as conexion:
            datos = {"clave": huella_con_secreto(f"limite:{clave}", s.secreto_app), "maximo": maximo}
            paso = maximo > 0 and conexion.scalar(_ANOTAR, datos) is not None
    except SQLAlchemyError as e:
        # Sin la base la petición tampoco iba a servir; dejarla pasar sin contar abriría la puerta a probar códigos.
        log.exception("limite_sin_contar")
        raise ErrorClover(
            "SERVICIO_OCUPADO", "No pudimos atenderte en este momento. Inténtalo de nuevo en unos segundos.", 503
        ) from e
    if not paso:
        raise ErrorClover(
            "DEMASIADAS_CONSULTAS",
            "Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.",
            estado_http=429,
        )


def limitar(grupo: str, tope: int | None = None):  # type: ignore[no-untyped-def]
    """Dependencia de FastAPI: `Depends(limitar("verificador"))`. `tope`: más estricto que el general."""

    def _dependencia(request: Request) -> None:
        maximo = obtener_settings().limite_consultas_minuto
        contar(f"{grupo}:{direccion(request)}", min(maximo, tope or maximo))

    return _dependencia


def limpiar(db: Session) -> int:
    """Trabajo: borra las claves que llevan más de un minuto sin consultas."""
    borradas = db.execute(delete(ConsultasRecientes).where(ConsultasRecientes.vence_en < func.clock_timestamp()))
    db.commit()
    return borradas.rowcount
