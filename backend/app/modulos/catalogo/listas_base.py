"""Listas base del catálogo (segunda ronda): categorías únicas, festivos y parámetros nuevos.

La migración 0003 las siembra. El código lee siempre las tablas.
"""

from typing import Any

# Lista ÚNICA de categorías de premio. `nombre` = el de R7 (rifadores); `grupo` = chip de C1 (compradores).
# «viajes» y «vivienda» quedan por validar (ver POR_VALIDAR): en producción no se pueden elegir. El código
# «vivienda» manda el plazo de entrega largo (`plazo_entrega_vivienda_dias`).
CATEGORIAS_BASE: list[dict[str, Any]] = [
    {"codigo": "motos", "nombre": "Motos", "grupo": "motos", "grupo_nombre": "Motos", "orden": 1},
    {"codigo": "carros", "nombre": "Carros", "grupo": "carros", "grupo_nombre": "Carros", "orden": 2},
    {"codigo": "celulares", "nombre": "Celulares", "grupo": "tecnologia", "grupo_nombre": "Tecnología", "orden": 3},
    {
        "codigo": "computadores-y-tecnologia",
        "nombre": "Computadores y tecnología",
        "grupo": "tecnologia",
        "grupo_nombre": "Tecnología",
        "orden": 4,
    },
    {
        "codigo": "electrodomesticos",
        "nombre": "Electrodomésticos",
        "grupo": "electrodomesticos",
        "grupo_nombre": "Electrodomésticos",
        "orden": 5,
    },
    {"codigo": "hogar-y-muebles", "nombre": "Hogar y muebles", "grupo": "hogar", "grupo_nombre": "Hogar", "orden": 6},
    {
        "codigo": "bicicletas-y-deporte",
        "nombre": "Bicicletas y deporte",
        "grupo": "deportes",
        "grupo_nombre": "Deportes y bicicletas",
        "orden": 7,
    },
    {
        "codigo": "instrumentos-musicales",
        "nombre": "Instrumentos musicales",
        "grupo": "instrumentos",
        "grupo_nombre": "Instrumentos musicales",
        "orden": 8,
    },
    {
        "codigo": "videojuegos",
        "nombre": "Videojuegos",
        "grupo": "videojuegos",
        "grupo_nombre": "Videojuegos",
        "orden": 9,
    },
    {
        "codigo": "herramientas",
        "nombre": "Herramientas",
        "grupo": "herramientas",
        "grupo_nombre": "Herramientas",
        "orden": 10,
    },
    {"codigo": "viajes", "nombre": "Viajes", "grupo": "viajes", "grupo_nombre": "Viajes", "orden": 11},
    {"codigo": "vivienda", "nombre": "Vivienda", "grupo": "vivienda", "grupo_nombre": "Vivienda", "orden": 12},
]
POR_VALIDAR = {
    "viajes": " Por validar con el abogado: un viaje es un servicio.",
    "vivienda": " Por validar con el abogado: un inmueble se entrega con escritura y registro, no con factura.",
}
for _c in CATEGORIAS_BASE:
    _c.setdefault("estado", "por_validar" if _c["codigo"] in POR_VALIDAR else "habilitada")
    _c.setdefault("fuente", "supuesto")
    _c.setdefault(
        "referencia",
        "Unión de R7 (rifadores) y C1 (compradores), 01/12/2026. Las categorías permitidas las fija Clover en A11."
        + POR_VALIDAR.get(_c["codigo"], ""),
    )

# Festivos de Colombia 2026 y 2027, calculados con la Ley 51 de 1983 (Ley Emiliani) y la Pascua.
# Supuesto: verificar contra el calendario oficial antes de producción.
FESTIVOS_BASE: list[tuple[str, str]] = [
    ("2026-01-01", "Año Nuevo"),
    ("2026-01-12", "Reyes Magos"),
    ("2026-03-23", "San José"),
    ("2026-04-02", "Jueves Santo"),
    ("2026-04-03", "Viernes Santo"),
    ("2026-05-01", "Día del Trabajo"),
    ("2026-05-18", "Ascensión del Señor"),
    ("2026-06-08", "Corpus Christi"),
    ("2026-06-15", "Sagrado Corazón"),
    ("2026-06-29", "San Pedro y San Pablo"),
    ("2026-07-20", "Independencia"),
    ("2026-08-07", "Batalla de Boyacá"),
    ("2026-08-17", "Asunción de la Virgen"),
    ("2026-10-12", "Día de la Raza"),
    ("2026-11-02", "Todos los Santos"),
    ("2026-11-16", "Independencia de Cartagena"),
    ("2026-12-08", "Inmaculada Concepción"),
    ("2026-12-25", "Navidad"),
    ("2027-01-01", "Año Nuevo"),
    ("2027-01-11", "Reyes Magos"),
    ("2027-03-22", "San José"),
    ("2027-03-25", "Jueves Santo"),
    ("2027-03-26", "Viernes Santo"),
    ("2027-05-01", "Día del Trabajo"),
    ("2027-05-10", "Ascensión del Señor"),
    ("2027-05-31", "Corpus Christi"),
    ("2027-06-07", "Sagrado Corazón"),
    ("2027-07-05", "San Pedro y San Pablo"),
    ("2027-07-20", "Independencia"),
    ("2027-08-07", "Batalla de Boyacá"),
    ("2027-08-16", "Asunción de la Virgen"),
    ("2027-10-18", "Día de la Raza"),
    ("2027-11-01", "Todos los Santos"),
    ("2027-11-15", "Independencia de Cartagena"),
    ("2027-12-08", "Inmaculada Concepción"),
    ("2027-12-25", "Navidad"),
]

_COMBOS = "Diseño aprobado de combos, 24/12/2026"

PARAMETROS_NUEVOS: list[dict[str, Any]] = [
    {
        "clave": "combo_minimo_premios",
        "valor": 2,
        "unidad": "premios",
        "fuente": "supuesto",
        "referencia": _COMBOS,
        "descripcion": "Premios que tiene un combo, como mínimo.",
    },
    {
        "clave": "combo_maximo_premios",
        "valor": 5,
        "unidad": "premios",
        "fuente": "supuesto",
        "referencia": _COMBOS,
        "descripcion": "Premios que tiene un combo, como máximo. Una sola persona los gana todos.",
    },
    {
        "clave": "combo_tope_sin_poliza",
        "valor": 50_000_000,
        "unidad": "pesos",
        "fuente": "supuesto",
        "referencia": _COMBOS,
        "descripcion": "Hasta cuánto puede sumar un combo «Verificada por Clover». Desde ahí hace falta la póliza de "
        "una aseguradora.",
    },
    {
        "clave": "vigencia_tradicion_dias",
        "valor": 30,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": _COMBOS,
        "descripcion": "Antigüedad máxima del certificado de tradición de una vivienda el día en que se sube.",
    },
    {
        "clave": "vigencia_avaluo_meses",
        "valor": 12,
        "unidad": "meses",
        "fuente": "supuesto",
        "referencia": _COMBOS,
        "descripcion": "Antigüedad máxima del avalúo comercial de una vivienda el día en que se sube.",
    },
    {
        "clave": "impuesto_premio_pb",
        "valor": 2000,
        "unidad": "pb",
        "fuente": "supuesto",
        "referencia": "Porcentaje de ejemplo del diseño (ganancia ocasional). Por confirmar con el contador",
        "descripcion": "Impuesto que paga quien gana, sobre el valor de los premios. Lo asume quien diga la rifa.",
    },
    {
        "clave": "prorroga_vivienda_dias",
        "valor": 15,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": _COMBOS,
        "descripcion": "Días que se le pueden sumar, una vez, a la entrega de una vivienda que ya está en registro.",
    },
    {
        "clave": "umbral_doble_aprobacion",
        "valor": 20_000_000,
        "unidad": "pesos",
        "fuente": "supuesto",
        "referencia": "panel/COMUN.md §8.3",
        "descripcion": "Desembolsos por encima de este valor piden doble aprobación.",
    },
    {
        "clave": "plazo_entrega_dias",
        "valor": 30,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": "Decisión del usuario, 24/12/2026 (antes panel/COMUN.md §11.4)",
        "descripcion": "Plazo para entregar el premio desde que el ganador lo reclama.",
    },
    {
        "clave": "plazo_entrega_vivienda_dias",
        "valor": 90,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": "Decisión del usuario, 24/12/2026: escritura y registro toman más que los 30 días",
        "descripcion": "Plazo para entregar el premio cuando es una vivienda, desde que se verifica a quien ganó.",
    },
    {
        "clave": "plazo_reclamo_premio_meses",
        "valor": 12,
        "unidad": "meses",
        "fuente": "ley",
        "referencia": "Requerimientos técnicos Coljuegos 2025, 3.3.4 (p. 37): un año para reclamar",
        "descripcion": "Plazo para que el ganador reclame el premio: vence el mismo día del año siguiente al sorteo.",
    },
    {
        "clave": "plazo_reclamo_premio_dias",
        "valor": 365,
        "unidad": "días",
        "fuente": "ley",
        "referencia": "Requerimientos técnicos Coljuegos 2025, 3.3.4 (p. 37): un año para reclamar",
        "descripcion": "El mismo plazo de reclamo en días. Manda `plazo_reclamo_premio_meses`.",
    },
    {
        "clave": "verificacion_dias_habiles",
        "valor": 2,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": "Pantalla R4 (ejemplo 03/03 → 05/03 18:00)",
        "descripcion": "Plazo máximo de la revisión manual de identidad.",
    },
    {
        "clave": "verificacion_videollamada_dias_habiles",
        "valor": 3,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": "Pantalla R4 (sub-variante videollamada)",
        "descripcion": "Plazo máximo de la verificación por videollamada.",
    },
    {
        "clave": "verificacion_hora_limite",
        "valor": "18:00",
        "unidad": "hora",
        "fuente": "supuesto",
        "referencia": "Pantalla R4",
        "descripcion": "Hora del día hábil en que vence la respuesta de la verificación.",
    },
]
