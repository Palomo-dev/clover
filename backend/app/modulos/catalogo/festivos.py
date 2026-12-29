"""Festivos de Colombia, calculados para cualquier año (sin tablas ni servicios externos).

Ley 51 de 1983 («ley Emiliani»): hay fiestas que se quedan en su fecha y fiestas que se corren al lunes siguiente
cuando no caen en lunes. Las de Semana Santa y las que dependen de ella salen del domingo de Pascua.

La tabla `festivos` se conserva para un día cívico que ordene un decreto: `catalogo.servicio.festivos` une las dos.
"""

from datetime import date, timedelta
from functools import lru_cache

# (mes, día, nombre)
FIJOS: tuple[tuple[int, int, str], ...] = (
    (1, 1, "Año Nuevo"),
    (5, 1, "Día del Trabajo"),
    (7, 20, "Independencia"),
    (8, 7, "Batalla de Boyacá"),
    (12, 8, "Inmaculada Concepción"),
    (12, 25, "Navidad"),
)
AL_LUNES: tuple[tuple[int, int, str], ...] = (
    (1, 6, "Reyes Magos"),
    (3, 19, "San José"),
    (6, 29, "San Pedro y San Pablo"),
    (8, 15, "Asunción de la Virgen"),
    (10, 12, "Día de la Raza"),
    (11, 1, "Todos los Santos"),
    (11, 11, "Independencia de Cartagena"),
)
# Días contados desde el domingo de Pascua. Los tres últimos ya incluyen el traslado al lunes.
DESDE_PASCUA: tuple[tuple[int, str], ...] = (
    (-3, "Jueves Santo"),
    (-2, "Viernes Santo"),
    (43, "Ascensión del Señor"),
    (64, "Corpus Christi"),
    (71, "Sagrado Corazón"),
)


def pascua(anio: int) -> date:
    """Domingo de Pascua en el calendario gregoriano (algoritmo de Meeus, Jones y Butcher)."""
    a = anio % 19
    b, c = divmod(anio, 100)
    d, e = divmod(b, 4)
    g = (8 * b + 13) // 25
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    m = (32 + 2 * e + 2 * i - h - k) % 7
    n = (a + 11 * h + 22 * m) // 451
    mes, dia = divmod(h + m - 7 * n + 114, 31)
    return date(anio, mes, dia + 1)


def lunes_siguiente(dia: date) -> date:
    """El mismo día si es lunes; si no, el lunes que sigue."""
    return dia + timedelta(days=(7 - dia.weekday()) % 7)


@lru_cache(maxsize=64)
def festivos_de(anio: int) -> dict[date, str]:
    """Los festivos del año, en orden. Dos fiestas pueden caer el mismo lunes (01/07/2030): se nombran juntas."""
    pares = [(date(anio, m, d), nombre) for m, d, nombre in FIJOS]
    pares += [(lunes_siguiente(date(anio, m, d)), nombre) for m, d, nombre in AL_LUNES]
    domingo = pascua(anio)
    pares += [(domingo + timedelta(days=n), nombre) for n, nombre in DESDE_PASCUA]
    salida: dict[date, str] = {}
    for dia, nombre in sorted(pares):
        salida[dia] = f"{salida[dia]} · {nombre}" if dia in salida else nombre
    return salida


def entre(desde: date, hasta: date) -> set[date]:
    return {d for anio in range(desde.year, hasta.year + 1) for d in festivos_de(anio) if desde <= d <= hasta}
