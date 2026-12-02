"""Registro ÚNICO de parámetros del negocio, con su fuente.

- fuente «ley»: sale del Decreto 1486 de 2024 según lo recogido en el documento base del proyecto.
  Ningún abogado lo ha validado todavía: por eso son parámetros y no constantes.
- fuente «supuesto»: decisión de diseño o de producto que falta confirmar (comisión, póliza, pasarela...).

La migración inicial siembra estos valores en la tabla `parametros`. El código del negocio los lee
con `catalogo.servicio.parametros(db)`, nunca de aquí directamente, para que un cambio aprobado en la
tabla (pantalla A11) se respete. La API los publica en GET /parametros para que las pantallas no los
repitan.

Porcentajes en puntos básicos (pb): 1400 pb = 14 %.
"""

from typing import Any

LEY = "ley"
SUPUESTO = "supuesto"

DECRETO = "Decreto 1486 de 2024 (según el documento base; pendiente de validación jurídica)"

PARAMETROS_BASE: list[dict[str, Any]] = [
    # ---- Reglas legales -------------------------------------------------------------------------
    {
        "clave": "derechos_explotacion_pb",
        "valor": 1400,
        "unidad": "pb",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "Derechos de explotación: 14 % del total emitido (boletos × precio), por adelantado.",
    },
    {
        "clave": "premio_minimo_pb",
        "valor": 4000,
        "unidad": "pb",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "El premio debe valer al menos el 40 % del total emitido.",
    },
    {
        "clave": "max_rifas_mes",
        "valor": 2,
        "unidad": "rifas",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "Máximo de rifas por rifador al mes, contadas por mes de envío a revisión (America/Bogota).",
    },
    {
        "clave": "dias_minimos_sorteo",
        "valor": 30,
        "unidad": "días",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "La fecha del sorteo debe estar a MÁS de 30 días de hoy (el día 31 es el primero válido).",
    },
    {
        "clave": "poliza_meses_despues_sorteo",
        "valor": 4,
        "unidad": "meses",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "La póliza cubre el valor del premio y está vigente hasta 4 meses después del sorteo.",
    },
    {
        "clave": "premio_nuevo_con_factura",
        "valor": True,
        "unidad": "regla",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "Premio nuevo con factura a nombre del rifador; nunca dinero ni bienes usados.",
    },
    {
        "clave": "boleto_nominativo",
        "valor": True,
        "unidad": "regla",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "Boleto digital nominativo, con código QR y verificador público.",
    },
    # ---- Supuestos de producto ------------------------------------------------------------------
    {
        "clave": "comision_plataforma_pb",
        "valor": 800,
        "unidad": "pb",
        "fuente": SUPUESTO,
        "referencia": "Pantallas de rifadores y panel (rifa/COMUN.md, panel/COMUN.md)",
        "descripcion": "Comisión de Clover: 8 % del total emitido, cobrada por adelantado.",
    },
    {
        "clave": "comision_se_ajusta_a_lo_vendido",
        "valor": True,
        "unidad": "regla",
        "fuente": SUPUESTO,
        "referencia": "rifa/COMUN.md («se adelanta sobre el total emitido y se ajusta a lo vendido»)",
        "descripcion": "Al cerrar, la comisión se recalcula sobre lo vendido y se devuelve la diferencia.",
    },
    {
        "clave": "derechos_se_ajustan_a_lo_vendido",
        "valor": True,
        "unidad": "regla",
        "fuente": SUPUESTO,
        "referencia": "Encargo del backend; el documento base lo atribuye al decreto, falta validarlo",
        "descripcion": "Al cerrar, los derechos se recalculan sobre lo vendido y se devuelve la diferencia.",
    },
    {
        "clave": "poliza_prima_pb",
        "valor": 200,
        "unidad": "pb",
        "fuente": SUPUESTO,
        "referencia": "rifa/COMUN.md",
        "descripcion": "Prima de la póliza con la aseguradora aliada: 2 % del valor del premio. No se devuelve.",
    },
    {
        "clave": "pasarela_pb",
        "valor": 290,
        "unidad": "pb",
        "fuente": SUPUESTO,
        "referencia": "panel/COMUN.md",
        "descripcion": "Costo de la pasarela: 2,9 % de lo vendido, descontado en la liquidación.",
    },
    {
        "clave": "simulador_escenario_parcial_pb",
        "valor": 6000,
        "unidad": "pb",
        "fuente": SUPUESTO,
        "referencia": "Pantalla R8",
        "descripcion": "Escenario parcial del simulador: vender el 60 % de los boletos.",
    },
    {
        "clave": "regla_ganador_no_vendido",
        "valor": "sortear_de_nuevo",
        "unidad": "regla",
        "fuente": SUPUESTO,
        "referencia": "Pantallas R9 y C2; el documento base: «se vuelve a rifar hasta que quede en poder del público»",
        "descripcion": "Si el número ganador no se vendió, se sortea de nuevo entre los vendidos con el "
        "siguiente sorteo de la misma lotería.",
    },
    {
        "clave": "reserva_minutos",
        "valor": 10,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "Pantallas C4 a C6",
        "descripcion": "Tiempo que se apartan los números mientras se paga.",
    },
    {
        "clave": "max_numeros_por_compra",
        "valor": 10,
        "unidad": "números",
        "fuente": SUPUESTO,
        "referencia": "Pantalla C4",
        "descripcion": "Máximo de números en una reserva.",
    },
    {
        "clave": "cierre_ventas_horas_antes",
        "valor": 3,
        "unidad": "horas",
        "fuente": SUPUESTO,
        "referencia": "panel/COMUN.md §11.4 y rifa/COMUN.md. El documento base lee en el decreto que las "
        "boletas no vendidas no se venden el día del sorteo: pendiente del abogado",
        "descripcion": "Las ventas cierran 3 horas antes del sorteo.",
    },
    {
        "clave": "ancho_minimo_numero",
        "valor": 4,
        "unidad": "cifras",
        "fuente": SUPUESTO,
        "referencia": "Base visual y pantallas: «Número de boleto con cuatro cifras (0427) en todas las rifas»",
        "descripcion": "Los boletos se muestran con ceros a la izquierda según las cifras del tamaño de la rifa, "
        "y nunca con menos de 4 (0027 en una rifa de 100; 05427 en una de 100.000).",
    },
    {
        "clave": "edad_minima",
        "valor": 18,
        "unidad": "años",
        "fuente": LEY,
        "referencia": "Requerimientos técnicos Coljuegos 2025, 3.3.2.1 (p. 33): no se registra a menores de 18 años",
        "descripcion": "Edad mínima para comprar y para rifar (declaración de mayoría de edad).",
    },
    {
        "clave": "devolver_si_no_se_autoriza",
        "valor": True,
        "unidad": "regla",
        "fuente": SUPUESTO,
        "referencia": "Pantalla R12",
        "descripcion": "Si la rifa no se autoriza, se devuelven derechos y comisión (la póliza no).",
    },
    {
        "clave": "categorias_premio",
        "valor": [
            "Motos",
            "Carros",
            "Celulares",
            "Computadores y tecnología",
            "Electrodomésticos",
            "Hogar y muebles",
            "Bicicletas y deporte",
            "Instrumentos musicales",
        ],
        "unidad": "lista",
        "fuente": SUPUESTO,
        "referencia": "Pantalla R7 (las fija Clover en A11)",
        "descripcion": "Categorías de premio permitidas.",
    },
    {
        "clave": "medios_pago",
        "valor": ["pse", "tarjeta", "nequi", "daviplata"],
        "unidad": "lista",
        "fuente": SUPUESTO,
        "referencia": "Pantallas C6 y R12",
        "descripcion": "Medios de pago que ofrece la pasarela.",
    },
]

from app.modulos.catalogo.listas_base import PARAMETROS_NUEVOS  # noqa: E402

PARAMETROS_BASE.extend(PARAMETROS_NUEVOS)

# Registro del jugador y compra por internet (Coljuegos, Requerimientos técnicos de rifas, abril de 2025, §3.3.2.1).
_COLJUEGOS = "Requerimientos técnicos Coljuegos 2025, 3.3.2.1"
PARAMETROS_BASE.extend(
    [
        {
            "clave": "registro_jugador_antes_de_comprar",
            "valor": True,
            "unidad": "sí/no",
            "fuente": LEY,
            "referencia": f"{_COLJUEGOS} (p. 31): formulario de registro para acceder a la zona transaccional",
            "descripcion": "El registro del jugador (identidad, contacto y municipio) se exige antes de comprar.",
        },
        {
            "clave": "jugador_actualizacion_meses",
            "valor": 12,
            "unidad": "meses",
            "fuente": LEY,
            "referencia": f"{_COLJUEGOS} (p. 31): actualización de la información del jugador mínimo cada 12 meses",
            "descripcion": "Cada cuánto debe la persona revisar y confirmar sus datos para seguir comprando.",
        },
        {
            "clave": "sesion_unica",
            "valor": True,
            "unidad": "sí/no",
            "fuente": LEY,
            "referencia": f"{_COLJUEGOS} (p. 31): una sesión transaccional por usuario y en un solo dispositivo",
            "descripcion": "Un ingreso nuevo de comprador cierra su sesión anterior (web o app).",
        },
        {
            "clave": "ubicacion_compra_requerida",
            "valor": True,
            "unidad": "sí/no",
            "fuente": LEY,
            "referencia": f"{_COLJUEGOS} (pp. 31–33): ubicación de la compra (latitud y longitud) y código DANE",
            "descripcion": "La compra lleva la ubicación del jugador. Se exige en producción; fuera queda la marca.",
        },
        {
            "clave": "documento_imagen_retencion_minutos",
            "valor": 30,
            "unidad": "minutos",
            "fuente": SUPUESTO,
            "referencia": "Ley 1581 de 2012 (finalidad y necesidad); plazo definido por el proyecto",
            "descripcion": "Las fotos del documento y lo leído se borran al confirmar o, a más tardar, a este plazo.",
        },
        {
            "clave": "ubicacion_distancia_maxima_km",
            "valor": 120,
            "unidad": "km",
            "fuente": SUPUESTO,
            "referencia": "Aproximación por cabecera municipal mientras no se carguen los límites del MGN del DANE",
            "descripcion": "Más lejos que esto de cualquier cabecera, la ubicación queda «fuera de cobertura».",
        },
    ]
)

# Piloto cerrado, decisión D1-a (infra/PEDIDOS.md): con la API en internet la pasarela simulada aprueba sola.
PARAMETROS_BASE.extend(
    [
        {
            "clave": "pasarela_simulada_aprobacion_segundos",
            "valor": 5,
            "unidad": "segundos",
            "fuente": SUPUESTO,
            "referencia": "Decisión D1-a del piloto cerrado (infra/PEDIDOS.md, N1)",
            "descripcion": "Con la API en internet, segundos tras los que la pasarela simulada aprueba sola un pago.",
        },
        {
            "clave": "pasarela_simulada_aprobacion_tipos",
            "valor": ["compra_boletos", "pago_previo_rifa"],
            "unidad": "lista",
            "fuente": SUPUESTO,
            "referencia": "Decisión D1-a del piloto cerrado (infra/PEDIDOS.md, N1)",
            "descripcion": "Tipos de pago que la pasarela simulada aprueba sola con la API en internet.",
        },
    ]
)

# Catálogo de loterías (ley: «lotería tradicional»; días y horas: supuesto de las pantallas, por
# confirmar con cada entidad). dia_semana: lunes=0 … domingo=6.
LOTERIAS_BASE: list[dict[str, Any]] = [
    {"codigo": "medellin", "nombre": "Lotería de Medellín", "dia_semana": 4, "hora": "23:00"},
    {"codigo": "manizales", "nombre": "Lotería de Manizales", "dia_semana": 2, "hora": "23:00"},
    {"codigo": "bogota", "nombre": "Lotería de Bogotá", "dia_semana": 3, "hora": "23:00"},
    {"codigo": "boyaca", "nombre": "Lotería de Boyacá", "dia_semana": 5, "hora": "23:00"},
]

# Catálogo de tamaños de rifa. Nada en el código asume cuántos tamaños hay ni cuántas cifras como máximo.
# Regla: partes del número ganador, de la más significativa a la menos, tomadas del resultado oficial
# (número de 4 cifras y serie de 3 cifras del premio mayor).
TAMANOS_RIFA_BASE: list[dict[str, Any]] = [
    {
        "cantidad": 100,
        "cifras": 2,
        "regla": {"partes": [{"fuente": "numero", "ultimas": 2}]},
        "estado": "habilitado",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "Gana el boleto que coincida con las dos últimas cifras del número del premio mayor.",
    },
    {
        "cantidad": 1000,
        "cifras": 3,
        "regla": {"partes": [{"fuente": "numero", "ultimas": 3}]},
        "estado": "habilitado",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "Gana el boleto que coincida con las tres últimas cifras del número del premio mayor.",
    },
    {
        "cantidad": 10000,
        "cifras": 4,
        "regla": {"partes": [{"fuente": "numero", "ultimas": 4}]},
        "estado": "habilitado",
        "fuente": LEY,
        "referencia": DECRETO,
        "descripcion": "Gana el boleto que coincida con las cuatro cifras del número del premio mayor.",
    },
    {
        "cantidad": 100000,
        "cifras": 5,
        "regla": {"partes": [{"fuente": "serie", "ultimas": 1}, {"fuente": "numero", "ultimas": 4}]},
        "estado": "por_validar",
        "fuente": SUPUESTO,
        "referencia": "Pedido del usuario (30/11/2026). Por validar con el operador y un abogado: el decreto "
        "prohíbe que las boletas contengan series, y falta confirmar que usar una cifra de la serie de la "
        "lotería para el sorteo es aceptable y que esa cifra sale pareja en cada lotería.",
        "descripcion": "Gana el boleto cuya primera cifra es la última de la serie del premio mayor y cuyas "
        "cuatro siguientes son el número del premio mayor (serie 117, número 5427 → 75427).",
    },
]
