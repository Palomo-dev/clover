"""Límite de consultas por dirección IP o por cuenta en el último minuto, en PostgreSQL: el cupo es uno solo aunque
haya varias copias de la API.

- Una fila por clave, con la hora de cada consulta que pasó. Una sola sentencia cuenta y anota; el candado de la fila
  hace esperar a las que llegan a la vez, así que ninguna se cuela. La que no pasa no escribe nada.
- La clave se guarda como huella con secreto: ni la dirección ni la cuenta quedan en la base.
- La tabla es UNLOGGED: no gasta en el registro de la base, y si el servidor se cae los conteos empiezan de cero.
- `contar` sirve para el ritmo (por minuto o por día). `intentar` es para adivinar claves y códigos: cada tantos fallos
  hay una espera, cada vez más larga. Se lleva por cuenta Y por dirección: así nadie bloquea la cuenta de otro.
- Va por conexiones propias (`motor_aparte`) y se guarda de una vez: una consulta que después falla también cuenta.
"""

import ipaddress
from collections.abc import Sequence
from datetime import datetime, timedelta
from typing import Any

import structlog
from fastapi import Request
from sqlalchemy import String, delete, func, text
from sqlalchemy.dialects.postgresql import ARRAY, TIMESTAMP
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core import reloj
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
    VALUES (:clave, ARRAY[clock_timestamp()], clock_timestamp() + :segundos * interval '1 second')
    ON CONFLICT (clave) DO UPDATE SET
        momentos = ARRAY(SELECT m FROM unnest(c.momentos) m
                         WHERE m > clock_timestamp() - :segundos * interval '1 second')
                   || clock_timestamp(),
        vence_en = clock_timestamp() + :segundos * interval '1 second'
    WHERE (SELECT count(*) FROM unnest(c.momentos) m
           WHERE m > clock_timestamp() - :segundos * interval '1 second') < :maximo
    RETURNING 1
    """
)

DIA = 86_400

# Anota el intento ANTES de mirar si acertó: muchos a la vez no se cuelan. Sin fila de vuelta: está en espera. La hora
# es la del servidor de la API (`reloj`), la misma con la que vencen los códigos.
_INTENTAR = text(
    """
    INSERT INTO consultas_recientes AS c (clave, momentos, vence_en)
    VALUES (:clave, ARRAY[CAST(:ahora AS timestamptz)], CAST(:ahora AS timestamptz) + interval '1 day')
    ON CONFLICT (clave) DO UPDATE SET
        momentos = ARRAY(SELECT m FROM unnest(c.momentos) m
                         WHERE m > CAST(:ahora AS timestamptz) - interval '1 day' ORDER BY m)
                   || CAST(:ahora AS timestamptz),
        vence_en = CAST(:ahora AS timestamptz) + interval '1 day'
    WHERE (SELECT count(*) % :cada <> 0 OR count(*) = 0
                  OR max(m) + (CAST(:minutos AS integer[]))[LEAST(count(*) / :cada, :esperas)::integer]
                              * interval '1 minute' <= CAST(:ahora AS timestamptz)
           FROM unnest(c.momentos) m WHERE m > CAST(:ahora AS timestamptz) - interval '1 day')
    RETURNING cardinality(momentos)
    """
)


def reiniciar() -> None:
    """Solo para pruebas."""
    with motor_aparte().connect() as conexion:
        conexion.execute(delete(ConsultasRecientes))


def red(direccion: str) -> str:
    """En IPv6 una casa recibe una red /64 completa: se cuenta la red, no cada dirección."""
    try:
        ip = ipaddress.ip_address(direccion)
    except ValueError:
        return direccion
    return str(ipaddress.ip_network(f"{ip}/64", strict=False)) if ip.version == 6 else direccion


def direccion(request: Request) -> str:
    """La de quien llama. Detrás de un proxy la pone uvicorn, que solo le cree a los de `CLOVER_PROXIES_CONFIABLES`."""
    return red(request.client.host) if request.client else "desconocida"


def _consultar(sentencia: Any, clave: str, **datos: Any) -> Any:
    try:
        with motor_aparte().connect() as conexion:
            datos["clave"] = huella_con_secreto(f"limite:{clave}", obtener_settings().secreto_app)
            return conexion.scalar(sentencia, datos)
    except SQLAlchemyError as e:
        # Sin la base la petición tampoco iba a servir; dejarla pasar sin contar abriría la puerta a probar códigos.
        log.exception("limite_sin_contar")
        raise ErrorClover(
            "SERVICIO_OCUPADO", "No pudimos atenderte en este momento. Inténtalo de nuevo en unos segundos.", 503
        ) from e


def _espera(momentos: Sequence[datetime], cada: int, minutos: Sequence[int]) -> datetime | None:
    ahora = reloj.ahora()
    vigentes = [m for m in momentos if m > ahora - timedelta(days=1)]
    if not vigentes or len(vigentes) % cada:
        return None
    hasta = max(vigentes) + timedelta(minutes=minutos[min(len(vigentes) // cada, len(minutos)) - 1])
    return hasta if hasta > ahora else None


def en_espera(clave: str, cada: int, minutos: Sequence[int]) -> datetime | None:
    """Hasta cuándo debe esperar `clave` por sus intentos fallidos del último día. None: puede intentar."""
    consulta = text("SELECT momentos FROM consultas_recientes WHERE clave = :clave")
    return _espera(_consultar(consulta, clave) or [], cada, minutos)


def intentar(clave: str, cada: int, minutos: Sequence[int]) -> tuple[int, datetime | None]:
    """Anota un intento: (cuántos quedan antes de la espera, hasta cuándo toca esperar). Con (-1, hora) no se anotó: ya
    estaba en espera y no se debe ni mirar si acertó. Al acertar, `perdonar`."""
    datos = {"cada": cada, "minutos": list(minutos), "esperas": len(minutos), "ahora": reloj.ahora()}
    van = _consultar(_INTENTAR, clave, **datos)
    if van is None:
        return -1, en_espera(clave, cada, minutos) or reloj.ahora()
    if van % cada:
        return cada - van % cada, None
    return 0, reloj.ahora() + timedelta(minutes=minutos[min(van // cada, len(minutos)) - 1])


def perdonar(clave: str) -> None:
    _consultar(text("DELETE FROM consultas_recientes WHERE clave = :clave RETURNING 1"), clave)


def contar(clave: str, maximo: int, segundos: int = 60, error: ErrorClover | None = None) -> None:
    """Suma una petición a `clave` y lanza 429 si ya iba en `maximo` en el último minuto (o en `segundos`)."""
    if obtener_settings().limite_consultas_minuto <= 0:
        return
    if maximo <= 0 or _consultar(_ANOTAR, clave, maximo=maximo, segundos=segundos) is None:
        raise error or muchas_seguidas()


def muchas_seguidas() -> ErrorClover:
    return ErrorClover(
        "DEMASIADAS_CONSULTAS",
        "Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.",
        estado_http=429,
    )


def limitar(grupo: str, tope: int | None = None):  # type: ignore[no-untyped-def]
    """Dependencia de FastAPI: `Depends(limitar("verificador"))`. `tope`: el de este grupo, en vez del general."""

    def _dependencia(request: Request) -> None:
        contar(f"{grupo}:{direccion(request)}", tope or obtener_settings().limite_consultas_minuto)

    return _dependencia


def limpiar(db: Session) -> int:
    """Trabajo: borra las claves que ya no cuentan."""
    borradas = db.execute(delete(ConsultasRecientes).where(ConsultasRecientes.vence_en < func.clock_timestamp()))
    db.commit()
    return borradas.rowcount
