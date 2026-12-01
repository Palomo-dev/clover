"""Rutas de la capa de operador: consulta de trámites (A5) y modo vigente."""

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.modulos.acceso.dependencias import requiere_permiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.operador import servicio
from app.modulos.operador.modelos import TramiteOperador

router = APIRouter(prefix="/admin/operador", tags=["Panel · Operador"])


class TramiteSalida(BaseModel):
    id: str
    modo: str
    tipo: str
    rifa_id: str | None
    estado: str
    radicado: str | None
    numero_autorizacion: str | None
    mensaje: str | None
    respuesta: dict[str, Any]
    creado_en: datetime
    respondido_en: datetime | None


@router.get("/modo", summary="Modo de operador del entorno (las rifas nuevas nacen con este modo)")
def modo(_: Usuario = Depends(requiere_permiso("autorizaciones.ver", lectura=True))) -> dict[str, str]:
    return {"modo": servicio.modo_actual()}


@router.get("/tramites", response_model=list[TramiteSalida], summary="Trámites ante el operador (A5)")
def tramites(
    rifa_id: uuid.UUID | None = None,
    tipo: str | None = None,
    limite: int = Query(100, ge=1, le=500),
    _: Usuario = Depends(requiere_permiso("autorizaciones.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> list[TramiteSalida]:
    q = select(TramiteOperador).order_by(TramiteOperador.creado_en.desc()).limit(limite)
    if rifa_id:
        q = q.where(TramiteOperador.rifa_id == rifa_id)
    if tipo:
        q = q.where(TramiteOperador.tipo == tipo)
    return [
        TramiteSalida(
            id=str(t.id),
            modo=t.modo,
            tipo=t.tipo,
            rifa_id=str(t.rifa_id) if t.rifa_id else None,
            estado=t.estado,
            radicado=t.radicado,
            numero_autorizacion=t.numero_autorizacion,
            mensaje=t.mensaje,
            respuesta=t.respuesta,
            creado_en=t.creado_en,
            respondido_en=t.respondido_en,
        )
        for t in db.scalars(q)
    ]
