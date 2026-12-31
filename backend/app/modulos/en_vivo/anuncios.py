"""Los tres avisos del en vivo: lo programó, faltan 10 minutos y ya empezó. Se arman al repartir: si mientras tanto
cambió la hora, se canceló o terminó, no sale nada."""

import uuid
from typing import Any

from sqlalchemy import Select, select, union
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.avisos import difusiones, servicio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import AvisoDifusion
from app.modulos.en_vivo.modelos import EnVivo, EstadoVivo, Recordatorio
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import tarjetas

_seguidores = difusiones._seguidores


def _seguidores_y_quien_lo_pidio(db: Session, d: dict[str, Any]) -> Select[Any]:
    pidio = select(Recordatorio.usuario_id.label("persona")).where(
        Recordatorio.en_vivo_id == uuid.UUID(d["en_vivo_id"])
    )
    return select(union(_seguidores(db, d), pidio).subquery().c.persona)


def _avisar(db: Session, dif: AvisoDifusion, persona: uuid.UUID, estado: EstadoVivo, titulo: str, detalle: str) -> None:
    ev = db.get(EnVivo, uuid.UUID(dif.datos["en_vivo_id"]), populate_existing=True)
    if ev is None or ev.estado != estado or persona == ev.rifador_id:
        return
    if estado == EstadoVivo.PROGRAMADO and (ev.programado_para is None or ev.programado_para <= reloj.ahora()):
        return
    rifa = db.get_one(Rifa, ev.rifa_id)
    quien = tarjetas.rifadores(db, {ev.rifador_id}).get(ev.rifador_id, {}).get("nombre", "Un rifador")
    datos = {
        "quien": quien,
        "premio": difusiones.premio(rifa),
        "cuando": difusiones.fecha_hora(ev.programado_para),
    }
    lo_pidio = db.get(Recordatorio, (ev.id, persona)) is not None
    servicio.avisar(
        db,
        persona,
        "en_vivo_recordado" if lo_pidio and dif.tipo != "en_vivo_programado" else "en_vivo",
        titulo.format(**datos),
        detalle.format(**datos),
        clave=dif.clave,
        enlace=enlace("en_vivo", rifa=rifa.codigo),
    )


def _programado(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    _avisar(db, dif, persona, EstadoVivo.PROGRAMADO, "{quien} sale en vivo el {cuando}", "Va a mostrar: {premio}.")


def _pronto(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    _avisar(db, dif, persona, EstadoVivo.PROGRAMADO, "{quien} sale en vivo en unos minutos", "Va a mostrar: {premio}.")


def _ahora(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    _avisar(db, dif, persona, EstadoVivo.EN_VIVO, "{quien} está en vivo", "Muestra {premio} y responde preguntas.")


def registrar() -> None:
    difusiones.registrar("en_vivo_programado", _seguidores, _programado)
    difusiones.registrar("en_vivo_pronto", _seguidores_y_quien_lo_pidio, _pronto)
    difusiones.registrar("en_vivo_ahora", _seguidores_y_quien_lo_pidio, _ahora)
