"""Reloj del sistema.

Todo el código del negocio pide la hora aquí, nunca a `datetime.now()`.
- Las fechas se guardan con zona horaria (UTC en la base) y el negocio razona en America/Bogota.
- En local y ensayo un administrador puede adelantar el reloj («reloj acelerado» del documento base)
  para recorrer en minutos el cierre de ventas y el sorteo. En producción el desplazamiento es siempre 0.
"""

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

ZONA_NEGOCIO = ZoneInfo("America/Bogota")

_desplazamiento = timedelta(0)


def ahora() -> datetime:
    """Instante actual con zona de Bogotá (-05:00), más el desplazamiento de ensayo si lo hay."""
    return (datetime.now(UTC) + _desplazamiento).astimezone(ZONA_NEGOCIO)


def ahora_bogota() -> datetime:
    return ahora().astimezone(ZONA_NEGOCIO)


def hoy_bogota() -> date:
    return ahora_bogota().date()


def en_zona(instante: datetime | None) -> datetime | None:
    """Un instante (de la base, en UTC) expresado en la zona del negocio."""
    return instante.astimezone(ZONA_NEGOCIO) if instante is not None else None


def en_bogota(fecha: date, hora: time) -> datetime:
    """Combina una fecha y una hora del negocio en un instante con zona."""
    return datetime.combine(fecha, hora, tzinfo=ZONA_NEGOCIO)


def desplazamiento() -> timedelta:
    return _desplazamiento


def fijar_desplazamiento(delta: timedelta) -> None:
    """Solo lo usan la carga inicial (desde la tabla reloj_ensayo) y el endpoint de ensayo."""
    global _desplazamiento
    _desplazamiento = delta
