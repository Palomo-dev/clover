"""Acción con doble aprobación «sorteo.corregir» (A6): corregir un resultado confirmado.

Pedir y aprobar: `sorteos.corregir`. Motivo de la lista `correccion`; rechazo de `rechazo_correccion`.
`objeto_id` es el id del sorteo; `datos = {"fuentes": [captura 1, captura 2]}` (cada una como en
`POST /admin/sorteos/{id}/capturas`: número de 4 cifras, serie de 3 y evidencia; opcionales el número y la
fecha del sorteo de la lotería).

Reglas: solo sorteos confirmados, el último de la rifa, con la rifa en `sorteada` o `ganador_no_vendido` y
sin liquidación. Quien aprobó la rifa no pide ni aprueba; quien confirmó el resultado original no aprueba;
quien pidió (y trajo las capturas nuevas) no aprueba (MISMA_PERSONA). Al aprobar, en la misma transacción:
boletos a vigente, capturas nuevas, ganador recalculado y resuelto como al confirmar; bitácora con antes y
después («sorteo.corregido»).

Este archivo se importa desde `sorteos/rutas.py` para que la acción quede registrada al arrancar.
"""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.sorteos import servicio
from app.modulos.sorteos.servicio import ACCION_CORREGIR

ACCION = ACCION_CORREGIR


def _al_aprobar(db: Session, aprobacion: Aprobacion, actor: Usuario) -> dict[str, Any]:
    return servicio.aplicar_correccion(db, aprobacion, actor)


def _validar(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    return servicio.validar_correccion(db, objeto_id, datos, actor)


DEFINICION = aprobaciones.registrar_accion(
    ACCION,
    "sorteo",
    "sorteos.corregir",
    "sorteos.corregir",
    _al_aprobar,
    _validar,
    servicio.separacion_correccion,
    lista_motivos="correccion",
    lista_rechazo="rechazo_correccion",
    titulo="Corregir el resultado de un sorteo",
)


# ---- Atajos de A6 sobre la doble aprobación genérica ----------------------------------------------------


def pedir(
    db: Session,
    actor: Usuario,
    sorteo_id: str,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
    fuentes: list[dict[str, Any]],
) -> Aprobacion:
    return aprobaciones.pedir(db, actor, ACCION, sorteo_id, motivo_codigo, motivo_detalle, {"fuentes": fuentes})


def pendiente(db: Session, sorteo_id: str) -> Aprobacion:
    ap = db.scalar(
        select(Aprobacion).where(
            Aprobacion.accion == ACCION,
            Aprobacion.objeto_id == sorteo_id,
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )
    if ap is None:
        raise NoEncontrado("Este sorteo no tiene una corrección esperando aprobación.", "CORRECCION_NO_ENCONTRADA")
    return ap


def aprobar(
    db: Session, actor: Usuario, sorteo_id: str, nota: str | None, reviso_evidencias: bool | None
) -> Aprobacion:
    if reviso_evidencias is False:
        raise ErrorClover(
            "EVIDENCIAS_SIN_REVISAR",
            "Marca «Revisé las dos nuevas evidencias» para dar la segunda aprobación.",
            422,
            detalles={"campo": "reviso_evidencias"},
        )
    ap = pendiente(db, sorteo_id)
    return aprobaciones.aprobar(db, actor, str(ap.id), nota)


def rechazar(
    db: Session, actor: Usuario, sorteo_id: str, motivo_codigo: str | None, motivo_detalle: str | None
) -> Aprobacion:
    ap = pendiente(db, sorteo_id)
    return aprobaciones.rechazar(db, actor, str(ap.id), motivo_codigo, motivo_detalle)
