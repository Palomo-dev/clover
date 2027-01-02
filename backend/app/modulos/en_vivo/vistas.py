"""Lo que ve cada quien: la página que se comparte, el rifador y el panel."""

import threading
import time
import uuid
from dataclasses import dataclass
from datetime import timedelta
from typing import Any, NamedTuple

import structlog
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import NoEncontrado
from app.core.memoria import Memoria
from app.modulos.acceso.asignaciones import persona
from app.modulos.acceso.modelos import Usuario
from app.modulos.en_vivo import comun, estudio, multitud, servicio
from app.modulos.en_vivo.modelos import (
    SALIO,
    Callado,
    Comentario,
    EnVivo,
    EstadoReporte,
    EstadoVivo,
    MeGusta,
    Recordatorio,
    Reporte,
)
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido import tarjetas
from app.modulos.social_contenido.modelos import Seguimiento
from app.modulos.transparencia.adaptadores import ErrorAdaptador

log = structlog.get_logger("clover.en_vivo")
COMENTARIOS = 50
RECIEN = timedelta(days=1)
PULSO_SEGUNDOS = 1.5  # a cuánta gente mirando le sirve la misma respuesta
PULSO_VIEJO = 10.0  # mientras uno arma el siguiente, los demás reciben el anterior si no pasa de esto
PAGINA_SEGUNDOS = 5
DE_LA_CASA = timedelta(seconds=60)  # en este rato, lo del rifador y lo de Clover no lo tapa nadie
CAMPOS_RIFA = (
    "codigo",
    "nombre_premio",
    "foto_url",
    "precio_boleto",
    "precio_boleto_texto",
    "compra_minima",
    "disponibles",
    "vendidos",
    "porcentaje_vendido",
    "fecha_sorteo",
    "fecha_sorteo_texto",
    "en_venta",
    "estado",
)
CAMPOS_RIFADOR = ("codigo", "nombre", "verificado", "foto_url")


class _Pulso(NamedTuple):
    hasta: float
    version: int  # la de la base al empezar a armarlo (`multitud.cambio`)
    datos: dict[str, Any]


_pulsos: dict[uuid.UUID, _Pulso] = {}
_armando: dict[uuid.UUID, threading.Lock] = {}
_entregando: set[uuid.UUID] = set()
_candado = threading.Lock()
_paginas: Memoria[dict[str, Any]] = Memoria(maximo=300, segundos=PAGINA_SEGUNDOS)


def _iso(d: Any) -> str | None:
    local = reloj.en_zona(d)
    return local.isoformat() if local else None


def _rifa(db: Session, rifa: Rifa) -> dict[str, Any]:
    todo = tarjetas.rifas(db, [rifa])[rifa.id]
    return {k: todo[k] for k in CAMPOS_RIFA}


def _rifador(db: Session, uid: uuid.UUID) -> dict[str, Any]:
    todo = tarjetas.rifadores(db, {uid}).get(uid, {})
    return {k: todo.get(k) for k in CAMPOS_RIFADOR}


def comentarios(
    db: Session, ev: EnVivo, limite: int = COMENTARIOS, quitados: bool = False, antes: int | None = None
) -> list[dict[str, Any]]:
    """Los últimos, del más viejo al más nuevo. De quien compra solo sale el alias. `antes`: los anteriores a ese."""
    q = select(Comentario).where(Comentario.en_vivo_id == ev.id)
    if not quitados:
        q = q.where(Comentario.quitado_en.is_(None))
    if antes is not None:
        q = q.where(Comentario.id < antes)
    return _vestir(db, ev, list(db.scalars(q.order_by(Comentario.id.desc()).limit(limite)))[::-1], quitados)


def _del_pulso(db: Session, ev: EnVivo) -> list[Comentario]:
    """Los últimos que caben. Con mucha gente pasan de largo en segundos: el fijado, lo que acaban de decir el rifador y
    Clover, y la pregunta que respondieron, siempre van. Lo de una persona callada no sale, aunque
    haya quedado guardado."""
    callada = exists().where(Callado.en_vivo_id == ev.id, Callado.usuario_id == Comentario.autor_id)
    visibles = select(Comentario).where(
        Comentario.en_vivo_id == ev.id,
        Comentario.quitado_en.is_(None),
        or_(Comentario.del_rifador, Comentario.de_clover, ~callada),
    )
    ultimos = list(db.scalars(visibles.order_by(Comentario.id.desc()).limit(COMENTARIOS)))
    fijos: dict[int, Comentario] = {}
    if len(ultimos) == COMENTARIOS:
        casa = visibles.where(
            or_(Comentario.del_rifador, Comentario.de_clover), Comentario.en > reloj.ahora() - DE_LA_CASA
        )
        fijos = {c.id: c for c in db.scalars(casa.order_by(Comentario.id.desc()).limit(10))}
    faltan = {c.responde_a for c in fijos.values() if c.responde_a} | ({ev.fijado_id} if ev.fijado_id else set())
    if faltan:
        fijos |= {c.id: c for c in db.scalars(visibles.where(Comentario.id.in_(faltan)))}
    campo = COMENTARIOS - len(fijos)
    demas = [c for c in ultimos if c.id not in fijos][:campo]
    return sorted([*demas, *fijos.values()], key=lambda c: c.id)


def _vestir(db: Session, ev: EnVivo, filas: list[Comentario], quitados: bool = False) -> list[dict[str, Any]]:
    rifador = _rifador(db, ev.rifador_id)
    fichas = proveedores.obtener("relaciones").fichas(
        db, {c.autor_id for c in filas if not (c.del_rifador or c.de_clover)}
    )
    salida = []
    for c in filas:
        if c.del_rifador:
            quien = {"autor": "rifador", "alias": rifador["nombre"], "foto_url": rifador["foto_url"]}
        elif c.de_clover:
            quien = {"autor": "clover", "alias": "Clover", "foto_url": None}
        else:
            ficha = fichas.get(c.autor_id, {})
            quien = {
                "autor": "comprador",
                "alias": ficha.get("alias", "comprador"),
                "foto_url": ficha.get("foto_url"),
            }
        salida.append(
            {
                "id": c.id,
                **quien,
                "texto": c.texto,
                "responde_a": c.responde_a,
                "en": _iso(c.en),
                **({"quitado": c.quitado_en is not None} if quitados else {}),
            }
        )
    return salida


def contenido_del_pulso(db: Session, ev: EnVivo, bajar: bool = True) -> dict[str, Any]:
    """Todo lo que dice el pulso, sin nada de quien mira. Lo usa la ruta, y sirve igual para dejarlo escrito en un
    archivo que reparta la red. Lo llama uno solo cada dos segundos: aquí también se ajusta la muestra."""
    if ev.estado != EstadoVivo.EN_VIVO:
        return {"en_vivo": False, "estado": ev.estado if ev.estado in SALIO else "nada", "comentarios": []}
    gente, uno_de, me_gusta = multitud.medir(db, ev, bajar)
    rifa = db.get_one(Rifa, ev.rifa_id, populate_existing=True)
    vendidos, disponibles = tarjetas.conteos(db, [rifa]).get(ev.rifa_id, (0, 0))
    return {
        "en_vivo": True,
        "estado": "reconectando" if servicio.reconectando(ev) else ev.estado,
        "inicio": _iso(ev.inicio_en),
        **estudio.para_ver(ev.estudio),
        "conectados": gente,
        "presencia": {"uno_de": uno_de},
        "cada_ms": multitud.cada_ms(gente),
        "me_gusta": me_gusta,
        "vendidos": vendidos,
        "disponibles": disponibles,
        "en_venta": rifa.estado == EstadoRifa.EN_VENTA
        and (rifa.cierre_ventas_en is None or rifa.cierre_ventas_en > reloj.ahora()),
        "fijado": ev.fijado_id,
        "comentarios": _vestir(db, ev, _del_pulso(db, ev)),
    }


def pulso(db: Session, codigo: str) -> dict[str, Any]:
    """Lo que cambia mientras está en vivo, igual para todos: la red de entrega lo guarda 2 segundos y este proceso
    otro rato, así que cien mil personas mirando le cuestan a la base lo mismo que una. Lo de la memoria solo sirve si
    nadie ha quitado nada desde que se armó, en esta copia de la API o en otra: eso se pregunta siempre."""
    vivo = multitud.version_al_aire(db, codigo)
    version = vivo[1] if vivo else 0
    if vivo and (listo := _vigente(vivo[0], version)) and listo.hasta > time.monotonic():
        return listo.datos
    rifa = tarjetas.rifa_publica(db, codigo)
    ev = db.scalar(select(EnVivo).where(EnVivo.rifa_id == rifa.id, EnVivo.estado == EstadoVivo.EN_VIVO))
    if ev is None:
        ultimo = servicio.ultimo_que_salio(db, rifa.id)
        if ultimo is None or (ultimo.fin_en and ultimo.fin_en < reloj.ahora() - RECIEN):
            # «El en vivo terminó» es noticia ese día; después queda la grabación
            return {"en_vivo": False, "estado": "nada", "comentarios": []}
        return contenido_del_pulso(db, ultimo)
    guardado = _vigente(ev.id, version)
    with _candado:
        turno = _armando.setdefault(ev.id, threading.Lock())
    if not turno.acquire(blocking=guardado is None or guardado.hasta < time.monotonic() - PULSO_VIEJO):
        return guardado.datos  # type: ignore[union-attr]  # otro ya arma el siguiente
    try:
        return _renovar(db, ev, version)
    finally:
        turno.release()


def _vigente(ev_id: uuid.UUID, version: int) -> _Pulso | None:
    with _candado:
        guardado = _pulsos.get(ev_id)
    return guardado if guardado and guardado.version >= version else None


def _renovar(db: Session, ev: EnVivo, version: int) -> dict[str, Any]:
    guardado = _vigente(ev.id, version)
    if guardado and guardado.hasta > time.monotonic():  # lo armó otro mientras este esperaba
        return guardado.datos
    armado, version, datos = _armar(db, ev)
    ahora = time.monotonic()
    with _candado:
        for viejo in [k for k, v in _pulsos.items() if v.hasta < ahora - 60]:
            del _pulsos[viejo]
            _armando.pop(viejo, None)
        _pulsos[ev.id] = _Pulso(ahora + PULSO_SEGUNDOS, version, datos)
        if ev.estudio.get("propio") and ev.id not in _entregando:
            _entregando.add(ev.id)
            threading.Thread(target=_entregar, args=(ev.id, dict(ev.estudio), datos, armado), daemon=True).start()
    return datos


def _armar(db: Session, ev: EnVivo, bajar: bool = True) -> tuple[float, int, dict[str, Any]]:
    """(a qué hora, con qué versión, el pulso). Si quitan un comentario mientras se arma, se arma otra vez: lo que sale
    de aquí lo guarda la red y lo ve toda la gente."""
    for intento in range(4):
        if intento:
            db.refresh(ev)
        armado, version = time.time(), multitud.version(db, ev.id)
        datos = contenido_del_pulso(db, ev, bajar)
        if multitud.version(db, ev.id) == version:
            break
    return armado, version, datos


def _entregar(ev_id: uuid.UUID, de_estudio: dict[str, Any], contenido: dict[str, Any], armado: float) -> bool:
    """El mismo pulso, al lado del video propio. Aparte, para que quien lo pidió no espere al empaque. Lo mandan varios
    procesos: con la hora en que se empezó a armar, el empaque bota el que llegue tarde."""
    try:
        return bool(estudio.actual().pulso(de_estudio, {**contenido, "armado_ms": int(armado * 1000)}))
    except ErrorAdaptador as e:
        log.warning("en_vivo_fallo", donde="pulso", motivo=str(e))
        return False
    finally:
        with _candado:
            _entregando.discard(ev_id)


def dejar_pulso(db: Session, ev_id: uuid.UUID) -> bool:
    """Lo llama el proceso de los trabajos: no baja la muestra (`multitud.medir`)."""
    ev = db.get_one(EnVivo, ev_id, populate_existing=True)
    armado, _, contenido = _armar(db, ev, bajar=False)
    de_estudio = dict(ev.estudio)
    db.commit()  # nada queda ocupado mientras el empaque responde
    return _entregar(ev_id, de_estudio, contenido, armado)


def _estado_grabacion(ev: EnVivo) -> str | None:
    """Lo vencido se dice borrado desde ese mismo día, aunque el trabajo no haya pasado o no haya podido."""
    estado = (ev.grabacion or {}).get("estado")
    vencida = ev.grabacion_hasta is not None and ev.grabacion_hasta < reloj.hoy_bogota()
    return "borrada" if estado == "vencida" or (vencida and estado in ("lista", "procesando")) else estado


def _grabacion(ev: EnVivo | None) -> dict[str, Any] | None:
    g = ev.grabacion if ev else None
    if ev is None or not g:
        return None
    estado = _estado_grabacion(ev)
    video = g.get("video") if estado == "lista" else None
    una = {"video": video, "duracion_segundos": g.get("duracion_segundos")}
    return {
        "estado": estado,
        "video": video,
        # Todo lo que quedó, en orden. `video` es solo una: la más larga.
        "partes": (g.get("partes") or [una]) if video else [],
        "visible": not g.get("oculta"),
        "duracion_segundos": g.get("duracion_segundos"),
        "fecha": _iso(ev.inicio_en),
        "hasta": ev.grabacion_hasta.isoformat() if ev.grabacion_hasta else None,
    }


def pagina(db: Session, codigo: str, visor: Usuario | None) -> dict[str, Any]:
    """La página que se comparte: antes, en vivo y después, con el mismo enlace."""
    rifa = tarjetas.rifa_publica(db, codigo)
    ev = servicio.abierto(db, rifa.id)
    return {**_de_todos(db, rifa, ev), "mio": _mio(db, _armar_de_quien(db, rifa, ev), visor.id) if visor else None}


def _de_todos(db: Session, rifa: Rifa, ev: EnVivo | None) -> dict[str, Any]:
    programado = ev if ev and ev.programado_para and ev.estado != EstadoVivo.EN_VIVO else None
    grabacion = _grabacion(servicio.ultimo_que_salio(db, rifa.id, EstadoVivo.TERMINADO))
    return {
        "rifa": _rifa(db, rifa),
        "rifador": _rifador(db, rifa.rifador_id),
        "programado_para": _iso(programado.programado_para) if programado else None,
        "anterior": grabacion if grabacion and grabacion["video"] and grabacion["visible"] else None,
        "ahora": pulso(db, rifa.codigo),
        "motivos_reporte": [{"codigo": k, "texto": v} for k, v in comun.REPORTES.items()],
    }


def _mio(db: Session, rifa: "_DeQuien", visor_id: uuid.UUID) -> dict[str, bool]:
    """Todo en una sola consulta: con mucha gente la piden todos los que entran con cuenta."""
    sigue, gusta, recordar, callado = db.execute(
        select(
            exists().where(Seguimiento.seguidor_id == visor_id, Seguimiento.seguido_id == rifa.rifador_id),
            exists().where(MeGusta.en_vivo_id == rifa.vivo, MeGusta.usuario_id == visor_id),
            exists().where(Recordatorio.en_vivo_id == rifa.programado, Recordatorio.usuario_id == visor_id),
            exists().where(Callado.en_vivo_id == rifa.vivo, Callado.usuario_id == visor_id),
        )
    ).one()
    return {
        "sigue": sigue,
        "me_gusta": gusta,
        "recordar": recordar,
        "puede_comentar": not callado,
        "es_mio": visor_id == rifa.rifador_id,
    }


@dataclass(frozen=True)
class _DeQuien:
    """De qué rifa y de qué en vivo se habla. Es igual para todos; nada de quien mira."""

    id: uuid.UUID
    codigo: str
    rifador_id: uuid.UUID
    en_venta: bool
    vivo: uuid.UUID | None
    programado: uuid.UUID | None
    uno_de: int


_de_quien: Memoria[_DeQuien] = Memoria(maximo=300, segundos=2)


def _armar_de_quien(db: Session, rifa: Rifa, ev: EnVivo | None) -> _DeQuien:
    vivo = ev if ev and ev.estado == EstadoVivo.EN_VIVO else None
    return _DeQuien(
        id=rifa.id,
        codigo=rifa.codigo,
        rifador_id=rifa.rifador_id,
        en_venta=rifa.estado == EstadoRifa.EN_VENTA,
        vivo=vivo.id if vivo else None,
        programado=ev.id if ev and ev.programado_para and not vivo else None,
        uno_de=multitud.uno_de(db, vivo.id) if vivo else 1,
    )


def publica(db: Session, codigo: str) -> dict[str, Any]:
    """La misma página, sin nada de quien mira y con la ficha de la rifa: una sola respuesta para toda la gente."""

    def armar() -> dict[str, Any]:
        from app.modulos.rifas import catalogo_publico
        from app.modulos.rifas.rutas_publicas import FichaSalida

        rifa = tarjetas.rifa_publica(db, codigo)
        ficha = FichaSalida.model_validate({**catalogo_publico.ficha(db, rifa.codigo), "oculto": None})
        return {**_de_todos(db, rifa, servicio.abierto(db, rifa.id)), "ficha": ficha.model_dump(mode="json")}

    return _paginas.dar(codigo.strip().upper(), armar)


def publica_en_memoria(codigo: str) -> dict[str, Any] | None:
    return _paginas.si_hay(codigo.strip().upper())


def mio(db: Session, codigo: str, visor: Usuario) -> dict[str, bool]:
    """Lo de quien mira. `oculta`: por su autoexclusión no se le muestra la ficha de la rifa."""
    from app.modulos.rifas import catalogo_publico

    def armar() -> _DeQuien:
        r = tarjetas.rifa_publica(db, codigo)
        return _armar_de_quien(db, r, servicio.abierto(db, r.id))

    rifa = _de_quien.dar(codigo.strip().upper(), armar)
    oculto = proveedores.obtener("juego_responsable").bloqueo(db, visor)
    oculta = bool(oculto and oculto["motivo"] == "autoexclusion") and not catalogo_publico.tiene_boleto(
        db, rifa.codigo, visor
    )
    # Como al abrir la ficha, de ahí aprende Descubrir. Con mucha gente no: son ocho órdenes más a la base por persona.
    if rifa.en_venta and not oculta and rifa.uno_de == 1:
        eventos.publicar(db, "rifa.abierta", {"usuario_id": str(visor.id), "rifa_id": str(rifa.id)})
    salida = {**_mio(db, rifa, visor.id), "oculta": oculta}
    db.commit()
    return salida


def lista(db: Session, visor: Usuario | None = None, limite: int = 20) -> dict[str, Any]:
    """Quién está en vivo ahora y lo que viene. Con sesión, de lo que viene dice si ya pidió que se lo recuerden."""
    filas = db.execute(
        select(EnVivo, Rifa)
        .join(Rifa, Rifa.id == EnVivo.rifa_id)
        .where(EnVivo.estado.in_((EstadoVivo.EN_VIVO, EstadoVivo.PROGRAMADO)), Rifa.estado == EstadoRifa.EN_VENTA)
        .order_by(EnVivo.estado, EnVivo.programado_para, EnVivo.inicio_en)
        .limit(limite * 2)
    ).all()
    rifas = tarjetas.rifas(db, [r for _, r in filas])
    rifadores = tarjetas.rifadores(db, {r.rifador_id for _, r in filas})
    pedidos = set(
        db.scalars(
            select(Recordatorio.en_vivo_id).where(
                Recordatorio.usuario_id == visor.id, Recordatorio.en_vivo_id.in_([ev.id for ev, _ in filas])
            )
        )
        if visor
        else ()
    )
    ahora, proximos = [], []
    for ev, r in filas:
        base = {
            "rifa": {k: rifas[r.id][k] for k in ("codigo", "nombre_premio", "foto_url")},
            "rifador": {k: rifadores.get(r.rifador_id, {}).get(k) for k in CAMPOS_RIFADOR},
        }
        if ev.estado == EstadoVivo.EN_VIVO:
            ahora.append({**base, "conectados": multitud.conectados(db, ev), "inicio": _iso(ev.inicio_en)})
        elif ev.programado_para and ev.programado_para > reloj.ahora():
            mio = {"recordar": ev.id in pedidos} if visor else {}
            proximos.append({**base, "programado_para": _iso(ev.programado_para), **mio})
    ahora.sort(key=lambda x: -x["conectados"])
    return {"ahora": ahora[:limite], "proximos": proximos[:limite]}


# ---- el rifador --------------------------------------------------------------------------------------------------


def del_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    rifa = servicio.rifa_de(db, rifador, codigo)
    ev = servicio.abierto(db, rifa.id)
    causa = servicio.por_que_no(db, rifador, rifa)
    ultimo = servicio.ultimo_que_salio(db, rifa.id)
    return {
        "rifa": _rifa(db, rifa),
        "puede": causa is None,
        "por_que_no": {"codigo": causa[0], "texto": causa[1]} if causa else None,
        "estado": ("reconectando" if servicio.reconectando(ev) else ev.estado) if ev else "nada",
        "programado_para": _iso(ev.programado_para) if ev else None,
        "inicio": _iso(ev.inicio_en) if ev else None,
        "seguidores": db.scalar(
            select(func.count()).select_from(Seguimiento).where(Seguimiento.seguido_id == rifador.id)
        ),
        "minutos_maximo": comun.parametro(db, "vivo_minutos_maximo"),
        "segundos_volver": comun.parametro(db, "vivo_segundos_volver"),
        "ultimo": resumen(ultimo) if ultimo else None,
    }


def resumen(ev: EnVivo) -> dict[str, Any]:
    return {
        "estado": ev.estado,
        "inicio": _iso(ev.inicio_en),
        "fin": _iso(ev.fin_en),
        "fin_motivo": ev.fin_motivo,
        "cifras": ev.resumen,
        "grabacion": _grabacion(ev),
        "corte": {"motivo": _motivo(ev.corte_motivo), "detalle": ev.corte_detalle, "levantado": bool(ev.levantado_en)}
        if ev.estado == EstadoVivo.CORTADO
        else None,
    }


def _motivo(codigo: str | None) -> str | None:
    textos = {m["codigo"]: m["texto"] for m in comun.MOTIVOS} | comun.REPORTES
    return textos.get(codigo or "", codigo)


# ---- el panel ----------------------------------------------------------------------------------------------------


def _para_vigilar(datos: dict[str, Any]) -> tuple[str | None, str | None]:
    """El panel abre solo `video`: ahí va el camino al que le llega señal. Si al de siempre no le llega y al otro sí, se
    cambian de puesto, para que quien vigila no se quede a oscuras. A la gente no se le mueven (`estudio.para_ver`)."""
    ver = estudio.para_ver(datos)
    if ver["video_respaldo_llega"] and not ver["video_llega"]:
        return ver["video_respaldo"], ver["video"]
    return ver["video"], ver["video_respaldo"]


def _fila(db: Session, ev: EnVivo, rifa: Rifa, abiertos: int) -> dict[str, Any]:
    vivo = ev.estado == EstadoVivo.EN_VIVO
    video, respaldo = _para_vigilar(ev.estudio) if vivo else (None, None)
    return {
        "id": str(ev.id),
        "rifa": {"codigo": rifa.codigo, "nombre_premio": rifa.nombre_premio},
        "rifador": _rifador(db, ev.rifador_id),
        "estado": "reconectando" if servicio.reconectando(ev) else ev.estado,
        "programado_para": _iso(ev.programado_para),
        "inicio": _iso(ev.inicio_en),
        "fin": _iso(ev.fin_en),
        "conectados": multitud.conectados(db, ev) if vivo else 0,
        "reportes_abiertos": abiertos,
        "reporte_principal": _motivo(_mas_repetido(db, ev)) if abiertos else None,
        "recordatorios": db.scalar(select(func.count()).where(Recordatorio.en_vivo_id == ev.id)) or 0,
        "grabacion": _estado_grabacion(ev),
        "video": video,
        "video_respaldo": respaldo,
    }


def _mas_repetido(db: Session, ev: EnVivo) -> str | None:
    return db.scalar(
        select(Reporte.motivo)
        .where(Reporte.en_vivo_id == ev.id, Reporte.estado == EstadoReporte.ABIERTO)
        .group_by(Reporte.motivo)
        .order_by(func.count().desc())
        .limit(1)
    )


def panel(db: Session, filtro: str, desde: int, cuantos: int) -> tuple[list[dict[str, Any]], int]:
    grupos = {"ahora": (EstadoVivo.EN_VIVO,), "proximos": (EstadoVivo.PROGRAMADO,), "anteriores": SALIO}
    if filtro == "hoy":  # lo que sale hoy y lo que ya salió, sin lo que está al aire
        dia = reloj.hoy_bogota()
        cuando = func.date(func.timezone("America/Bogota", func.coalesce(EnVivo.inicio_en, EnVivo.programado_para)))
        donde = [EnVivo.estado.in_((EstadoVivo.PROGRAMADO, *SALIO)), cuando == dia]
    else:
        donde = [EnVivo.estado.in_(grupos[filtro])]
    abiertos = (
        select(func.count())
        .where(Reporte.en_vivo_id == EnVivo.id, Reporte.estado == EstadoReporte.ABIERTO)
        .correlate(EnVivo)
        .scalar_subquery()
    )
    orden = (
        [EnVivo.programado_para, EnVivo.inicio_en]
        if filtro in ("proximos", "hoy")
        else [abiertos.desc(), EnVivo.inicio_en.desc()]
    )
    filas = db.execute(
        select(EnVivo, Rifa, abiertos)
        .join(Rifa, Rifa.id == EnVivo.rifa_id)
        .where(*donde)
        .order_by(*orden)
        .offset(desde)
        .limit(cuantos)
    ).all()
    total = db.scalar(select(func.count()).select_from(EnVivo).where(*donde)) or 0
    return [_fila(db, ev, rifa, n) for ev, rifa, n in filas], total


def comentarios_anteriores(db: Session, ev_id: uuid.UUID, antes: int | None) -> list[dict[str, Any]]:
    """Para revisar todos los que se guardaron, no solo los que alcanzaron a salir."""
    ev = db.get(EnVivo, ev_id)
    if ev is None:
        raise NoEncontrado("No encontramos ese en vivo.", "EN_VIVO_NO_ENCONTRADO")
    return comentarios(db, ev, 100, quitados=True, antes=antes)


def uno_del_panel(db: Session, ev_id: uuid.UUID, visor: Usuario) -> dict[str, Any]:
    ev = db.get(EnVivo, ev_id)
    if ev is None or ev.estado in (EstadoVivo.EN_PRUEBA, EstadoVivo.CANCELADO):
        raise NoEncontrado("No encontramos ese en vivo.", "EN_VIVO_NO_ENCONTRADO")
    rifa = db.get_one(Rifa, ev.rifa_id)
    reportes = db.execute(
        select(Reporte, Comentario.texto)
        .outerjoin(Comentario, Comentario.id == Reporte.comentario_id)
        .where(Reporte.en_vivo_id == ev.id)
        .order_by(Reporte.en.desc())
        .limit(100)
    ).all()
    abiertos = sum(r.estado == EstadoReporte.ABIERTO for r, _ in reportes)
    contado = resumen(ev) if ev.estado in SALIO else None
    if contado and contado["corte"]:
        contado["corte"] |= {
            "por": persona(db.get(Usuario, ev.corte_por)),
            "en": _iso(ev.fin_en),
            "levantado_por": persona(db.get(Usuario, ev.levantado_por)) if ev.levantado_por else None,
            "levantado_en": _iso(ev.levantado_en),
        }
    return {
        **_fila(db, ev, rifa, abiertos),
        **({} if ev.estado == EstadoVivo.EN_VIVO else {"video": (_grabacion(ev) or {}).get("video")}),
        "resumen": contado,
        "comentarios": comentarios(db, ev, 100, quitados=True),
        "reportes": [
            {
                "id": str(r.id),
                "motivo": _motivo(r.motivo),
                "detalle": r.detalle,
                "comentario": texto,
                "comentario_id": r.comentario_id,
                "en": _iso(r.en),
                "estado": r.estado,
            }
            for r, texto in reportes
        ],
        "se_puede_cortar": ev.estado == EstadoVivo.EN_VIVO,
        # Lo revisa otra persona, no quien cortó.
        "se_puede_levantar": ev.estado == EstadoVivo.CORTADO and ev.levantado_en is None and ev.corte_por != visor.id,
    }
