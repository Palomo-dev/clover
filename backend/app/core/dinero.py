"""Dinero en unidades ENTERAS de la moneda de cada rifa (pesos colombianos en Colombia). Nunca flotantes ni centavos.

Los porcentajes se guardan en puntos básicos (pb): 14 % = 1400 pb, 2,9 % = 290 pb.
Redondeo: al peso más cercano, mitades hacia arriba (supuesto anotado en docs/arquitectura.md).

Cada rifa va en la moneda de su país. `formato_pesos` escribe en la que se le diga; sin decirla, en la de la rifa que se
está atendiendo (`en_moneda` o `@en_su_moneda`), y fuera de una rifa, en pesos colombianos.
"""

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from functools import wraps

MONEDA = "COP"
_actual: ContextVar[str] = ContextVar("moneda", default=MONEDA)

PB_POR_CIENTO = 100
PB_TOTAL = 10_000


def porcentaje(monto: int, pb: int) -> int:
    """`pb` puntos básicos de `monto`, redondeado al peso (mitades hacia arriba)."""
    if not isinstance(monto, int) or not isinstance(pb, int):
        raise TypeError("El dinero y los porcentajes son enteros (pesos y puntos básicos).")
    return (monto * pb + PB_TOTAL // 2) // PB_TOTAL


@contextmanager
def en_moneda(moneda: str) -> Iterator[None]:
    """Los montos que se escriban adentro van en esta moneda."""
    antes = _actual.set(moneda)
    try:
        yield
    finally:
        _actual.reset(antes)


def en_su_moneda[**P, R](funcion: Callable[P, R]) -> Callable[P, R]:
    """Para una función que recibe una rifa: lo que escriba va en la moneda de esa rifa."""

    @wraps(funcion)
    def envuelta(*args: P.args, **kwargs: P.kwargs) -> R:
        for a in (*args, *kwargs.values()):
            moneda = getattr(a, "moneda", None)
            if isinstance(moneda, str):
                with en_moneda(moneda):
                    return funcion(*args, **kwargs)
        return funcion(*args, **kwargs)

    return envuelta


def formato_pesos(monto: int, moneda: str | None = None) -> str:
    """«$ 80.000», como lo muestran las pantallas. En la moneda de otro país dice cuál es: «MXN 1.500»."""
    moneda = moneda or _actual.get()
    signo = "− " if monto < 0 else ""
    return f"{signo}{'$' if moneda == MONEDA else moneda} {abs(monto):,}".replace(",", ".")


def formato_pb(pb: int) -> str:
    """1400 → «14 %», 290 → «2,9 %»."""
    entero, resto = divmod(pb, PB_POR_CIENTO)
    if resto == 0:
        return f"{entero} %"
    return f"{entero},{str(resto).rjust(2, '0').rstrip('0')} %"
