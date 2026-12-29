"""A quién le corresponde autorizar una rifa según dónde se vende. Solo la tabla, sin base de datos.

Decreto 1068 de 2015, art. 2.7.3.3 (Coljuegos, requerimientos técnicos de rifas, abril de 2025, p. 12):

    un municipio                                                  su alcaldía
    solo Bogotá                                                   la Lotería de Bogotá
    dos o más municipios de un departamento, o uno más Bogotá     la sociedad de capital público del departamento
    municipios de varios departamentos, o dos o más más Bogotá    Coljuegos
    todo el país                                                  Coljuegos

`lugares.anotar_autoridad` la deja escrita en la rifa. Una rifa «Verificada por Clover» no nombra autoridades.
"""

from typing import Any

from app.modulos.rifas.modelos import Autoridad, TipoLugar

DEPARTAMENTO_BOGOTA = "11"  # DANE. Tiene un solo municipio, 11001


def de_lugar(tipo: str, lugares: list[dict[str, str]]) -> tuple[Autoridad, str]:
    """`lugares`: los de `lugares.bloque`, con código, nombre y departamento."""
    bogota = any(x["codigo"].startswith(DEPARTAMENTO_BOGOTA) for x in lugares)
    otros = [x for x in lugares if not x["codigo"].startswith(DEPARTAMENTO_BOGOTA)]
    if tipo == TipoLugar.PAIS or not lugares:
        return Autoridad.COLJUEGOS, "Coljuegos"
    if not otros:
        return Autoridad.LOTERIA_BOGOTA, "Lotería de Bogotá"
    un_municipio = tipo == TipoLugar.MUNICIPIO and len(otros) == 1
    if un_municipio and not bogota:
        return Autoridad.ALCALDIA, f"Alcaldía de {otros[0]['nombre']}"
    if len({x["codigo"][:2] for x in otros}) > 1 or (bogota and not un_municipio):
        return Autoridad.COLJUEGOS, "Coljuegos"
    return Autoridad.SOCIEDAD_DEPARTAMENTAL, f"Entidad de juegos de {otros[0]['departamento']}"


def salida(clave: str, nombre: str) -> dict[str, Any]:
    """`texto` va en medio de una frase: «Le corresponde autorizarla a la Alcaldía de Medellín»."""
    if clave == Autoridad.COLJUEGOS:
        texto = nombre
    elif clave == Autoridad.SOCIEDAD_DEPARTAMENTAL:
        texto = f"la {nombre[:1].lower()}{nombre[1:]}"
    else:
        texto = f"la {nombre}"
    return {"clave": str(clave), "nombre": nombre, "texto": texto}
