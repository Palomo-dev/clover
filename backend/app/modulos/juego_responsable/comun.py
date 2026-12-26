"""Parámetros, motivos, permisos, fechas y textos de «Tu control»."""

from collections.abc import Sequence
from datetime import date, datetime, time, timedelta
from itertools import pairwise
from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.seguridad import huella_con_secreto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.juego_responsable.modelos import Periodo, Plazo

_TABLEROS = "Pantallas aprobadas el 26/12/2026 («Límites de gasto y autoexclusión»)"
_ABOGADO = f"{_TABLEROS}; por confirmar con abogado"


def _p(clave: str, valor: Any, unidad: str, descripcion: str, referencia: str = _TABLEROS) -> dict[str, Any]:
    return {
        "clave": clave,
        "valor": valor,
        "unidad": unidad,
        "fuente": "supuesto",
        "referencia": referencia,
        "descripcion": descripcion,
    }


PARAMETROS: list[dict[str, Any]] = [
    _p("juego_espera_subir_dias", 7, "días", "Espera antes de subir o quitar un límite."),
    _p("juego_confirmar_dias", 7, "días", "Plazo para confirmar un cambio. Sin respuesta, queda como estaba."),
    _p("juego_aviso_pb", 8_000, "pb", "Desde qué parte del límite se avisa que va cerca."),
    _p("juego_botones_dia", [50_000, 100_000, 200_000, 500_000], "pesos", "Valores rápidos del límite por día."),
    _p(
        "juego_botones_semana",
        [100_000, 300_000, 500_000, 1_000_000],
        "pesos",
        "Valores rápidos del límite por semana.",
    ),
    _p("juego_botones_mes", [300_000, 500_000, 1_000_000, 2_000_000], "pesos", "Valores rápidos del límite por mes."),
    _p(
        "juego_aviso_sin_limite",
        1_000_000,
        "pesos",
        "Gasto en el mes desde el que se pregunta, una sola vez, a quien no tiene límites. No bloquea la compra.",
    ),
    _p("juego_pausas_horas", [24, 168, 720], "horas", "Pausas que se pueden tomar."),
    _p("juego_pausa_maxima_dias", 90, "días", "Lo más lejos que puede quedar el fin de una pausa."),
    _p("juego_exclusion_minimo_meses", 6, "meses", "La autoexclusión más corta.", _ABOGADO),
    _p("juego_sin_fecha_minimo_meses", 12, "meses", "Lo mínimo que dura una autoexclusión sin fecha.", _ABOGADO),
    _p("juego_espera_volver_dias", 7, "días", "Espera entre pedir volver y poder confirmarlo."),
    _p("juego_limite_volver_meses", 3, "meses", "Tiempo en que el límite es obligatorio al volver."),
    _p("juego_botones_volver", [30_000, 50_000, 100_000], "pesos", "Valores rápidos del límite al volver, por mes."),
    _p("juego_linea_ayuda", "106", "teléfono", "Línea de salud mental que se muestra, gratis y a toda hora."),
    _p("juego_pausa_pedido_dias", 7, "días", "Pausa mientras se comprueba un pedido de autoexclusión hecho a soporte."),
    _p("juego_revisar_dias", 4, "días", "Plazo para revisar una cuenta que comparte celular con una autoexclusión."),
    _p("juego_ver_datos_minutos", 10, "minutos", "Cuánto tiempo se ven los datos de la persona tras dar el motivo."),
]

# Los demás países, en su moneda y a la escala de lo que se gana allá: no son los pesos colombianos convertidos. Va por
# país y no por moneda porque Ecuador y Estados Unidos usan dólares y no gastan igual. La línea es la pública de salud
# mental de cada uno. Todo se revisa antes de abrir el país.
_CLAVES_PAIS = (
    "juego_botones_dia",
    "juego_botones_semana",
    "juego_botones_mes",
    "juego_botones_volver",
    "juego_aviso_sin_limite",
    "juego_linea_ayuda",
)
_POR_PAIS: dict[str, tuple[str, str, tuple[Any, ...]]] = {
    "BR": (
        "Brasil",
        "BRL",
        ([50, 100, 200, 500], [100, 300, 500, 1_000], [300, 500, 1_000, 2_000], [30, 50, 100], 1_000, "188"),
    ),
    "EC": (
        "Ecuador",
        "USD",
        ([10, 25, 50, 125], [25, 75, 125, 250], [75, 125, 250, 500], [10, 15, 25], 250, "171, opción 6"),
    ),
    "MX": (
        "México",
        "MXN",
        (
            [250, 500, 1_000, 2_500],
            [500, 1_500, 2_500, 5_000],
            [1_500, 2_500, 5_000, 10_000],
            [150, 250, 500],
            5_000,
            "800 911 2000",
        ),
    ),
    "PE": (
        "Perú",
        "PEN",
        ([50, 100, 200, 500], [100, 300, 500, 1_000], [300, 500, 1_000, 2_000], [30, 50, 100], 1_000, "113, opción 5"),
    ),
    "US": (
        "Estados Unidos",
        "USD",
        ([25, 50, 100, 250], [50, 150, 250, 500], [150, 250, 500, 1_000], [25, 50, 100], 500, "988"),
    ),
}
_BASE = {p["clave"]: p for p in PARAMETROS}
for _pais, (_nombre, _moneda, _valores) in _POR_PAIS.items():
    for _clave, _valor in zip(_CLAVES_PAIS, _valores, strict=True):
        PARAMETROS.append(
            _p(
                f"{_clave}_{_pais.lower()}",
                _valor,
                _BASE[_clave]["unidad"] if _clave == "juego_linea_ayuda" else _moneda,
                f"{_nombre}: {_BASE[_clave]['descripcion'][0].lower()}{_BASE[_clave]['descripcion'][1:]}",
                f"{_TABLEROS}; por revisar antes de abrir {_nombre}",
            )
        )
_DEFECTOS = {p["clave"]: p["valor"] for p in PARAMETROS}

# Lo que se puede poner desde Configuración: (desde, hasta).
RANGOS: dict[str, tuple[int, int]] = {
    "juego_espera_subir_dias": (3, 30),
    "juego_confirmar_dias": (3, 15),
    "juego_aviso_pb": (5_000, 9_500),
    "juego_aviso_sin_limite": (100_000, 20_000_000),
    "juego_pausa_maxima_dias": (30, 90),
    "juego_exclusion_minimo_meses": (6, 6),
    "juego_sin_fecha_minimo_meses": (12, 24),
    "juego_espera_volver_dias": (1, 30),
    "juego_limite_volver_meses": (1, 12),
    "juego_pausa_pedido_dias": (3, 30),
    "juego_revisar_dias": (1, 15),
    "juego_ver_datos_minutos": (1, 30),
}
# Listas de menor a mayor: (cuántos valores, desde, hasta).
LISTAS: dict[str, tuple[int, int, int]] = {
    "juego_botones_dia": (4, 5_000, 20_000_000),
    "juego_botones_semana": (4, 5_000, 50_000_000),
    "juego_botones_mes": (4, 5_000, 100_000_000),
    "juego_botones_volver": (3, 5_000, 1_000_000),
    "juego_pausas_horas": (3, 24, 2_160),
}
# Los topes de cada país guardan la misma proporción que los de Colombia frente al umbral del aviso.
for _pais, (_, _, _valores) in _POR_PAIS.items():
    _escala = _BASE["juego_aviso_sin_limite"]["valor"] // _valores[4]
    for _clave in _CLAVES_PAIS:
        if _clave in LISTAS:
            _n, _a, _b = LISTAS[_clave]
            LISTAS[f"{_clave}_{_pais.lower()}"] = (_n, max(1, _a // _escala), _b // _escala)
        elif _clave in RANGOS:
            _a, _b = RANGOS[_clave]
            RANGOS[f"{_clave}_{_pais.lower()}"] = (max(1, _a // _escala), _b // _escala)


def problema_de_valor(clave: str, valor: Any) -> str | None:
    """Por qué ese valor no sirve, en palabras de quien lo escribe. Lo usa Configuración."""
    if clave in RANGOS:
        desde, hasta = RANGOS[clave]
        if not desde <= valor <= hasta:
            return f"Se puede poner de {_miles(desde)} a {_miles(hasta)}." if desde != hasta else "No se puede cambiar."
    if clave in LISTAS:
        cuantos, desde, hasta = LISTAS[clave]
        if len(valor) != cuantos:
            return f"Escribe {cuantos} valores."
        if any(b <= a for a, b in pairwise(valor)):
            return "Escríbelos de menor a mayor, sin repetir."
        if valor[0] < desde or valor[-1] > hasta:
            return f"Cada valor va de {_miles(desde)} a {_miles(hasta)}."
    return None


def rango(clave: str) -> dict[str, int] | None:
    """Entre cuánto y cuánto se puede poner una regla, para mostrarlo en Configuración."""
    if clave in RANGOS:
        desde, hasta = RANGOS[clave]
        return {"cuantos": 1, "desde": desde, "hasta": hasta}
    if clave in LISTAS:
        cuantos, desde, hasta = LISTAS[clave]
        return {"cuantos": cuantos, "desde": desde, "hasta": hasta}
    return None


def _miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def parametro(db: Session, clave: str, pais: str | None = None) -> Any:
    """Con `pais`, el de ese país si tiene uno propio."""
    propia = f"{clave}_{(pais or '').lower()}"
    clave = propia if propia in _DEFECTOS else clave
    return catalogo.parametro(db, clave, _DEFECTOS[clave])


def _motivos(lista: str, *filas: tuple[str, str]) -> list[dict[str, Any]]:
    return [
        {"lista": lista, "codigo": c, "texto": t, "minimo_detalle": 20, "detalle_opcional": False, "orden": i}
        for i, (c, t) in enumerate(filas, start=1)
    ]


MOTIVOS = _motivos(
    "ver_datos_autoexclusion",
    ("devolver_compra", "Devolver una compra"),
    ("responder_persona", "Responderle a la persona"),
    ("entregar_premio", "Entregar un premio"),
    ("lo_pide_autoridad", "Lo pidió una autoridad por escrito"),
    ("otro", "Otro motivo"),
)

VER, GESTIONAR = "juego.ver", "juego.gestionar"
PERMISOS = {"superadministrador": [VER, GESTIONAR], "cumplimiento": [VER, GESTIONAR]}

NOMBRE_PERIODO = {Periodo.DIA: "día", Periodo.SEMANA: "semana", Periodo.MES: "mes"}
ESTE_PERIODO = {Periodo.DIA: "hoy", Periodo.SEMANA: "esta semana", Periodo.MES: "este mes"}
ORDEN = (Periodo.DIA, Periodo.SEMANA, Periodo.MES)
NOMBRE_PLAZO = {Plazo.SEIS_MESES: "6 meses", Plazo.UN_ANO: "1 año", Plazo.SIN_FECHA: "sin fecha"}
_DIAS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
_MESES = (
    "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()  # noqa: SIM905
)


# ---- fechas ------------------------------------------------------------------------------------------------------


def iso(d: datetime | None) -> str | None:
    local = reloj.en_zona(d)
    return local.isoformat() if local else None


def texto_linea(linea: str) -> str:
    """Solo de la de Colombia decimos que atiende a toda hora: las de otros países tienen su propio horario."""
    if linea == "106":
        return f"Línea {linea}, salud mental: gratis y a toda hora."
    return f"Línea {linea}: gratis y en reserva."


def dia_largo(d: datetime) -> str:
    """«23 de junio de 2027»."""
    local = d.astimezone(reloj.ZONA_NEGOCIO)
    return f"{local.day} de {_MESES[local.month - 1]} de {local.year}"


def dia_y_hora(d: datetime) -> str:
    """«miércoles 30 de diciembre a las 18:20»."""
    local = d.astimezone(reloj.ZONA_NEGOCIO)
    return f"{_DIAS[local.weekday()]} {local.day} de {_MESES[local.month - 1]} a las {local:%H:%M}"


def fecha(d: datetime) -> str:
    return f"{d.astimezone(reloj.ZONA_NEGOCIO):%d/%m/%Y}"


def cuando_se_renueva(periodo: str, renueva: datetime) -> str:
    """«mañana», «el lunes 28 de diciembre» o «el 1 de enero»."""
    local = renueva.astimezone(reloj.ZONA_NEGOCIO)
    if periodo == Periodo.DIA:
        return "mañana"
    dia = f"{local.day} de {_MESES[local.month - 1]}"
    return f"el lunes {dia}" if periodo == Periodo.SEMANA else f"el {dia}"


def inicio_de(periodo: str, ahora: datetime | None = None) -> date:
    hoy = (ahora or reloj.ahora()).astimezone(reloj.ZONA_NEGOCIO).date()
    if periodo == Periodo.DIA:
        return hoy
    if periodo == Periodo.SEMANA:
        return hoy - timedelta(days=hoy.weekday())
    return hoy.replace(day=1)


def siguiente(periodo: str, inicio: date) -> date:
    if periodo == Periodo.MES:
        return (inicio.replace(day=28) + timedelta(days=4)).replace(day=1)
    return inicio + timedelta(days=1 if periodo == Periodo.DIA else 7)


def medianoche(d: date) -> datetime:
    return reloj.en_bogota(d, time(0))


def sumar_meses(d: datetime, meses: int) -> datetime:
    """La misma hora de Colombia, meses después. El 31 pasa al último día si el mes es más corto."""
    local = d.astimezone(reloj.ZONA_NEGOCIO)
    total = local.year * 12 + local.month - 1 + meses
    ano, mes = divmod(total, 12)
    primero = date(ano, mes + 1, 1)
    ultimo = (siguiente(Periodo.MES, primero) - timedelta(days=1)).day
    return local.replace(year=ano, month=mes + 1, day=min(local.day, ultimo))


# ---- cédula ------------------------------------------------------------------------------------------------------


def huella_documento(pais: str, tipo: str | None, numero: str | None) -> str | None:
    if not tipo or not numero:
        return None
    return huella_con_secreto(
        f"autoexclusion:{pais.upper()}:{tipo.lower()}:{numero.strip().upper()}", obtener_settings().secreto_app
    )


def enumerar(xs: Sequence[str]) -> str:
    return " y ".join([", ".join(xs[:-1]), xs[-1]]) if len(xs) > 1 else "".join(xs)
