"""Reportes de quien mira y lo que decide una persona de Clover: cortar, dejar pasar o levantar un corte."""

import uuid

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.en_vivo import comun, multitud, servicio
from app.modulos.en_vivo.modelos import EnVivo, EstadoReporte, EstadoVivo, Fin, Reporte
from app.modulos.rifas.modelos import Rifa


def reportar(
    db: Session, ev: EnVivo, quien: Usuario, motivo: str, detalle: str | None, comentario_id: int | None
) -> None:
    if motivo not in comun.REPORTES:
        raise ErrorClover("MOTIVO_INVALIDO", "Elige un motivo de la lista.", 422)
    if quien.id == ev.rifador_id and comentario_id is None:
        raise ErrorClover("ES_TU_EN_VIVO", "Este en vivo es tuyo.", 422)
    if comentario_id is not None:
        servicio._comentario(db, ev, comentario_id)
    fila = insert(Reporte).values(
        id=uuid.uuid4(),
        en_vivo_id=ev.id,
        usuario_id=quien.id,
        comentario_id=comentario_id,
        motivo=motivo,
        detalle=(detalle or "").strip() or None,
        en=reloj.ahora(),
        estado=EstadoReporte.ABIERTO,
    )
    db.execute(fila.on_conflict_do_nothing())  # la segunda vez no cambia nada
    db.commit()


def _bloqueado(db: Session, ev_id: uuid.UUID) -> tuple[EnVivo, Rifa]:
    ev = db.scalar(select(EnVivo).where(EnVivo.id == ev_id).with_for_update())
    if ev is None:
        raise NoEncontrado("No encontramos ese en vivo.", "EN_VIVO_NO_ENCONTRADO")
    return ev, db.get_one(Rifa, ev.rifa_id)


def cortar(db: Session, ev_id: uuid.UUID, actor: Usuario, motivo: str, detalle: str) -> None:
    ev, rifa = _bloqueado(db, ev_id)
    if ev.estado != EstadoVivo.EN_VIVO:
        raise Conflicto("EN_VIVO_CERRADO", "Ese en vivo ya terminó.")
    catalogo_motivos.validar(db, "cortar_en_vivo", motivo, detalle)
    ev.corte_motivo, ev.corte_detalle, ev.corte_por = motivo, detalle.strip() or None, actor.id
    db.execute(
        update(Reporte)
        .where(Reporte.en_vivo_id == ev.id, Reporte.estado == EstadoReporte.ABIERTO)
        .values(estado=EstadoReporte.CON_CORTE, resuelto_por=actor.id, resuelto_en=reloj.ahora())
    )
    _avisar_corte(db, ev, rifa)
    servicio.cerrar(db, ev, rifa, Fin.CLOVER, actor)


def _avisar_corte(db: Session, ev: EnVivo, rifa: Rifa) -> None:
    from app.modulos.avisos import servicio as avisos
    from app.modulos.avisos.enlaces import enlace

    texto = next(m["texto"] for m in comun.MOTIVOS if m["codigo"] == ev.corte_motivo)
    avisos.avisar(
        db,
        ev.rifador_id,
        "revision_video",
        "Clover cerró tu en vivo",
        f"Motivo: {texto}. {ev.corte_detalle or ''}".strip()
        + " Si no estás de acuerdo, escríbenos por soporte y lo revisa otra persona.",
        clave=f"en_vivo_cortado:{ev.id}",
        enlace=enlace("mi_en_vivo", rifa=rifa.codigo),
    )


def dejar_pasar(db: Session, ev_id: uuid.UUID, actor: Usuario) -> None:
    """Se miró y no hay falta: los reportes abiertos quedan atendidos."""
    ev, rifa = _bloqueado(db, ev_id)
    db.execute(
        update(Reporte)
        .where(Reporte.en_vivo_id == ev.id, Reporte.estado == EstadoReporte.ABIERTO)
        .values(estado=EstadoReporte.SIN_FALTA, resuelto_por=actor.id, resuelto_en=reloj.ahora())
    )
    servicio._anotar(db, "reportes_sin_falta", rifa, actor)
    db.commit()


def comentar(db: Session, ev_id: uuid.UUID, actor: Usuario, texto: str) -> None:
    ev, _ = _bloqueado(db, ev_id)
    if ev.estado != EstadoVivo.EN_VIVO:
        raise Conflicto("EN_VIVO_CERRADO", "Ese en vivo ya terminó.")
    servicio.comentar_como_clover(db, ev, actor, texto)


def quitar(db: Session, ev_id: uuid.UUID, actor: Usuario, comentario_id: int) -> None:
    ev, rifa = _bloqueado(db, ev_id)
    c = servicio._comentario(db, ev, comentario_id)
    c.quitado_en, c.quitado_por = reloj.ahora(), actor.id
    if ev.fijado_id == c.id:
        ev.fijado_id = None
    db.execute(
        update(Reporte)
        .where(Reporte.comentario_id == c.id, Reporte.estado == EstadoReporte.ABIERTO)
        .values(estado=EstadoReporte.CON_CORTE, resuelto_por=actor.id, resuelto_en=reloj.ahora())
    )
    servicio._anotar(db, "comentario_quitado", rifa, actor, {"comentario": c.id})
    multitud.cambio(db, ev.id)
    db.commit()


def levantar(db: Session, ev_id: uuid.UUID, actor: Usuario) -> None:
    """Otra persona revisó el corte: el rifador puede volver a salir en vivo."""
    ev, rifa = _bloqueado(db, ev_id)
    if ev.estado != EstadoVivo.CORTADO or ev.levantado_en is not None:
        raise Conflicto("SIN_CORTE", "Ese en vivo no tiene un corte por revisar.")
    if ev.corte_por == actor.id:
        raise SinPermiso("Tú hiciste el corte. Lo tiene que revisar otra persona.")
    ev.levantado_en, ev.levantado_por = reloj.ahora(), actor.id
    servicio._anotar(db, "corte_levantado", rifa, actor)
    db.commit()
