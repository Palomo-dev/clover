"""Lo que ve cada quien: la página que se comparte, el rifador y el panel."""

import threading
import time
import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.errores import NoEncontrado
from app.modulos.acceso.asignaciones import persona
from app.modulos.acceso.modelos import Usuario
from app.modulos.en_vivo import comun, estudio, servicio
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
from app.modulos.social_contenido import relaciones, tarjetas
from app.modulos.social_contenido.modelos import Seguimiento

COMENTARIOS = 50
RECIEN = timedelta(days=1)
PULSO_SEGUNDOS = 1.5  # a cuánta gente mirando le sirve la misma respuesta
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

_pulsos: dict[uuid.UUID, tuple[float, dict[str, Any]]] = {}
_candado = threading.Lock()


def _iso(d: Any) -> str | None:
    local = reloj.en_zona(d)
    return local.isoformat() if local else None


def _rifa(db: Session, rifa: Rifa) -> dict[str, Any]:
    todo = tarjetas.rifas(db, [rifa])[rifa.id]
    return {k: todo[k] for k in CAMPOS_RIFA}


def _rifador(db: Session, uid: uuid.UUID) -> dict[str, Any]:
    todo = tarjetas.rifadores(db, {uid}).get(uid, {})
    return {k: todo.get(k) for k in CAMPOS_RIFADOR}


def comentarios(db: Session, ev: EnVivo, limite: int = COMENTARIOS, quitados: bool = False) -> list[dict[str, Any]]:
    """Los últimos, del más viejo al más nuevo. De quien compra solo sale el alias."""
    q = select(Comentario).where(Comentario.en_vivo_id == ev.id)
    if not quitados:
        q = q.where(Comentario.quitado_en.is_(None))
    filas = list(db.scalars(q.order_by(Comentario.id.desc()).limit(limite)))[::-1]
    if ev.fijado_id and all(c.id != ev.fijado_id for c in filas) and (f := db.get(Comentario, ev.fijado_id)):
        filas.insert(0, f)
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


def _armar_pulso(db: Session, ev: EnVivo) -> dict[str, Any]:
    gente = servicio.conectados(db, ev)
    rifa = db.get_one(Rifa, ev.rifa_id, populate_existing=True)
    vendidos, disponibles = tarjetas.conteos(db, [rifa]).get(ev.rifa_id, (0, 0))
    return {
        "en_vivo": ev.estado == EstadoVivo.EN_VIVO,
        "estado": "reconectando" if servicio.reconectando(ev) else ev.estado,
        "inicio": _iso(ev.inicio_en),
        "video": estudio.actual().video(ev.estudio) if ev.estado == EstadoVivo.EN_VIVO else None,
        "llega_video": bool(ev.estudio.get("llega")),
        "conectados": gente,
        "me_gusta": servicio.me_gusta(db, ev),
        "vendidos": vendidos,
        "disponibles": disponibles,
        "en_venta": rifa.estado == EstadoRifa.EN_VENTA
        and (rifa.cierre_ventas_en is None or rifa.cierre_ventas_en > reloj.ahora()),
        "fijado": ev.fijado_id,
        "comentarios": comentarios(db, ev),
    }


def pulso(db: Session, codigo: str) -> dict[str, Any]:
    """Lo que cambia mientras está en vivo, igual para todos: la red de entrega lo guarda 2 segundos y este proceso
    otro rato, así que mil personas mirando le cuestan a la base lo mismo que una."""
    rifa = tarjetas.rifa_publica(db, codigo)
    ev = db.scalar(select(EnVivo).where(EnVivo.rifa_id == rifa.id, EnVivo.estado == EstadoVivo.EN_VIVO))
    if ev is None:
        ultimo = servicio.ultimo_que_salio(db, rifa.id)
        if ultimo and ultimo.fin_en and ultimo.fin_en < reloj.ahora() - RECIEN:
            ultimo = None  # «El en vivo terminó» es noticia ese día; después queda la grabación
        return {"en_vivo": False, "estado": ultimo.estado if ultimo else "nada", "comentarios": []}
    ahora = time.monotonic()
    with _candado:
        guardado = _pulsos.get(ev.id)
    if guardado and guardado[0] > ahora:
        return guardado[1]
    datos = _armar_pulso(db, ev)
    with _candado:
        for viejo in [k for k, v in _pulsos.items() if v[0] < ahora - 60]:
            del _pulsos[viejo]
        _pulsos[ev.id] = (ahora + PULSO_SEGUNDOS, datos)
    return datos


def olvidar_pulso(ev_id: uuid.UUID) -> None:
    with _candado:
        _pulsos.pop(ev_id, None)


def _grabacion(ev: EnVivo | None) -> dict[str, Any] | None:
    g = ev.grabacion if ev else None
    if ev is None or not g:
        return None
    lista = g.get("estado") == "lista"
    return {
        "estado": g.get("estado"),
        "video": g.get("video") if lista else None,
        "visible": not g.get("oculta"),
        "duracion_segundos": g.get("duracion_segundos"),
        "fecha": _iso(ev.inicio_en),
        "hasta": ev.grabacion_hasta.isoformat() if ev.grabacion_hasta else None,
    }


def pagina(db: Session, codigo: str, visor: Usuario | None) -> dict[str, Any]:
    """La página que se comparte: antes, en vivo y después, con el mismo enlace."""
    rifa = tarjetas.rifa_publica(db, codigo)
    ev = servicio.abierto(db, rifa.id)
    vivo = ev if ev and ev.estado == EstadoVivo.EN_VIVO else None
    programado = ev if ev and ev.programado_para and not vivo else None
    anterior = servicio.ultimo_que_salio(db, rifa.id, EstadoVivo.TERMINADO)
    grabacion = _grabacion(anterior)
    mio = None
    if visor is not None:
        mio = {
            "sigue": relaciones.sigue_a(db, visor.id, rifa.rifador_id),
            "me_gusta": bool(vivo and db.get(MeGusta, (vivo.id, visor.id))),
            "recordar": bool(programado and db.get(Recordatorio, (programado.id, visor.id))),
            "puede_comentar": not (vivo and db.get(Callado, (vivo.id, visor.id))),
            "es_mio": visor.id == rifa.rifador_id,
        }
    return {
        "rifa": _rifa(db, rifa),
        "rifador": _rifador(db, rifa.rifador_id),
        "programado_para": _iso(programado.programado_para) if programado else None,
        "anterior": grabacion if grabacion and grabacion["video"] and grabacion["visible"] else None,
        "ahora": pulso(db, codigo),
        "mio": mio,
        "motivos_reporte": [{"codigo": k, "texto": v} for k, v in comun.REPORTES.items()],
    }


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
            ahora.append({**base, "conectados": servicio.conectados(db, ev), "inicio": _iso(ev.inicio_en)})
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


def _fila(db: Session, ev: EnVivo, rifa: Rifa, abiertos: int) -> dict[str, Any]:
    vivo = ev.estado == EstadoVivo.EN_VIVO
    return {
        "id": str(ev.id),
        "rifa": {"codigo": rifa.codigo, "nombre_premio": rifa.nombre_premio},
        "rifador": _rifador(db, ev.rifador_id),
        "estado": "reconectando" if servicio.reconectando(ev) else ev.estado,
        "programado_para": _iso(ev.programado_para),
        "inicio": _iso(ev.inicio_en),
        "fin": _iso(ev.fin_en),
        "conectados": servicio.conectados(db, ev) if vivo else 0,
        "reportes_abiertos": abiertos,
        "reporte_principal": _motivo(_mas_repetido(db, ev)) if abiertos else None,
        "recordatorios": db.scalar(select(func.count()).where(Recordatorio.en_vivo_id == ev.id)) or 0,
        "grabacion": (ev.grabacion or {}).get("estado"),
        "video": estudio.actual().video(ev.estudio) if vivo else None,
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
        "video": estudio.actual().video(ev.estudio)
        if ev.estado == EstadoVivo.EN_VIVO
        else (_grabacion(ev) or {}).get("video"),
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
