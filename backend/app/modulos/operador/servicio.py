"""Contrato público de la capa de operador.

    modo_actual() -> str                                   # el modo del entorno (para rifas nuevas)
    tramitar(db, modo, tipo, datos, rifa_id=None, rifador_id=None, actor=None) -> (TramiteOperador, RespuestaOperador)

    tramitar_si_hay(...) -> RespuestaOperador | None
        # igual a tramitar, pero en modo «sin_operador» no hace nada y devuelve None (rifas «Verificadas por Clover»)

    tramitar_o_insistir(...) -> TramiteOperador | None     # para lo que ya pasó y no se puede devolver (el resultado)
        # si el operador no responde, el trámite queda «fallido» con próxima fecha y el trabajo `insistir` lo repite;
        # cuando por fin lo recibe, publica `operador.recibido`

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
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.config import ModoOperador, obtener_settings
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.auditoria import servicio as auditoria
from app.modulos.operador.adaptadores import RespuestaOperador, operador_para
from app.modulos.operador.modelos import EstadoTramite, TramiteOperador

registro = logging.getLogger("clover.operador")

# Después de la última espera se sigue insistiendo cada 12 horas: es un reporte obligatorio.
ESPERAS = tuple(timedelta(minutes=m) for m in (1, 5, 15, 60, 240, 720))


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
    tramite = TramiteOperador(modo=modo, tipo=tipo, rifa_id=rifa_id, rifador_id=rifador_id, solicitud=datos)
    _anotar_respuesta(db, tramite, respuesta, actor)
    return tramite, respuesta


def _anotar_respuesta(db: Session, tramite: TramiteOperador, respuesta: RespuestaOperador, actor: Any | None) -> None:
    if respuesta.pendiente:
        tramite.estado = EstadoTramite.ENVIADO
    else:
        tramite.estado = EstadoTramite.APROBADO if respuesta.aprobado else EstadoTramite.RECHAZADO
    tramite.radicado = respuesta.radicado
    tramite.numero_autorizacion = respuesta.numero_autorizacion
    tramite.respuesta = {
        "datos": respuesta.datos,
        "aprobado": respuesta.aprobado,
        "pendiente": respuesta.pendiente,
    }
    tramite.mensaje = respuesta.mensaje
    tramite.respondido_en = None if respuesta.pendiente else reloj.ahora()
    tramite.proximo_en = None
    db.add(tramite)
    db.flush()
    auditoria.registrar(
        db,
        f"operador.{tramite.tipo}",
        "rifa" if tramite.rifa_id else "tramite_operador",
        tramite.rifa_id or tramite.id,
        actor,
        {
            "modo": tramite.modo,
            "aprobado": respuesta.aprobado,
            "radicado": respuesta.radicado,
            "numero_autorizacion": respuesta.numero_autorizacion,
        },
    )


def _enviar(db: Session, tramite: TramiteOperador, actor: Any | None) -> bool:
    """Un intento. Si no hay respuesta, el trámite queda «fallido» con la fecha del siguiente. No hace commit."""
    adaptador = operador_para(tramite.modo, obtener_settings().operador_simulado_escenario)
    tramite.intentos = (tramite.intentos or 0) + 1
    try:
        respuesta: RespuestaOperador = getattr(adaptador, tramite.tipo)(tramite.solicitud)
    except Exception as e:  # también un corte de red: lo que se reporta ya pasó y no se puede perder
        codigo = getattr(e, "codigo", None) or type(e).__name__
        registro.warning("El operador no respondió «%s» (intento %s): %s", tramite.tipo, tramite.intentos, codigo)
        tramite.estado = EstadoTramite.FALLIDO
        tramite.respuesta = {"codigo": codigo}
        tramite.mensaje = getattr(e, "mensaje", None) or "El operador no respondió."
        tramite.proximo_en = reloj.ahora() + ESPERAS[min(tramite.intentos, len(ESPERAS)) - 1]
        db.add(tramite)
        db.flush()
        if tramite.intentos == len(ESPERAS):  # cerca de cinco horas y media: que lo mire una persona
            registro.error("El operador lleva %s intentos sin responder «%s».", tramite.intentos, tramite.tipo)
            auditoria.registrar(
                db,
                "operador.no_responde",
                "rifa" if tramite.rifa_id else "tramite_operador",
                tramite.rifa_id or tramite.id,
                actor,
                {"tramite": str(tramite.id), "tipo_tramite": tramite.tipo, "codigo": codigo},
            )
        return False
    _anotar_respuesta(db, tramite, respuesta, actor)
    return True


def tramitar_o_insistir(
    db: Session,
    modo: str,
    tipo: str,
    datos: dict[str, Any],
    rifa_id: uuid.UUID,
    rifador_id: uuid.UUID | None = None,
    actor: Any | None = None,
) -> TramiteOperador | None:
    """Reporta algo que ya pasó. Nunca lanza porque el operador falle: mira `estado`. `datos["referencia"]` es la misma
    en todos los intentos, para que el operador reconozca uno repetido. Sin operador devuelve None. No hace commit.

    Lo que quedara esperando de la misma rifa y el mismo intento ya no sale: lo nuevo lo reemplaza."""
    if modo == ModoOperador.SIN_OPERADOR:
        return None
    for viejo in db.scalars(
        select(TramiteOperador)
        .where(
            TramiteOperador.rifa_id == rifa_id,
            TramiteOperador.tipo == tipo,
            TramiteOperador.proximo_en.is_not(None),
            TramiteOperador.solicitud["intento"] == func.to_jsonb(datos.get("intento")),
        )
        .with_for_update()
    ):
        viejo.proximo_en = None
        viejo.respuesta = {**(viejo.respuesta or {}), "reemplazado_por": datos["referencia"]}
    tramite = TramiteOperador(modo=modo, tipo=tipo, rifa_id=rifa_id, rifador_id=rifador_id, solicitud=datos)
    _enviar(db, tramite, actor)
    return tramite


def insistir(db: Session) -> int:
    """Trabajo: repite lo que el operador no respondió y ya cumplió su espera. Devuelve cuántos recibió."""
    from app.trabajos import sigue

    recibidos = 0
    while True:
        tramite = db.scalar(
            select(TramiteOperador)
            .where(TramiteOperador.proximo_en <= reloj.ahora())
            .order_by(TramiteOperador.creado_en, TramiteOperador.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if tramite is not None and _enviar(db, tramite, None):
            recibidos += 1
            eventos.publicar(
                db,
                "operador.recibido",
                {"tipo": tramite.tipo, "rifa_id": str(tramite.rifa_id), "radicado": tramite.radicado},
            )
        db.commit()
        if tramite is None or not sigue():
            return recibidos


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
