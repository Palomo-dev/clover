"""Listas base del catálogo (segunda ronda): categorías únicas, festivos y parámetros nuevos.

La migración 0003 las siembra. El código lee siempre las tablas.
"""

from typing import Any

# Lista ÚNICA de categorías de premio. `nombre` = el de R7 (rifadores); `grupo` = chip de C1 (compradores).
# «viajes» queda por validar: un viaje es un servicio, no un bien nuevo con factura a nombre del rifador.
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
]
for _c in CATEGORIAS_BASE:
    _c.setdefault("estado", "por_validar" if _c["codigo"] == "viajes" else "habilitada")
    _c.setdefault("fuente", "supuesto")
    _c.setdefault(
        "referencia",
        "Unión de R7 (rifadores) y C1 (compradores), 01/12/2026. Las categorías permitidas las fija Clover en A11."
        + (" Por validar con el abogado: un viaje es un servicio." if _c["codigo"] == "viajes" else ""),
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

PARAMETROS_NUEVOS: list[dict[str, Any]] = [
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
        "referencia": "panel/COMUN.md §11.4 (entregas 30 días desde el sorteo)",
        "descripcion": "Plazo para entregar el premio desde el sorteo.",
    },
    {
        "clave": "plazo_reclamo_premio_dias",
        "valor": 30,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": "Notas de compradores (propuesta)",
        "descripcion": "Plazo para que el ganador reclame el premio desde el sorteo.",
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
