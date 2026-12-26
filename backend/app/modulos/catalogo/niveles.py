"""Niveles de garantías: qué reglas y qué costos rigen en cada uno (docs-ui/DIRECCION-2026.md §8 bis).

- `verificada` · «Verificada por Clover»: el equipo revisa y aprueba cada rifa a mano. Lo único cierto es rifador
  verificado y premio verificado. Sin autorización de operador, sin póliza y sin derechos de explotación.
- `cinco_garantias`: lo anterior más autorización con su número, póliza vigente y derechos pagados.

El nivel es un dato de CADA rifa (`rifas.nivel_garantias`), fijado al enviarla a revisión. El parámetro
`nivel_garantias_defecto` dice con cuál se envían las nuevas; un borrador usa el vigente. No tiene que ver con el
entorno: «ensayo» es otra dimensión.

`params_de_nivel` es el ÚNICO lugar donde los parámetros cambian según el nivel: todo lo demás lee `params.X`.
"""

from dataclasses import replace
from enum import StrEnum
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import ModoOperador, obtener_settings
from app.modulos.catalogo import servicio as catalogo

CLAVE_DEFECTO = "nivel_garantias_defecto"


class NivelGarantias(StrEnum):
    VERIFICADA = "verificada"
    CINCO_GARANTIAS = "cinco_garantias"


NOMBRES: dict[str, str] = {
    NivelGarantias.VERIFICADA: "Verificada por Clover",
    NivelGarantias.CINCO_GARANTIAS: "Cinco garantías",
}


def hay_operador() -> bool:
    """¿La plataforma tiene quien autorice? Sin operador, ninguna rifa puede enviarse con cinco garantías."""
    return obtener_settings().modo_operador != ModoOperador.SIN_OPERADOR


def nivel_defecto(db: Session) -> NivelGarantias:
    """Nivel con que se envían las rifas nuevas. Sin operador siempre es «verificada», diga lo que diga el
    parámetro: ante la duda, el sistema afirma menos, nunca más."""
    if not hay_operador():
        return NivelGarantias.VERIFICADA
    return NivelGarantias(str(catalogo.parametro(db, CLAVE_DEFECTO, NivelGarantias.VERIFICADA.value)))


def params_de_nivel(params: "catalogo.Parametros", nivel: str) -> "catalogo.Parametros":
    """Los parámetros que rigen una rifa de ese nivel. En «verificada» no existen derechos ni póliza, las reglas
    de protección son las de Clover (`verificada_*`, con su fuente) y la comisión se descuenta al liquidar."""
    if nivel != NivelGarantias.VERIFICADA:
        return params
    return replace(
        params,
        derechos_explotacion_pb=0,
        poliza_prima_pb=0,
        poliza_meses_despues_sorteo=0,
        premio_minimo_pb=params.verificada_premio_minimo_pb,
        max_rifas_mes=params.verificada_max_rifas_mes,
        dias_minimos_sorteo=params.verificada_dias_minimos_sorteo,
        comision_se_ajusta_a_lo_vendido=True,
        comision_al_liquidar=True,
    )


def parametros_vigentes(db: Session, nivel: str | None = None) -> "catalogo.Parametros":
    """Parámetros de hoy para ese nivel (por omisión, el de las rifas nuevas)."""
    return params_de_nivel(catalogo.parametros(db), nivel or nivel_defecto(db))


# Clave del parámetro que manda en «verificada» en lugar del parámetro general (para mostrar su fuente).
CLAVES_VERIFICADA = {
    "premio_minimo_pb": "verificada_premio_minimo_pb",
    "max_rifas_mes": "verificada_max_rifas_mes",
    "dias_minimos_sorteo": "verificada_dias_minimos_sorteo",
}


def validar_defecto(valor: Any) -> str | None:
    """Mensaje de error si ese valor no puede ser el nivel por defecto; None si sirve."""
    if valor not in {n.value for n in NivelGarantias}:
        return "Elige «verificada» o «cinco_garantias»."
    if valor == NivelGarantias.CINCO_GARANTIAS and not hay_operador():
        return "Todavía no hay operador: ninguna rifa puede tener las cinco garantías. Conéctalo antes de cambiar esto."
    return None
