"""Parámetros, motivos, permisos y textos de los regalos."""

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.modulos.catalogo import servicio as catalogo

COMPROMISO = (
    "Me comprometo a entregarlo en {dias} días y a subir la prueba. Si no cumplo, no podré crear más regalos ni rifas."
)
NOTA = (
    "Un regalo no es el premio de la rifa ni lo reemplaza. Lo paga el rifador, directo a quien gana. Clover no recibe "
    "ni guarda esa plata."
)
SIN_DINERO = (
    "Regalar dinero todavía no está disponible. Estamos confirmando con nuestro abogado cómo hacerlo bien. Puedes "
    "regalar un bono o un producto."
)

_DIAGRAMA = "Diagrama del servidor y pantallas aprobados el 24/12/2026 («Regalos»)"


def _p(clave: str, valor: Any, unidad: str, descripcion: str, referencia: str = _DIAGRAMA) -> dict[str, Any]:
    return {
        "clave": clave,
        "valor": valor,
        "unidad": unidad,
        "fuente": "supuesto",
        "referencia": referencia,
        "descripcion": descripcion,
    }


PARAMETROS: list[dict[str, Any]] = [
    _p(
        "regalos_dinero_activo",
        False,
        "sí/no",
        "Si se puede regalar dinero. Apagado hasta que el abogado lo confirme por escrito.",
        "Por confirmar con el abogado; encenderlo lo aprueban dos personas",
    ),
    _p("regalo_valor_minimo", 10_000, "pesos", "Lo mínimo que recibe cada persona."),
    _p("regalo_ganadores_maximo", 20, "personas", "Personas que pueden recibir un regalo en cada ronda."),
    _p("regalo_rondas_maximo", 5, "rondas", "Rondas de regalos por rifa. Las canceladas no cuentan."),
    _p("regalo_dias_datos", 7, "días", "Plazo de quien ganó para dejar sus datos; después se elige a otra persona."),
    _p("regalo_recordar_datos_dias", [2, 5], "días", "Días en que se le recuerda a quien ganó dejar sus datos."),
    _p("regalo_dias_entrega", 3, "días", "Plazo del rifador para entregar y subir la prueba, desde que tiene datos."),
    _p("regalo_dias_atraso_persona", 3, "días", "Días de atraso, con un recordatorio diario, antes de una persona."),
    _p("regalo_dias_arreglo", 2, "días", "Plazo del rifador para arreglar un regalo que no llegó."),
    _p("regalo_aviso_entrega_dias_antes", 1, "días", "Cuánto antes se le recuerda al rifador el plazo de entrega."),
    _p("regalo_aviso_confirmar_dias_antes", 2, "días", "Cuánto antes se le recuerda a quien ganó que confirme."),
    _p("regalo_informacion_maximo", 3, "veces", "Cuántas veces se le puede agregar información a un mismo reclamo."),
    _p("regalo_dias_persona", 2, "días", "Plazo de Clover para resolver lo que llega a una persona."),
    _p(
        "regalo_dias_confirmar",
        7,
        "días",
        "Si quien ganó no responde en estos días y la prueba coincide, el sistema cierra el regalo.",
        "Decisión de producto por confirmar: el diseño no dice qué pasa si la persona no contesta",
    ),
    _p("regalo_dias_borrar_datos", 30, "días", "Días después de cerrado en que se borran los datos de entrega."),
    _p("regalo_legible_minimo_pb", 8_500, "pb", "Qué tan legible debe ser la prueba para que no la vea una persona."),
    _p(
        "regalo_minutos_reenvio", 10, "minutos", "Si el número al azar no llega, cada cuánto se pide otra vez el mismo."
    ),
]
_DEFECTOS = {p["clave"]: p["valor"] for p in PARAMETROS}


def parametro(db: Session, clave: str) -> Any:
    return catalogo.parametro(db, clave, _DEFECTOS[clave])


def _motivos(lista: str, *filas: tuple[str, str]) -> list[dict[str, Any]]:
    return [
        {"lista": lista, "codigo": c, "texto": t, "minimo_detalle": 10, "detalle_opcional": False, "orden": i}
        for i, (c, t) in enumerate(filas, start=1)
    ]


MOTIVOS = [
    *_motivos(
        "detener_regalo",
        ("datos_enganosos", "El regalo no es como lo describe."),
        ("rifa_en_revision", "La rifa está en revisión."),
        ("pidio_el_rifador", "Lo pidió el rifador."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "aceptar_prueba_regalo",
        ("lectura_errada", "El sistema leyó mal: el valor es correcto."),
        ("varios_envios", "Lo entregó en varias partes."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "levantar_freno_regalo",
        ("entrego_tarde", "Entregó tarde, pero cumplió."),
        ("no_fue_su_culpa", "El atraso no fue culpa suya."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "sancionar_regalo",
        ("no_entrego", "No entregó el regalo."),
        ("prueba_falsa", "La prueba no es cierta."),
        ("otro", "Otro motivo"),
    ),
]

VER, GESTIONAR = "regalos.ver", "regalos.gestionar"
PERMISOS = {
    "superadministrador": [VER, GESTIONAR],
    "administrador": [VER, GESTIONAR],
    "operaciones": [VER, GESTIONAR],
    "moderacion": [VER, GESTIONAR],
    "cumplimiento": [VER, GESTIONAR],
}


def iso(d: datetime | None) -> str | None:
    return reloj.en_zona(d).isoformat() if d else None


def dia(d: datetime | None) -> str:
    return f"{reloj.en_zona(d):%d/%m/%Y}" if d else ""


def fin_del_dia(desde: datetime, dias: int) -> datetime:
    """«Hasta el 28/12/2026»: cuenta el día completo en Colombia."""
    d = reloj.en_zona(desde) + timedelta(days=dias)
    return d.replace(hour=23, minute=59, second=59, microsecond=0)


def que_es(tipo: str, cantidad: int, valor: int, descripcion: str | None) -> str:
    """«2 bonos de $ 100.000», «1 casco integral»."""
    if tipo == "producto":
        return f"{cantidad} × {descripcion}" if cantidad > 1 else str(descripcion)
    nombre = {"bono": ("bono", "bonos"), "dinero": ("regalo", "regalos")}[tipo][cantidad > 1]
    return f"{cantidad} {nombre} de {formato_pesos(valor)}"
