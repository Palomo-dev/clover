"""Contrato público de la capa de operador.

    modo_actual() -> str                                   # el modo del entorno (para rifas nuevas)
    tramitar(db, modo, tipo, datos, rifa_id=None, rifador_id=None, actor=None) -> (TramiteOperador, RespuestaOperador)

    tramitar_si_hay(...) -> RespuestaOperador | None
        # igual a tramitar, pero en modo «sin_operador» no hace nada y devuelve None (rifas «Verificadas por Clover»)

Segunda ronda (A5):
    registrar_envio(db, modo, tipo, datos, radicado, rifa_id, rifador_id, actor) -> TramiteOperador
        # trámite hecho a mano (radicación propia escrita por quien radicó): queda «enviado», sin respuesta
    registrar_respuesta(db, tramite, estado, respuesta, numero_autorizacion=None, mensaje=None, actor=None)
        # la respuesta del operador que registra el panel (autorizada, con observaciones, negada, desistida)
    recibir_respuesta(db, tramite, recibida, actor=None)    # ensayo: el operador simulado «respondió»
    tramites_de_radicacion(db, rifa_ids) -> {rifa_id: TramiteOperador}   # el último «radicar_rifa» no fallido

Un trámite «enviado» espera respuesta. «Con observaciones» y «desistido» se guardan como «rechazado» con el
tipo en `respuesta["tipo"]` (la tabla no tiene esos estados).

`tramitar` usa el modo grabado en la rifa (no el del entorno), guarda el trámite con su respuesta y lo
deja en la bitácora. No hace commit. Si el adaptador falla, registra el trámite como «fallido» en una
transacción aparte y vuelve a lanzar el error.
"""

import logging
import uuid
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import ModoOperador, obtener_settings
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.auditoria import servicio as auditoria
from app.modulos.operador.adaptadores import RespuestaOperador, operador_para
from app.modulos.operador.modelos import EstadoTramite, TramiteOperador

registro = logging.getLogger("clover.operador")


def modo_actual() -> str:
    return obtener_settings().modo_operador.value


def _anotar_fallo(
    modo: str,
    tipo: str,
    datos: dict[str, Any],
    rifa_id: uuid.UUID | None,
    rifador_id: uuid.UUID | None,
    error: ErrorClover,
) -> None:
    """Guarda el intento fallido en otra transacción, para que quede aunque la principal se devuelva.

    Si quien llama tiene bloqueada la rifa, la llave foránea esperaría a esa misma petición y el servidor quedaría
    colgado: por eso espera como mucho dos segundos. Perder la anotación es menos grave que no responder."""
    try:
        with nueva_sesion() as aparte:
            aparte.execute(text("SET LOCAL lock_timeout = '2s'"))
            aparte.add(
                TramiteOperador(
                    modo=modo,
                    tipo=tipo,
                    rifa_id=rifa_id,
                    rifador_id=rifador_id,
                    estado=EstadoTramite.FALLIDO,
                    solicitud=datos,
                    respuesta={"codigo": error.codigo},
                    mensaje=error.mensaje,
                    respondido_en=reloj.ahora(),
                )
            )
            aparte.commit()
    except OperationalError:
        registro.warning("No se anotó el trámite fallido «%s»: la rifa estaba bloqueada.", tipo)


def tramitar(
    db: Session,
    modo: str,
    tipo: str,
    datos: dict[str, Any],
    rifa_id: uuid.UUID | None = None,
    rifador_id: uuid.UUID | None = None,
    actor: Any | None = None,
) -> tuple[TramiteOperador, RespuestaOperador]:
    adaptador = operador_para(modo, obtener_settings().operador_simulado_escenario)
    try:
        respuesta: RespuestaOperador = getattr(adaptador, tipo)(datos)
    except ErrorClover as e:
        _anotar_fallo(modo, tipo, datos, rifa_id, rifador_id, e)
        raise
    if respuesta.pendiente:
        estado = EstadoTramite.ENVIADO
    else:
        estado = EstadoTramite.APROBADO if respuesta.aprobado else EstadoTramite.RECHAZADO
    tramite = TramiteOperador(
        modo=modo,
        tipo=tipo,
        rifa_id=rifa_id,
        rifador_id=rifador_id,
        estado=estado,
        radicado=respuesta.radicado,
        numero_autorizacion=respuesta.numero_autorizacion,
        solicitud=datos,
        respuesta={"datos": respuesta.datos, "aprobado": respuesta.aprobado, "pendiente": respuesta.pendiente},
        mensaje=respuesta.mensaje,
        respondido_en=None if respuesta.pendiente else reloj.ahora(),
    )
    db.add(tramite)
    db.flush()
    auditoria.registrar(
        db,
        f"operador.{tipo}",
        "rifa" if rifa_id else "tramite_operador",
        rifa_id or tramite.id,
        actor,
        {
            "modo": modo,
            "aprobado": respuesta.aprobado,
            "radicado": respuesta.radicado,
            "numero_autorizacion": respuesta.numero_autorizacion,
        },
    )
    return tramite, respuesta


def tramitar_si_hay(
    db: Session,
    modo: str,
    tipo: str,
    datos: dict[str, Any],
    rifa_id: uuid.UUID | None = None,
    rifador_id: uuid.UUID | None = None,
    actor: Any | None = None,
) -> RespuestaOperador | None:
    if modo == ModoOperador.SIN_OPERADOR:
        return None
    return tramitar(db, modo, tipo, datos, rifa_id, rifador_id, actor)[1]


def registrar_envio(
    db: Session,
    modo: str,
    tipo: str,
    datos: dict[str, Any],
    radicado: str | None,
    rifa_id: uuid.UUID | None = None,
    rifador_id: uuid.UUID | None = None,
    actor: Any | None = None,
    mensaje: str | None = None,
) -> TramiteOperador:
    """Trámite hecho por fuera del adaptador (radicación propia escrita a mano): queda «enviado». No hace commit."""
    tramite = TramiteOperador(
        modo=modo,
        tipo=tipo,
        rifa_id=rifa_id,
        rifador_id=rifador_id,
        estado=EstadoTramite.ENVIADO,
        radicado=radicado,
        solicitud=datos,
        respuesta={"pendiente": True, "manual": True},
        mensaje=mensaje,
    )
    db.add(tramite)
    db.flush()
    auditoria.registrar(
        db,
        f"operador.{tipo}",
        "rifa" if rifa_id else "tramite_operador",
        rifa_id or tramite.id,
        actor,
        {"modo": modo, "manual": True, "radicado": radicado, "pendiente": True},
    )
    return tramite


def registrar_respuesta(
    db: Session,
    tramite: TramiteOperador,
    estado: EstadoTramite,
    respuesta: dict[str, Any],
    numero_autorizacion: str | None = None,
    mensaje: str | None = None,
    actor: Any | None = None,
) -> TramiteOperador:
    """Respuesta del operador registrada por el panel (A5). No hace commit."""
    tramite.estado = estado
    tramite.respuesta = {**(tramite.respuesta or {}), **respuesta, "pendiente": False}
    if numero_autorizacion:
        tramite.numero_autorizacion = numero_autorizacion
    if mensaje:
        tramite.mensaje = mensaje
    tramite.respondido_en = reloj.ahora()
    db.flush()
    auditoria.registrar(
        db,
        "operador.respuesta_registrada",
        "rifa" if tramite.rifa_id else "tramite_operador",
        tramite.rifa_id or tramite.id,
        actor,
        {
            "tramite": str(tramite.id),
            "tipo_tramite": tramite.tipo,
            "modo": tramite.modo,
            "estado": str(estado),
            "tipo": respuesta.get("tipo"),
            "radicado": tramite.radicado,
            "numero_autorizacion": numero_autorizacion,
        },
    )
    return tramite


def recibir_respuesta(
    db: Session, tramite: TramiteOperador, recibida: dict[str, Any], actor: Any | None = None
) -> TramiteOperador:
    """Ensayo: el operador simulado «respondió»; falta que el panel la registre. No hace commit."""
    tramite.respuesta = {**(tramite.respuesta or {}), "recibida": recibida}
    db.flush()
    auditoria.registrar(
        db,
        "operador.respuesta_recibida",
        "rifa" if tramite.rifa_id else "tramite_operador",
        tramite.rifa_id or tramite.id,
        actor,
        {"tramite": str(tramite.id), "modo": tramite.modo, "simulada": True, **recibida},
    )
    return tramite


def tramites_de_radicacion(db: Session, rifa_ids: list[uuid.UUID]) -> dict[uuid.UUID, TramiteOperador]:
    """El último trámite «radicar_rifa» que no falló, por rifa (una consulta)."""
    if not rifa_ids:
        return {}
    salida: dict[uuid.UUID, TramiteOperador] = {}
    for t in db.scalars(
        select(TramiteOperador)
        .where(
            TramiteOperador.rifa_id.in_(rifa_ids),
            TramiteOperador.tipo == "radicar_rifa",
            TramiteOperador.estado != EstadoTramite.FALLIDO,
        )
        .order_by(TramiteOperador.creado_en, TramiteOperador.id)
    ):
        if t.rifa_id is not None:
            salida[t.rifa_id] = t
    return salida
