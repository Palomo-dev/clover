"""Rifas que se sortean con número aleatorio (`rifas.tipo_sorteo = 'gna'`): reglas de R9 y textos sin lotería.

El número lo pide y lo comprueba el módulo `transparencia`; aquí está lo que el núcleo necesita saber: qué se dice en
vez del nombre de la lotería, cómo se arma el ganador y qué fechas valen.
"""

from collections.abc import Mapping
from datetime import date, datetime, time

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.servicio import Parametros
from app.modulos.rifas.modelos import Rifa, TipoSorteo

# Va donde una rifa con lotería muestra el nombre de la lotería.
NOMBRE = "Número aleatorio"
# Franja y hora del sorteo: parámetros del módulo `transparencia`, editables en A11 (hora de Colombia).
HORAS = {"gna_hora_desde": "08:00", "gna_hora_hasta": "22:00", "gna_hora_omision": "20:00"}
_EJEMPLO = 86_205_427
_SORTEAR_DE_NUEVO = "sortear_de_nuevo"


def es_gna(rifa: Rifa) -> bool:
    return rifa.tipo_sorteo == TipoSorteo.GNA


def nombre_sorteo(rifa: Rifa, loteria: str | None) -> str | None:
    """El nombre de la lotería o, sin lotería, «Número aleatorio»."""
    return NOMBRE if es_gna(rifa) else loteria


def _cifras(params: Parametros, cantidad: int | None) -> int | None:
    return params.tamanos_rifa.get(cantidad or 0)


def ganador_corto(params: Parametros, cantidad: int | None) -> str:
    n = _cifras(params, cantidad)
    return f"Las {n} últimas cifras del número aleatorio" if n else "Las últimas cifras del número aleatorio"


def como_se_elige(params: Parametros, cantidad: int | None, fecha: str | None) -> str:
    corto = ganador_corto(params, cantidad)
    cuando = f", que se pide en vivo el {fecha}" if fecha else ""
    return f"El ganador es el boleto que coincide con {corto[0].lower()}{corto[1:]}{cuando}. Nadie puede elegirlo."


def ejemplo(params: Parametros, cantidad: int | None) -> str | None:
    n = _cifras(params, cantidad)
    if n is None or cantidad is None:
        return None
    boleto = catalogo.formato_numero(params, cantidad, _EJEMPLO % 10**n)
    return f"Si el número aleatorio termina en {str(_EJEMPLO)[-n:]}, gana el boleto N.º {boleto}."


def regla_no_vendido(params: Parametros) -> str:
    if params.regla_ganador_no_vendido == _SORTEAR_DE_NUEVO:
        return (
            "Si ese boleto no se vendió, no hay ganador en ese intento: el sorteo se repite en una nueva fecha y tu "
            "boleto sigue participando."
        )
    return f"Si ese boleto no se vendió, se aplica la regla «{params.regla_ganador_no_vendido}» del reglamento."


def _hora(db: Session, clave: str) -> time:
    return time.fromisoformat(str(catalogo.parametro(db, clave, HORAS[clave])))


def hora_por_omision(db: Session) -> time:
    return _hora(db, "gna_hora_omision")


def franja(db: Session) -> tuple[time, time]:
    """Primera y última hora en que se puede poner un sorteo con número aleatorio."""
    return _hora(db, "gna_hora_desde"), _hora(db, "gna_hora_hasta")


def exigir_hora(db: Session, hora: time) -> None:
    desde, hasta = franja(db)
    if not desde <= hora.replace(tzinfo=None) <= hasta:
        raise ErrorClover(
            "HORA_FUERA_DE_FRANJA",
            f"El sorteo con número aleatorio se hace entre las {desde:%H:%M} y las {hasta:%H:%M}, hora de Colombia. "
            "Elige otra hora.",
            422,
            detalles={"desde": f"{desde:%H:%M}", "hasta": f"{hasta:%H:%M}", "hora": f"{hora:%H:%M}"},
        )


def problema_de_horas(horas: Mapping[str, str]) -> str | None:
    """Al cambiar un parámetro: la franja no se puede cruzar y la hora por omisión queda dentro."""
    if horas["gna_hora_desde"] <= horas["gna_hora_omision"] <= horas["gna_hora_hasta"]:
        return None
    return (
        f"No cuadra con las otras horas del sorteo: desde {horas['gna_hora_desde']}, por omisión "
        f"{horas['gna_hora_omision']}, hasta {horas['gna_hora_hasta']}."
    )


def validar_fecha(db: Session, fecha: date, hora: time, params: Parametros) -> tuple[datetime, datetime]:
    """(sorteo, cierre de ventas). Cualquier día, con los mismos días de anticipación y el mismo cierre que con
    lotería, y a una hora de la franja."""
    catalogo.exigir_anticipacion(fecha, params)
    exigir_hora(db, hora)
    return reloj.en_bogota(fecha, hora), catalogo.cierre_de_ventas(db, params, fecha)
