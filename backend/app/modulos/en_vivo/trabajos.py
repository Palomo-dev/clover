"""Lo que el en vivo hace solo: avisa lo programado, cierra lo que se quedó abierto y guarda o borra grabaciones."""

import uuid
from datetime import timedelta
from typing import Any

import structlog
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.en_vivo import comun, estudio, multitud, servicio, vistas
from app.modulos.en_vivo.modelos import SALIO, EnVivo, EstadoVivo, Fin
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.transparencia.adaptadores import ErrorAdaptador
from app.trabajos import sigue

log = structlog.get_logger("clover.en_vivo")
ESPERA_GRABACION = timedelta(hours=6)
RIFA_ABIERTA = (EstadoRifa.EN_VENTA, EstadoRifa.VENTAS_CERRADAS)


def _ids(db: Session, *condiciones: Any) -> list[uuid.UUID]:
    # En cualquier orden: si se acaba el turno a la mitad, no son siempre los mismos los que quedan sin mirar.
    ids = list(db.scalars(select(EnVivo.id).where(*condiciones).order_by(func.random())))
    db.commit()
    return ids


def _bloquear(db: Session, ev_id: uuid.UUID, estado: EstadoVivo) -> EnVivo | None:
    """El en vivo, solo si sigue en ese estado y nadie más lo está cambiando."""
    # `key_share`: guardar un comentario o un me gusta no lo ocupa; con mucha gente siempre hay alguno a medias.
    ev = db.scalar(
        select(EnVivo)
        .where(EnVivo.id == ev_id)
        .with_for_update(skip_locked=True, key_share=True)
        .execution_options(populate_existing=True)
    )
    if ev is not None and ev.estado == estado:
        return ev
    db.rollback()
    return None


def vigilar(db: Session) -> int:
    multitud.borrar_presencias_viejas(db)
    # Primero lo cortado que siguió prendido.
    return _apagar_lo_que_falto(db) + _programados(db) + _pruebas_abandonadas(db) + _al_aire(db)


def _programados(db: Session) -> int:
    ahora, hechos = reloj.ahora(), 0
    antes = timedelta(minutes=comun.parametro(db, "vivo_minutos_aviso"))
    for ev_id in _ids(db, EnVivo.estado == EstadoVivo.PROGRAMADO, EnVivo.programado_para <= ahora + antes):
        ev = _bloquear(db, ev_id, EstadoVivo.PROGRAMADO)
        if ev is None or ev.programado_para is None:
            continue
        rifa = db.get_one(Rifa, ev.rifa_id)
        if ev.programado_para < ahora - servicio.GRACIA_PROGRAMADO or rifa.estado != EstadoRifa.EN_VENTA:
            ev.estado = EstadoVivo.CANCELADO  # nunca salió
            servicio._anotar(db, "no_salio", rifa, None)
            hechos += 1
        elif ev.programado_para > ahora:
            servicio._difundir(db, "en_vivo_pronto", ev, f"{ev.id}:{int(ev.programado_para.timestamp())}")
        db.commit()
    return hechos


def _pruebas_abandonadas(db: Session) -> int:
    """Abrió la prueba y se fue: la sala no se queda prendida. Lo programado sigue programado."""
    ahora, hechos = reloj.ahora(), 0
    volver = timedelta(seconds=comun.parametro(db, "vivo_segundos_volver"))
    for ev_id in _ids(db, EnVivo.estado == EstadoVivo.EN_PRUEBA):
        ev = _bloquear(db, ev_id, EstadoVivo.EN_PRUEBA)
        if ev is None:
            continue
        ultima = ev.senal_en or ev.prueba_en or ev.creado_en
        if ultima > ahora - volver and (ev.prueba_en or ultima) > ahora - servicio.PRUEBA_MAXIMA:
            db.commit()
            continue
        datos = dict(ev.estudio)
        sigue = ev.programado_para is not None and ev.programado_para > ahora - servicio.GRACIA_PROGRAMADO
        servicio._cambiar(ev, EstadoVivo.PROGRAMADO if sigue else EstadoVivo.CANCELADO)
        ev.estudio, ev.prueba_en = {}, None
        db.commit()
        servicio._cerrar_afuera(datos)
        hechos += 1
    return hechos


def _al_aire(db: Session) -> int:
    hechos = 0
    volver = timedelta(seconds=comun.parametro(db, "vivo_segundos_volver"))
    maximo = timedelta(minutes=comun.parametro(db, "vivo_minutos_maximo"))
    for ev_id in _ids(db, EnVivo.estado == EstadoVivo.EN_VIVO):
        servicio.mirar_video(db, ev_id)
        ev = _bloquear(db, ev_id, EstadoVivo.EN_VIVO)
        if ev is None:
            continue
        ahora = reloj.ahora()
        rifa = db.get_one(Rifa, ev.rifa_id)
        inicio = ev.inicio_en or ahora
        motivo = None
        if (ev.senal_en or inicio) <= ahora - volver:
            motivo = Fin.SIN_SENAL
        elif inicio <= ahora - maximo:
            motivo = Fin.TIEMPO
        elif rifa.estado not in RIFA_ABIERTA:
            motivo = Fin.RIFA
        ev.pico = max(ev.pico, multitud.conectados(db, ev))
        multitud.cuadrar_me_gusta(db, ev)
        if motivo is not None:
            servicio.cerrar(db, ev, rifa, motivo, None)
            hechos += 1
        db.commit()
        if not sigue():
            break
    return hechos


def _apagar_lo_que_falto(db: Session) -> int:
    """Terminó, pero el servicio de video no respondió al apagarlo. Si lo cortó Clover, también quita los enlaces."""
    hechos = 0
    limite = reloj.ahora() - timedelta(days=1)
    for ev_id in _ids(db, EnVivo.estado.in_(SALIO), EnVivo.fin_en > limite, ~EnVivo.estudio.has_key("cerrado")):
        ev = db.get_one(EnVivo, ev_id, populate_existing=True)
        datos, cortado = dict(ev.estudio), ev.estado == EstadoVivo.CORTADO
        db.commit()
        if servicio._cerrar_afuera(datos, cortado):
            servicio._anotar_cerrado(db, ev_id, datos)
            hechos += 1
        if not sigue():
            break
    return hechos


def pulsos(db: Session) -> int:
    """Deja el pulso al lado del video propio aunque nadie se lo pida a la API. Un minuto más al terminar, para que se
    alcance a ver que terminó."""
    al_aire = EnVivo.estado == EstadoVivo.EN_VIVO
    recien = and_(EnVivo.estado == EstadoVivo.TERMINADO, EnVivo.fin_en > reloj.ahora() - timedelta(minutes=1))
    return sum(vistas.dejar_pulso(db, i) for i in _ids(db, or_(al_aire, recien), EnVivo.estudio.has_key("propio")))


def guardar_grabaciones(db: Session) -> int:
    hechos = 0
    procesando = EnVivo.grabacion["estado"].as_string() == "procesando"
    for ev_id in _ids(db, EnVivo.estado.in_(SALIO), procesando):
        ev = db.get_one(EnVivo, ev_id, populate_existing=True)
        datos, termino = dict(ev.estudio), ev.fin_en or ev.creado_en
        por_cortar = ev.estado == EstadoVivo.CORTADO and not datos.get("cerrado")
        db.commit()
        if por_cortar and termino > reloj.ahora() - ESPERA_GRABACION:
            continue  # el enlace de ahora es el que se va a quitar
        try:
            g = estudio.actual().grabacion(datos)
        except ErrorAdaptador as e:
            log.warning("en_vivo_fallo", donde="grabacion", motivo=str(e))
            continue
        if g is None or (not g and estudio.actual().es_real and termino > reloj.ahora() - timedelta(minutes=15)):
            if termino > reloj.ahora() - ESPERA_GRABACION:
                continue
            g = {}
        ev = db.get_one(EnVivo, ev_id, with_for_update=True, populate_existing=True)
        ev.grabacion = {**(ev.grabacion or {}), **({"estado": "lista", **g} if g else {"estado": "sin_grabacion"})}
        db.commit()
        hechos += 1
    return hechos + _borrar_vencidas(db)


def _borrar_vencidas(db: Session) -> int:
    hechos = 0
    lista = EnVivo.grabacion["estado"].as_string() == "lista"
    for ev_id in _ids(db, lista, EnVivo.grabacion_hasta < reloj.hoy_bogota()):
        ev = db.get_one(EnVivo, ev_id, populate_existing=True)
        archivos = list((ev.grabacion or {}).get("archivos") or [])
        db.commit()
        try:
            estudio.actual().borrar(archivos)
        except ErrorAdaptador as e:
            log.warning("en_vivo_fallo", donde="borrar", motivo=str(e))
            continue
        ev.grabacion = {"estado": "borrada"}
        db.commit()
        hechos += 1
    return hechos
