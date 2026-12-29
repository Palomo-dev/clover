"""Qué premios salen en cada video y en qué segundos (diagrama «Un combo le llega a quien le gusta cada premio»).

Lo mira el reconocedor propio (`contenido.py`) o, en las pruebas, `app/core/analisis.py`. Con menos seguridad que
`soc_reconocer_minimo_pb` queda por confirmar y lo confirma una persona del panel; lo que ya confirmó una persona no se
vuelve a tocar.
"""

import uuid
from typing import Any

import structlog
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.core import eventos
from app.core.analisis import AnalisisNoDisponible, AnalisisVideo, PremioEsperado, SolicitudVideo, analisis
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import PremioRifa
from app.modulos.social_contenido import comun, contenido
from app.modulos.social_contenido.modelos import EstadoReconocimiento, EstadoVideo, Video, VideoPremio

log = structlog.get_logger("clover.reconocimiento")
_E = EstadoReconocimiento
DE_PERSONA = (_E.CONFIRMADO, _E.NO_APARECE)


def analizar(db: Session, video: Video) -> AnalisisVideo:
    """Pide el análisis y guarda los premios vistos. Sin commit. Lanza `AnalisisNoDisponible` si no responde."""
    if analisis().nombre == "propio":
        return contenido.para_el_semaforo(db, video)
    lista = premios.de_rifa(db, video.rifa_id)
    visto = analisis().video(
        SolicitudVideo(
            codigo=video.codigo,
            archivo_ref=video.archivo_ref,
            texto=f"{video.titulo}\n{video.texto}" if video.titulo else video.texto,
            duracion_segundos=video.duracion_segundos,
            premios=tuple(PremioEsperado(str(p.id), p.nombre or "", p.categoria) for p in lista),
        )
    )
    minimo = int(comun.parametro(db, "soc_reconocer_minimo_pb"))
    partes = {x.premio_id: x for x in visto.premios}
    ya = {x.premio_id: x for x in db.scalars(select(VideoPremio).where(VideoPremio.video_id == video.id))}
    for p in lista:
        fila = ya.get(p.id)
        if fila is not None and fila.estado in DE_PERSONA:
            continue
        if fila is None:
            fila = VideoPremio(video_id=video.id, premio_id=p.id)
            db.add(fila)
        x = partes.get(str(p.id))
        valido = x is not None and 0 <= x.desde < x.hasta <= video.duracion_segundos
        fila.desde, fila.hasta = (x.desde, x.hasta) if x is not None and valido else (None, None)
        fila.seguridad_pb = x.seguridad_pb if x is not None and valido else 0
        fila.estado = _E.RECONOCIDO if fila.seguridad_pb >= minimo else _E.POR_CONFIRMAR
    video.analisis = {
        "transcripcion": visto.transcripcion,
        "texto_en_pantalla": visto.texto_en_pantalla,
        "analizado_en": comun.ahora().isoformat(),
    }
    db.flush()
    return visto


def reconocer_pendientes(db: Session, maximo: int = 30) -> int:
    """Trabajo: los videos publicados que nadie ha analizado (la revisión automática estaba apagada o el análisis no
    respondió). Si el análisis sigue caído, se intenta en la próxima vuelta. Con el reconocedor propio no hay nada que
    hacer aquí: los mira `contenido.reconocer_videos`."""
    if analisis().nombre == "propio":
        return 0
    ids = list(
        db.scalars(
            select(Video.id)
            .where(Video.estado == EstadoVideo.PUBLICADO, ~exists().where(VideoPremio.video_id == Video.id))
            .order_by(Video.publicado_en.desc())
            .limit(maximo)
        )
    )
    n = 0
    for ident in ids:
        video = db.get(Video, ident, with_for_update={"skip_locked": True})
        if video is None or video.estado != EstadoVideo.PUBLICADO:
            db.rollback()
            continue
        try:
            analizar(db, video)
        except AnalisisNoDisponible:
            db.rollback()
            log.warning("analisis_sin_respuesta", pendientes=len(ids) - n)
            break
        db.commit()
        n += 1
    return n


def del_video(db: Session, video: Video) -> list[dict[str, Any]]:
    filas = {x.premio_id: x for x in db.scalars(select(VideoPremio).where(VideoPremio.video_id == video.id))}
    codigos = premios.codigos_categoria(db)
    salida = []
    lista = premios.de_rifa(db, video.rifa_id)
    detalles = contenido.de_premios(db, [p.id for p in lista])
    for p in lista:
        f = filas.get(p.id)
        salida.append(
            {
                "premio_id": str(p.id),
                "nombre": p.nombre,
                "categoria": codigos.get((p.categoria or "").lower()),
                "desde": f.desde if f else None,
                "hasta": f.hasta if f else None,
                "seguridad_pb": f.seguridad_pb if f else None,
                "estado": f.estado if f else "sin_analizar",
                "dice_el_rifador": None if video.premios_dichos is None else p.id in video.premios_dichos,
                **detalles.get(p.id, contenido.SIN_DETALLE),
            }
        )
    return salida


def panel(db: Session, video: Video) -> dict[str, Any]:
    lista = del_video(db, video)
    faltan = sum(1 for x in lista if x["estado"] in (_E.POR_CONFIRMAR, "sin_analizar") or x["sugerido"])
    for x in lista:
        x.update(contenido.opciones(x["categoria"]))
    return {
        "codigo": video.codigo,
        "duracion_segundos": video.duracion_segundos,
        "minimo_pb": int(comun.parametro(db, "soc_reconocer_minimo_pb")),
        "premios": lista,
        "contenido": contenido.del_video(db, video),
        "faltan": faltan,
        "texto": f"Falta confirmar {faltan} de {len(lista)}" if faltan else "Todos los premios están reconocidos",
    }


def corregir(
    db: Session, actor: Usuario, video: Video, partes: list[dict[str, Any]], formato: str | None = None
) -> dict[str, Any]:
    """Una persona confirma o corrige en qué segundos sale cada premio, o dice que no sale; y qué producto, qué marca y
    qué tipo de video es."""
    if video.estado not in (EstadoVideo.EN_REVISION, EstadoVideo.PUBLICADO):
        raise Conflicto("VIDEO_YA_DECIDIDO", "Este video ya no está vigente.", detalles={"estado": video.estado})
    if not partes and formato is None:
        raise ErrorClover("NADA_QUE_GUARDAR", "Cambia un premio o el tipo de video antes de guardar.", 422)
    for parte in partes:
        try:
            premio = db.get(PremioRifa, uuid.UUID(str(parte["premio_id"])))
        except ValueError:
            premio = None
        if premio is None or premio.rifa_id != video.rifa_id:
            raise NoEncontrado("Ese premio no es de esta rifa.", "PREMIO_NO_ENCONTRADO")
        aparece = parte.get("aparece", True)
        desde, hasta = parte.get("desde"), parte.get("hasta")
        if aparece and (desde is None or hasta is None or not 0 <= desde < hasta <= video.duracion_segundos):
            raise ErrorClover(
                "SEGUNDOS_INVALIDOS",
                f"Escribe desde y hasta qué segundo sale {premio.nombre}. El video dura {video.duracion_segundos} "
                "segundos.",
                422,
                detalles={"premio_id": str(premio.id), "duracion_segundos": video.duracion_segundos},
            )
        fila = db.get(VideoPremio, (video.id, premio.id))
        if fila is None:
            fila = VideoPremio(video_id=video.id, premio_id=premio.id, seguridad_pb=0)
            db.add(fila)
        fila.desde, fila.hasta = (desde, hasta) if aparece else (None, None)
        fila.estado = _E.CONFIRMADO if aparece else _E.NO_APARECE
        fila.revisado_por, fila.revisado_en = actor.id, comun.ahora()
    db.flush()
    cambios = contenido.corregir(db, actor, video, partes, formato)
    auditoria.registrar(
        db,
        "video.premios_confirmados",
        "video",
        video.codigo,
        actor,
        {"premios": [str(p["premio_id"]) for p in partes], "contenido": cambios},
    )
    eventos.publicar(
        db,
        "video.premios_confirmados",
        {"video_codigo": video.codigo, "video_id": str(video.id), "rifa_id": str(video.rifa_id)},
    )
    db.commit()
    return panel(db, video)
