"""Parámetros, permisos y motivos del en vivo."""

from typing import Any

from sqlalchemy.orm import Session

from app.modulos.catalogo import servicio as catalogo

_DISENO = "Diseño del en vivo aprobado el 31/12/2026"


def _p(clave: str, valor: int, unidad: str, descripcion: str) -> dict[str, Any]:
    return {
        "clave": clave,
        "valor": valor,
        "unidad": unidad,
        "fuente": "supuesto",
        "referencia": _DISENO,
        "descripcion": descripcion,
    }


PARAMETROS = [
    _p("vivo_minutos_maximo", 60, "minutos", "Cuánto puede durar el en vivo de un rifador."),
    _p("vivo_segundos_volver", 120, "segundos", "Cuánto se espera al rifador si se le va internet."),
    _p("vivo_dias_grabacion", 90, "días", "Cuánto se guarda la grabación del en vivo de un rifador."),
    _p("vivo_minutos_aviso", 10, "minutos", "Cuánto antes se avisa un en vivo programado."),
    _p("vivo_dias_programar", 30, "días", "Con cuántos días de anticipación se puede programar un en vivo."),
]
_DEFECTOS = {p["clave"]: p["valor"] for p in PARAMETROS}


def parametro(db: Session, clave: str) -> int:
    return int(catalogo.parametro(db, clave, _DEFECTOS[clave]))


VER, CORTAR = "en_vivo.ver", "en_vivo.cortar"
PERMISOS = {rol: [VER, CORTAR] for rol in ("superadministrador", "administrador", "operaciones", "cumplimiento")}


# El motivo le llega al rifador tal cual. Solo «Otro motivo» pide explicarlo.
MOTIVOS = [
    {
        "lista": "cortar_en_vivo",
        "codigo": c,
        "texto": t,
        "minimo_detalle": 10,
        "detalle_opcional": c != "otro",
        "orden": i,
    }
    for i, (c, t) in enumerate(
        (
            ("pago_por_fuera", "Pide que le paguen por fuera de Clover"),
            ("premio_distinto", "El premio no es el de la rifa"),
            ("ofende", "Ofende o amenaza"),
            ("otro", "Otro motivo"),
        ),
        start=1,
    )
]
REPORTES = {
    "pago_por_fuera": "Pide que le paguen por fuera de Clover",
    "premio_distinto": "El premio no es el que dice la rifa",
    "ofende": "Ofende o amenaza",
    "no_deberia": "Muestra algo que no debería",
    "otro": "Otra cosa",
}
