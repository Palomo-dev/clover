"""El video que el rifador sube con su premio (R7): lo ven quien revisa la rifa y, ya publicada, los compradores.

El original se queda como lo subió. Al enviar la rifa a revisión el trabajo `convertir_videos` hace uno que sirve en
cualquier celular, sin el lugar donde se grabó, y anota en `EvidenciaRifa.datos` cuál es. Solo ese se muestra.
"""

import uuid
from collections.abc import Iterable
from typing import Any

import structlog
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app import trabajos
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, Rifa, TipoEvidencia
from app.modulos.social_contenido import conversion

log = structlog.get_logger("clover.videos")

PENDIENTE, LISTA, FALLIDA = "pendiente", "lista", "fallida"
INTENTOS = 3
PROPOSITO_PORTADA = "portada_video"
# Todavía lo puede cambiar, o ya nadie lo va a ver.
SIN_CONVERTIR = (EstadoRifa.BORRADOR, EstadoRifa.DEVUELTA, EstadoRifa.RECHAZADA, EstadoRifa.CANCELADA)
_ESTADO = {PENDIENTE: "preparando", LISTA: "listo", FALLIDA: "no_se_pudo"}


def de(evs: Iterable[EvidenciaRifa]) -> EvidenciaRifa | None:
    return next((e for e in evs if e.tipo == TipoEvidencia.VIDEO), None)


def _es_archivo(ev: EvidenciaRifa) -> bool:
    return ev.archivo_ref.startswith(archivos.PREFIJO_REFERENCIA)


def hechos(ev: EvidenciaRifa) -> list[str]:
    """Los archivos que hizo el servidor a partir de este video."""
    return [ref for k in ("video", "portada") if (ref := (ev.datos or {}).get(k))]


def para_revisar(rifa: Rifa, evs: Iterable[EvidenciaRifa]) -> dict[str, Any] | None:
    """Lo que ve quien revisa. None: no subió video, o la rifa todavía no se ha enviado."""
    ev = de(evs)
    if ev is None or not _es_archivo(ev):
        return None
    datos = ev.datos or {}
    if rifa.estado in SIN_CONVERTIR and "video" not in datos:
        return None
    return {
        "estado": _ESTADO[datos.get("conversion", PENDIENTE)],
        "archivo": datos.get("video"),
        "portada": datos.get("portada"),
        "duracion_segundos": datos.get("duracion"),
    }


def publico(rifa: Rifa, evs: Iterable[EvidenciaRifa]) -> dict[str, Any] | None:
    """Lo que ve cualquiera en la ficha, solo cuando ya está listo."""
    ev = de(evs)
    datos = (ev.datos or {}) if ev else {}
    if "video" not in datos:
        return None
    return {
        "url": f"/rifas/{rifa.codigo}/video",
        "portada_url": f"/rifas/{rifa.codigo}/video/portada",
        "duracion_segundos": datos["duracion"],
    }


def referencia(db: Session, rifa_id: uuid.UUID, cual: str) -> str:
    """`cual`: «video» o «portada». Quien llama ya comprobó que la rifa es pública."""
    ev = de(db.scalars(select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa_id)))
    ref = (ev.datos or {}).get(cual) if ev else None
    if not ref:
        raise NoEncontrado("Esta rifa no tiene video.", "VIDEO_NO_ENCONTRADO")
    return str(ref)


def convertir_pendientes(db: Session, maximo: int = 5) -> int:
    """Trabajo: tarda hasta un minuto por video y no tiene nada bloqueado mientras tanto."""
    estado = EvidenciaRifa.datos["conversion"].astext
    ids = db.scalars(
        select(EvidenciaRifa.id)
        .join(Rifa, Rifa.id == EvidenciaRifa.rifa_id)
        .where(
            EvidenciaRifa.tipo == TipoEvidencia.VIDEO,
            EvidenciaRifa.archivo_ref.startswith(archivos.PREFIJO_REFERENCIA),
            or_(estado.is_(None), estado == PENDIENTE),
            Rifa.estado.not_in(SIN_CONVERTIR),
        )
        .order_by(EvidenciaRifa.creada_en)
        .limit(maximo)
    ).all()
    n = 0
    for ident in ids:
        if not trabajos.sigue():
            break
        try:
            n += _convertir(db, ident)
        except conversion.Interrumpida:
            db.rollback()
            break
    return n


def _bloquear(db: Session, ident: uuid.UUID, original: str) -> EvidenciaRifa | None:
    """None si mientras tanto quitó o cambió el video, o si otro servidor ya lo convirtió."""
    ev = db.get(EvidenciaRifa, ident, with_for_update=True, populate_existing=True)
    if ev is None or ev.archivo_ref != original or (ev.datos or {}).get("conversion", PENDIENTE) != PENDIENTE:
        db.rollback()
        return None
    return ev


def _convertir(db: Session, ident: uuid.UUID) -> bool:
    ev = db.get(EvidenciaRifa, ident, populate_existing=True)
    if ev is None:
        return False
    original, dueno = ev.archivo_ref, db.scalar(select(Rifa.rifador_id).where(Rifa.id == ev.rifa_id))
    assert dueno is not None
    maximo = int(catalogo.parametro(db, "soc_video_duracion_maxima"))
    nuevos: list[str] = []
    try:
        flujo = archivos.abrir_publico(db, original, {PropositoArchivo.VIDEO_PREMIO})[1]
        with flujo, conversion.copiar(flujo) as ruta:
            db.commit()
            listo = conversion.convertir(ruta, conversion.medir(ruta), maximo, None, trabajos.apagando)
            ev = _bloquear(db, ident, original)
            if ev is None:
                return False
            video = archivos.guardar_del_servidor(
                db, dueno, PropositoArchivo.VIDEO_PREMIO, "video-del-premio.mp4", listo.video
            )
            nuevos.append(video.ruta_interna)
            portada = archivos.guardar_del_servidor(db, dueno, PROPOSITO_PORTADA, "portada.jpg", listo.portada)
            nuevos.append(portada.ruta_interna)
            ev.datos = {
                "conversion": LISTA,
                "video": video.referencia,
                "portada": portada.referencia,
                "duracion": max(1, round(listo.medidas.duracion)),
            }
            db.commit()
        return True
    except conversion.Interrumpida:
        raise
    except Exception as e:  # un video raro no puede dejar sin convertir a los que siguen
        db.rollback()
        archivos.borrar_contenido(nuevos)
        conocido = isinstance(e, conversion.VideoNoSirve | ErrorClover)
        log.warning(
            "video_del_premio_sin_convertir", evidencia=str(ident), motivo=type(e).__name__, exc_info=not conocido
        )
        ev = _bloquear(db, ident, original)
        if ev is not None:
            intentos = int((ev.datos or {}).get("intentos", 0)) + 1
            ev.datos = {"conversion": FALLIDA if intentos >= INTENTOS else PENDIENTE, "intentos": intentos}
            db.commit()
        return False
