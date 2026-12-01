"""Acción con doble aprobación «configuracion.cambiar_parametro» (A11): cambiar el valor de un parámetro.

Pedir: `configuracion.proponer`. Aprobar: `configuracion.aprobar`. Motivo de la lista `configuracion`.
`objeto_id` es la clave del parámetro; `datos = {"valor": <nuevo>}`. El valor debe tener el mismo tipo del
vigente (entero, sí/no, texto, lista de textos…); los puntos básicos van de 0 a 10.000.

Nota de fronteras: la tabla `parametros` es de catálogo. Mientras catálogo no publique un contrato para
cambiarla, esta acción la escribe aquí, con bitácora («configuracion.parametro_cambiado»).
"""

import re
from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.aprobaciones.servicio import registrar_accion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo.modelos import Parametro

ACCION = "configuracion.cambiar_parametro"
PUNTOS_BASICOS_MAXIMO = 10_000  # 100 %
_HORA = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def _tipo(valor: Any) -> str:
    if isinstance(valor, bool):
        return "si_no"
    if isinstance(valor, int):
        return "entero"
    if isinstance(valor, float):
        return "decimal"
    if isinstance(valor, str):
        return "texto"
    if isinstance(valor, list):
        return "lista"
    if isinstance(valor, dict):
        return "objeto"
    return "otro"


def _error_tipo(param: Parametro, mensaje: str) -> ErrorClover:
    return ErrorClover(
        "VALOR_INVALIDO",
        mensaje,
        422,
        detalles={"clave": param.clave, "esperado": _tipo(param.valor), "unidad": param.unidad},
    )


def validar_valor(param: Parametro, valor: Any) -> Any:
    """Devuelve el valor normalizado o lanza 422 VALOR_INVALIDO."""
    esperado = _tipo(param.valor)
    if esperado == "si_no":
        if not isinstance(valor, bool):
            raise _error_tipo(param, "Este parámetro es de sí o no (true o false).")
        return valor
    if esperado == "entero":
        if isinstance(valor, bool) or not isinstance(valor, int):
            raise _error_tipo(param, "Este parámetro es un número entero.")
        if valor < 0:
            raise _error_tipo(param, "El valor no puede ser negativo.")
        if param.unidad == "pb" and valor > PUNTOS_BASICOS_MAXIMO:
            raise _error_tipo(param, "Un porcentaje no puede pasar de 10.000 pb (100 %).")
        return valor
    if esperado == "decimal":
        if isinstance(valor, bool) or not isinstance(valor, int | float):
            raise _error_tipo(param, "Este parámetro es un número.")
        return valor
    if esperado == "texto":
        if not isinstance(valor, str) or not valor.strip():
            raise _error_tipo(param, "Este parámetro es un texto y no puede quedar vacío.")
        if _HORA.match(str(param.valor)) and not _HORA.match(valor.strip()):
            raise _error_tipo(param, "Escribe la hora en formato HH:MM (24 horas), por ejemplo 18:00.")
        return valor.strip()
    if esperado == "lista":
        if not isinstance(valor, list) or not valor:
            raise _error_tipo(param, "Este parámetro es una lista y no puede quedar vacía.")
        tipos = {_tipo(x) for x in param.valor} or {"texto"}
        if any(_tipo(x) not in tipos for x in valor):
            raise _error_tipo(param, "Los elementos de la lista no son del tipo esperado.")
        if any(isinstance(x, str) and not x.strip() for x in valor):
            raise _error_tipo(param, "La lista no puede tener elementos vacíos.")
        return valor
    if esperado == "objeto":
        if not isinstance(valor, dict):
            raise _error_tipo(param, "Este parámetro es un objeto.")
        return valor
    raise _error_tipo(param, "Este parámetro no se puede cambiar desde el panel.")


def _parametro(db: Session, clave: str, bloquear: bool = False) -> Parametro:
    param = db.get(Parametro, clave, with_for_update=bloquear) if bloquear else db.get(Parametro, clave)
    if param is None:
        raise NoEncontrado(f"No existe el parámetro «{clave}».", "PARAMETRO_INEXISTENTE")
    return param


def validar_pedido(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    param = _parametro(db, objeto_id)
    if "valor" not in datos:
        raise ErrorClover("VALOR_REQUERIDO", "Escribe el valor nuevo del parámetro.", 422, detalles={"campo": "valor"})
    valor = validar_valor(param, datos["valor"])
    if valor == param.valor and _tipo(valor) == _tipo(param.valor):
        raise ErrorClover("SIN_CAMBIOS", "El valor nuevo es igual al vigente.", 422, detalles={"clave": param.clave})
    return {
        "clave": param.clave,
        "valor": valor,
        "valor_anterior": param.valor,
        "unidad": param.unidad,
        "fuente": param.fuente,
    }


def al_aprobar(db: Session, aprobacion: Aprobacion, actor: Usuario) -> dict[str, Any]:
    param = _parametro(db, aprobacion.objeto_id, bloquear=True)
    datos = aprobacion.datos or {}
    if param.valor != datos.get("valor_anterior"):
        raise Conflicto(
            "PARAMETRO_CAMBIO_ENTRE_TANTO",
            "El parámetro cambió después de este pedido. Rechaza el pedido y haz uno nuevo con el valor vigente.",
            detalles={"clave": param.clave, "vigente": param.valor},
        )
    nuevo = validar_valor(param, datos.get("valor"))
    antes = param.valor
    param.valor = nuevo
    param.actualizado_en = reloj.ahora()
    auditoria.registrar(
        db,
        "configuracion.parametro_cambiado",
        "parametro",
        param.clave,
        actor,
        {"antes": antes, "despues": nuevo, "aprobacion": aprobacion.codigo, "pedida_por": str(aprobacion.pedida_por)},
    )
    db.flush()
    return {"clave": param.clave, "antes": antes, "despues": nuevo}


registrar_accion(
    ACCION,
    "parametro",
    "configuracion.proponer",
    "configuracion.aprobar",
    al_aprobar,
    validar_pedido,
    lista_motivos="configuracion",
    titulo="Cambiar un parámetro (porcentajes y límites)",
)
