"""Cómo se agrupa un registro de la bitácora en el panel: qué clase de acción es, qué le pasó a quien compra y de
dónde vino. Son expresiones de la base: el filtro y lo que se muestra salen de la misma regla.
"""

from enum import StrEnum
from typing import Any

from sqlalchemy import and_, case, null

from app.modulos.acceso.modelos import ROLES_PANEL
from app.modulos.auditoria.modelos import EventoAuditoria as E


class Tipo(StrEnum):
    APROBACION = "aprobacion"
    RECHAZO_RIFA = "rechazo_rifa"
    DESEMBOLSO = "desembolso"
    DEVOLUCION = "devolucion"
    BLOQUEO_SANCION = "bloqueo_sancion"
    CONFIGURACION = "configuracion"
    SORTEO = "sorteo"
    ENTREGA = "entrega"
    CASO_ALERTA = "caso_alerta"
    INGRESO = "ingreso"
    EXPORTACION = "exportacion"
    CONSULTA = "consulta"
    COMPRA = "compra"
    OTRO = "otro"


class Evento(StrEnum):
    INGRESO = "ingreso"
    CIERRE = "cierre"
    BLOQUEO = "bloqueo"
    CAMBIO_DATOS = "cambio_datos"
    RESERVA = "reserva"
    COMPRA = "compra"
    ANULACION = "anulacion"
    PREMIO = "premio"


class Origen(StrEnum):
    PERSONA = "persona"  # del equipo o de la autoridad
    RIFADOR = "rifador"
    COMPRADOR = "comprador"
    ASISTENTE = "asistente"
    REGLA = "regla"
    SISTEMA = "sistema"


# En orden: vale la primera que coincide.
_TIPOS = (
    ("ingreso|sesion", Tipo.INGRESO),
    ("consult", Tipo.CONSULTA),
    ("export", Tipo.EXPORTACION),
    ("^sorteo|resultado|captura", Tipo.SORTEO),
    ("liquidacion|desembolso", Tipo.DESEMBOLSO),
    ("devoluci|por_devolver", Tipo.DEVOLUCION),
    ("pago|boleto|reserva|compra", Tipo.COMPRA),
    ("rechaz|devuelt|devolver", Tipo.RECHAZO_RIFA),
    ("aprob|autoriz|radic", Tipo.APROBACION),
    ("entrega", Tipo.ENTREGA),
    ("parametro|configuracion", Tipo.CONFIGURACION),
    ("bloque|sancion", Tipo.BLOQUEO_SANCION),
    ("^caso|^reclamo|^alerta|_caso", Tipo.CASO_ALERTA),
)
_EVENTOS = (
    ("bloque", Evento.BLOQUEO),
    (r"^sesion\.(cerrada|reemplazada)", Evento.CIERRE),
    ("^sesion|ingreso", Evento.INGRESO),
    ("^usuario|^cuenta|^jugador", Evento.CAMBIO_DATOS),
    ("^reserva", Evento.RESERVA),
    ("anulad|devuelt|por_devolver|contracargo", Evento.ANULACION),
    ("^(pago|boleto|compra)", Evento.COMPRA),
    ("^(entrega|premio)", Evento.PREMIO),
)


def _con_rol(*roles: str) -> Any:
    """`actor_rol` guarda los roles separados por comas."""
    return E.actor_rol.regexp_match(f"(^|,)({'|'.join(roles)})(,|$)")


ORIGEN = case(
    (_con_rol(*sorted(ROLES_PANEL)), Origen.PERSONA.value),
    (E.actor_rol.like("asistente%"), Origen.ASISTENTE.value),
    (E.actor_rol.like("regla%"), Origen.REGLA.value),
    (_con_rol("rifador"), Origen.RIFADOR.value),
    (_con_rol("comprador"), Origen.COMPRADOR.value),
    else_=Origen.SISTEMA.value,
)
TIPO = case(*((E.accion.regexp_match(p), t.value) for p, t in _TIPOS), else_=Tipo.OTRO.value)
EVENTO = case(
    *((and_(Origen.COMPRADOR.value == ORIGEN, E.accion.regexp_match(p)), e.value) for p, e in _EVENTOS), else_=null()
)
