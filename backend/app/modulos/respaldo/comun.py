"""Parámetros, motivos, permisos y textos del respaldo de entrega. Nunca se llama «seguro» ni «póliza»."""

from typing import Any

from sqlalchemy.orm import Session

from app.modulos.catalogo import servicio as catalogo

NOMBRE = "Respaldo de entrega Clover"
QUIEN_RESPONDE = "Clover S.A.S."
VERSION_COMPROMISO = "2026-12b"  # b: el plazo corre desde que Clover verifica a quien ganó
COMPROMISO = (
    "{rifador} se obliga a entregar {premio} de la rifa {rifa} en máximo {dias} días desde que Clover "
    "verifique a quien ganó. Si no lo hace, autoriza a Clover S.A.S. a comprarlo, hasta "
    "{valor}, con la plata de las ventas y a cobrarle la diferencia, si la hay."
)
NO_ES_SEGURO = "No es un seguro ni una póliza: es un compromiso de Clover S.A.S."

_DIAGRAMA = "Diagrama del servidor aprobado el 24/12/2026 («Respaldo de entrega»)"
PARAMETROS: list[dict[str, Any]] = [
    {
        "clave": "respaldo_aviso_dias",
        "valor": 8,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": _DIAGRAMA,
        "descripcion": "Días antes del límite de entrega en que el respaldo pasa a «por vencer» y se avisa.",
    },
    {
        "clave": "respaldo_fondo_pb",
        "valor": 50,
        "unidad": "pb",
        "fuente": "supuesto",
        "referencia": f"{_DIAGRAMA}: 0,5 % de lo vendido, que sale de la comisión de Clover",
        "descripcion": "Parte de lo vendido que alimenta el fondo de respaldo. La paga Clover de su comisión: al "
        "rifador no se le cobra aparte.",
    },
    {
        "clave": "respaldo_fondo_minimo",
        "valor": 50_000_000,
        "unidad": "pesos",
        "fuente": "supuesto",
        "referencia": f"{_DIAGRAMA}; el contador confirma cómo se registra el fondo",
        "descripcion": "Saldo mínimo del fondo de respaldo. Por debajo, el panel lo avisa.",
    },
    {
        "clave": "respaldo_en_cinco_garantias",
        "valor": True,
        "unidad": "sí/no",
        "fuente": "supuesto",
        "referencia": "Decisión de producto del 24/12/2026; por confirmar con el abogado y con el operador",
        "descripcion": "Si una rifa de cinco garantías puede cumplir «Entrega respaldada» con el respaldo de Clover "
        "en vez de una póliza.",
    },
    {
        "clave": "respaldo_llamadas_minimas",
        "valor": 2,
        "unidad": "llamadas",
        "fuente": "supuesto",
        "referencia": _DIAGRAMA,
        "descripcion": "Intentos de hablar con el rifador antes de cotizar el premio, si no dijo que no va a entregar.",
    },
    {
        "clave": "respaldo_codigo_minutos",
        "valor": 10,
        "unidad": "minutos",
        "fuente": "supuesto",
        "referencia": "Seguridad de la firma del compromiso",
        "descripcion": "Cuánto dura el código con que el rifador firma el compromiso.",
    },
    {
        "clave": "respaldo_codigo_intentos",
        "valor": 5,
        "unidad": "intentos",
        "fuente": "supuesto",
        "referencia": "Seguridad de la firma del compromiso",
        "descripcion": "Intentos fallidos con el código de la firma antes de pedir uno nuevo.",
    },
]


def _motivos(lista: str, *filas: tuple[str, str]) -> list[dict[str, Any]]:
    return [
        {
            "lista": lista,
            "codigo": c,
            "texto": t,
            "minimo_detalle": 10,
            "detalle_opcional": False,
            "orden": i,
        }
        for i, (c, t) in enumerate(filas, start=1)
    ]


MOTIVOS = [
    *_motivos(
        "comprar_respaldo",
        ("rifador_no_entrego", "El rifador no entregó y ya lo llamamos."),
        ("premio_danado", "Llegó dañado, incompleto o era otra cosa."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "tope_respaldo",
        ("rifador_con_historia", "Rifador con buena historia y papeles al día."),
        ("ventas_cubren", "Las ventas esperadas cubren el premio."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "anular_respaldo",
        ("datos_falsos", "Los datos o los papeles del premio no son ciertos."),
        ("premio_no_existe", "El premio ya no existe o se vendió."),
        ("orden_autoridad", "Orden de una autoridad."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "fondo_respaldo",
        ("aporte_inicial", "Aporte inicial de Clover."),
        ("completar_minimo", "Para volver al saldo mínimo."),
        ("otro", "Otro motivo"),
    ),
]

VER, GESTIONAR, APROBAR, PAGAR = "respaldos.ver", "respaldos.gestionar", "respaldos.aprobar", "respaldos.pagar"
TODOS = [VER, GESTIONAR, APROBAR, PAGAR]
PERMISOS = {
    "superadministrador": TODOS,
    "administrador": [VER, GESTIONAR, APROBAR],
    "operaciones": [VER, GESTIONAR, APROBAR],
    "cumplimiento": [VER, APROBAR, PAGAR],
    "finanzas": [VER, APROBAR, PAGAR],
}

_DEFECTOS = {p["clave"]: p["valor"] for p in PARAMETROS}


def parametro(db: Session, clave: str) -> Any:
    return catalogo.parametro(db, clave, _DEFECTOS[clave])
