"""Dinero en unidades ENTERAS de la moneda de cada rifa (pesos colombianos en Colombia). Nunca flotantes ni centavos.

Los porcentajes se guardan en puntos básicos (pb): 14 % = 1400 pb, 2,9 % = 290 pb.
Redondeo: al peso más cercano, mitades hacia arriba (supuesto anotado en docs/arquitectura.md).
"""

PB_POR_CIENTO = 100
PB_TOTAL = 10_000


def porcentaje(monto: int, pb: int) -> int:
    """`pb` puntos básicos de `monto`, redondeado al peso (mitades hacia arriba)."""
    if not isinstance(monto, int) or not isinstance(pb, int):
        raise TypeError("El dinero y los porcentajes son enteros (pesos y puntos básicos).")
    return (monto * pb + PB_TOTAL // 2) // PB_TOTAL


def formato_pesos(monto: int, moneda: str = "COP") -> str:
    """«$ 80.000», como lo muestran las pantallas. En la moneda de otro país dice cuál es: «MXN 1.500»."""
    signo = "− " if monto < 0 else ""
    return f"{signo}{'$' if moneda == 'COP' else moneda} {abs(monto):,}".replace(",", ".")


def formato_pb(pb: int) -> str:
    """1400 → «14 %», 290 → «2,9 %»."""
    entero, resto = divmod(pb, PB_POR_CIENTO)
    if resto == 0:
        return f"{entero} %"
    return f"{entero},{str(resto).rjust(2, '0').rstrip('0')} %"
