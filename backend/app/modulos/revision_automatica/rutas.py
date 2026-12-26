"""Panel · Revisión automática: resumen, áreas, casos, muestra e interruptor."""

from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.revision_automatica import motor, servicio
from app.modulos.revision_automatica.modelos import Accion, Area, Color, EstadoMuestra, Modo

router = APIRouter(prefix="/admin/revision-automatica", tags=["Panel · revisión automática"])
Objeto = dict[str, Any]

VER = requiere_permiso("revision.ver", lectura=True)
MUESTREAR = requiere_permiso("revision.muestrear")
APAGAR = requiere_permiso("revision.apagar")
ENCENDER = requiere_permiso("revision.encender")


class CuerpoApagar(BaseModel):
    motivo_codigo: str = Field(..., description="Lista revision_apagar")
    explicacion: str = Field(..., max_length=500, description="Mínimo 20 caracteres")


class CuerpoEncender(BaseModel):
    modo: Literal["encendida", "observacion"] = "encendida"
    motivo_codigo: str = Field(..., description="Lista revision_encender")
    explicacion: str = Field(..., max_length=500, description="Qué se corrigió (mínimo 20 caracteres)")


class CuerpoMuestra(BaseModel):
    de_acuerdo: bool = Field(..., description="«¿Tú también lo habrías aprobado?»")
    condicion: str | None = Field(None, description="En qué se equivocó: la clave de una condición, u «otra»")
    explicacion: str | None = Field(None, max_length=500)


@router.get("", summary="Cómo va hoy: lo que resolvió sola, lo que pasó a una persona y cada área")
def resumen(dia: date | None = None, _: Usuario = Depends(VER), db: Session = Depends(obtener_db)) -> Objeto:
    return servicio.resumen(db, dia)


@router.get("/areas/{area}", summary="Un área: estado, mínimos, aciertos y cambios")
def ver_area(area: Area, _: Usuario = Depends(VER), db: Session = Depends(obtener_db)) -> Objeto:
    return servicio.area(db, area)


@router.get("/areas/{area}/simulacion", summary="Qué habría pasado con otro mínimo en los últimos 7 días")
def simular(
    area: Area,
    clave: str = Query(..., description="Parámetro rev_…_pb del área"),
    valor: int = Query(..., ge=0, le=10_000),
    _: Usuario = Depends(VER),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return servicio.simular(db, area, clave, valor)


@router.post("/areas/{area}/apagado", summary="Apagar un área: inmediato, lo hace una persona")
def apagar(
    area: Area, cuerpo: CuerpoApagar, actor: Usuario = Depends(APAGAR), db: Session = Depends(obtener_db)
) -> Objeto:
    return servicio.apagar(db, actor, area, cuerpo.motivo_codigo, cuerpo.explicacion)


@router.post("/areas/{area}/encendido", status_code=202, summary="Pedir encender un área: la aprueba otra persona")
def encender(
    area: Area, cuerpo: CuerpoEncender, actor: Usuario = Depends(ENCENDER), db: Session = Depends(obtener_db)
) -> Objeto:
    return servicio.pedir_encender(db, actor, area, Modo(cuerpo.modo), cuerpo.motivo_codigo, cuerpo.explicacion)


@router.post("/areas/{area}/reintento", summary="«Intentar ahora» con lo que espera al análisis")
def reintentar(area: Area, _: Usuario = Depends(MUESTREAR), db: Session = Depends(obtener_db)) -> Objeto:
    return {"area": str(area), "adelantados": motor.reintentar(db, area)}


@router.get("/casos", summary="Lo que revisó, con sus razones")
def casos(
    area: Area | None = None,
    color: Color | None = None,
    accion: Accion | None = None,
    objeto: str | None = Query(None, max_length=64, description="Código del video, la rifa o el premio"),
    pagina: Paginacion = Depends(paginacion),
    _: Usuario = Depends(VER),
    db: Session = Depends(obtener_db),
) -> Pagina[Objeto]:
    return servicio.casos(db, area, color, accion, objeto, pagina)


@router.get("/casos/{codigo}", summary="Un caso: cada condición con lo que dio y su mínimo")
def caso(codigo: str, _: Usuario = Depends(VER), db: Session = Depends(obtener_db)) -> Objeto:
    return servicio.caso(db, codigo)


@router.get("/muestra", summary="Lo que pasó solo y una persona vuelve a mirar")
def muestra(
    area: Area | None = None,
    estado: EstadoMuestra | None = None,
    pagina: Paginacion = Depends(paginacion),
    _: Usuario = Depends(VER),
    db: Session = Depends(obtener_db),
) -> Pagina[Objeto]:
    return servicio.muestra(db, area, estado, pagina)


@router.post("/muestra/{codigo}/respuesta", summary="«¿Tú también lo habrías aprobado?»")
def responder(
    codigo: str, cuerpo: CuerpoMuestra, actor: Usuario = Depends(MUESTREAR), db: Session = Depends(obtener_db)
) -> Objeto:
    return servicio.responder_muestra(db, actor, codigo, cuerpo.de_acuerdo, cuerpo.condicion, cuerpo.explicacion)
