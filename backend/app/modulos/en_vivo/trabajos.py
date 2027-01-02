"""Lo que el en vivo hace solo: avisa lo programado, cierra lo que se quedó abierto y guarda o borra grabaciones."""

import uuid
from datetime import datetime, timedelta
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
_ESTADO = EnVivo.grabacion["estado"].as_string()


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


def _toca() -> Any:
    """A lo que no contestó se le vuelve a preguntar con calma (`_mas_tarde`)."""
    cuando = EnVivo.grabacion["mirar_en"].as_integer()
    return or_(cuando.is_(None), cuando <= int(reloj.ahora().timestamp()))


def _mas_tarde(desde: datetime) -> dict[str, int]:
    """Cada diez minutos el primer día y después cada hora: el empaque se apaga entre un en vivo y otro."""
    ahora = reloj.ahora()
    cada = timedelta(minutes=10) if desde > ahora - timedelta(days=1) else timedelta(hours=1)
    return {"mirar_en": int((ahora + cada).timestamp())}


def guardar_grabaciones(db: Session) -> int:
    hechos = 0
    buscar = or_(_ESTADO == "procesando", and_(_ESTADO == "lista", EnVivo.grabacion.has_key("falta")))
    vigente = or_(EnVivo.grabacion_hasta.is_(None), EnVivo.grabacion_hasta >= reloj.hoy_bogota())
    for ev_id in _ids(db, EnVivo.estado.in_(SALIO), buscar, vigente, _toca()):
        ev = db.get_one(EnVivo, ev_id, populate_existing=True)
        datos, termino = dict(ev.estudio), ev.fin_en or ev.creado_en
        por_cortar = ev.estado == EstadoVivo.CORTADO and not datos.get("cerrado")
        db.commit()
        pasado = termino <= reloj.ahora() - ESPERA_GRABACION
        if por_cortar and not pasado:
            continue  # el enlace de ahora es el que se va a quitar
        g: dict[str, Any] | None
        try:
            g = estudio.actual().grabacion(datos, **({"ya": True} if pasado else {}))
        except ErrorAdaptador as e:
            log.warning("en_vivo_fallo", donde="grabacion", motivo=str(e))
            g = {"falta": True}
        reciente = estudio.actual().es_real and termino > reloj.ahora() - timedelta(minutes=15)
        if (g is None and not pasado) or (reciente and not (g or {}).get("video")):
            continue
        hechos += _anotar_grabacion(db, ev_id, g or {}, termino)
        if not sigue():
            break
    return hechos + _borrar_vencidas(db)


def _dura(g: dict[str, Any]) -> int:
    return sum(int(p.get("duracion_segundos") or 0) for p in g.get("partes") or [g])


def _anotar_grabacion(db: Session, ev_id: uuid.UUID, g: dict[str, Any], termino: datetime) -> bool:
    """Que no haya contestado alguien no es que no haya grabación: lo que se sabe queda anotado y se sigue buscando."""
    ev = db.get_one(EnVivo, ev_id, with_for_update=True, populate_existing=True)
    antes = ev.grabacion or {}
    estado, falta = antes.get("estado"), bool(g.get("falta"))
    if falta:
        g = {**g, "archivos": list(dict.fromkeys([*(antes.get("archivos") or []), *(g.get("archivos") or [])]))}
    if falta and estado == "lista" and _dura(g) <= _dura(antes):  # lo mejor puede estar donde no contestaron
        nueva = antes | {k: g[k] for k in ("archivos", "falta")}
    elif g.get("video"):
        nueva = {"estado": "lista", **g}
    elif falta or estado == "lista":  # la que ya se ve no se quita
        nueva = {k: v for k, v in antes.items() if k != "falta"} | g
    else:
        nueva = {"estado": "sin_grabacion"}
    nueva = {k: v for k, v in nueva.items() if k not in ("oculta", "mirar_en")}
    if "oculta" in antes:  # lo que escogió el rifador
        nueva["oculta"] = antes["oculta"]
    ev.grabacion = nueva | (_mas_tarde(termino) if falta else {})
    db.commit()
    return bool(nueva["estado"] != estado)


def _borrar_vencidas(db: Session) -> int:
    """Desde que vence queda `vencida`: no se sirve. `borrada`, solo cuando de verdad se borró todo."""
    hechos = 0
    for ev_id in _ids(
        db, _ESTADO.in_(("lista", "procesando", "vencida")), EnVivo.grabacion_hasta < reloj.hoy_bogota(), _toca()
    ):
        ev = db.get_one(EnVivo, ev_id, with_for_update=True, populate_existing=True)
        antes = ev.grabacion or {}
        archivos = list(antes.get("archivos") or [])
        if antes.get("estado") != "vencida":  # las propias, aunque no se hubieran alcanzado a anotar
            propias = [f"{estudio.PROPIA}{x}" for x in ev.estudio.get("propias") or []]
            archivos += [x for x in propias if x not in archivos]
        ev.grabacion = {"estado": "vencida", "archivos": archivos}
        db.commit()
        quedan = estudio.actual().borrar(archivos)
        ev = db.get_one(EnVivo, ev_id, with_for_update=True, populate_existing=True)
        vencio = ev.fin_en or ev.creado_en
        ev.grabacion = (
            {"estado": "vencida", "archivos": quedan, **_mas_tarde(vencio)} if quedan else {"estado": "borrada"}
        )
        db.commit()
        hechos += not quedan
        if not sigue():
            break
    return hechos
