"""Rutas del rifador: subir video (R20), mis videos (R21) y preguntas de sus rifas (R26)."""

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.modulos.acceso.dependencias import solo_rifador
from app.modulos.acceso.modelos import Usuario
from app.modulos.social_contenido import comun, preguntas, videos

router = APIRouter(tags=["Social · rifador"])
Objeto = dict[str, Any]


class CuerpoMedidas(BaseModel):
    rifa_codigo: str = Field(..., description="Rifa propia en venta (RF-…)")
    titulo_video: str | None = Field(None, description="Opcional: hasta 80 caracteres, sin teléfonos ni enlaces")
    texto: str = Field(..., description="1 a 150 caracteres, sin teléfonos ni enlaces")
    duracion_segundos: int = Field(..., description="15 a 60 segundos")
    ancho: int = Field(..., description="Ancho en píxeles (vertical 9:16)")
    alto: int = Field(..., description="Alto en píxeles")


class CuerpoVideo(CuerpoMedidas):
    archivo_ref: str = Field(..., description="Referencia ARC-… de POST /archivos con propósito video_contenido")
    portada_ref: str | None = Field(None, description="ARC-… con propósito portada_video (opcional)")
    portada_segundo: int | None = Field(None, description="Segundo del video elegido como portada (opcional)")
    premios: list[uuid.UUID] | None = Field(
        None,
        max_length=50,
        description="En un combo, los premios que salen (`plan_premios.premios[].id`). Vacía: sale otra cosa de la "
        "rifa. Lo confirma quien revisa el video",
    )


class CuerpoRespuesta(BaseModel):
    texto: str = Field(..., description="1 a 500 caracteres, sin teléfonos ni enlaces")


class CuerpoOcultar(BaseModel):
    motivo: str | None = Field(None, description="Por qué la ocultas (queda registrado)")


@router.get("/rifador/videos/reglas", summary="Reglas de contenido, límites y mis rifas en venta (R20)")
def reglas(rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.reglas(db, rifador)


@router.post("/rifador/videos/revision-previa", summary="Revisión previa automática, sin guardar (R20)")
def revision_previa(
    cuerpo: CuerpoMedidas, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Objeto:
    return videos.revision_previa(db, rifador, cuerpo.model_dump())


@router.post("/rifador/videos", status_code=201, summary="Enviar un video a revisión (R20)")
def subir(cuerpo: CuerpoVideo, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.subir(db, rifador, cuerpo.model_dump())


@router.get("/rifador/videos", summary="Mis videos con estado, motivo y cifras (R21), por cursor")
def mis_videos(
    estado: Literal["en_revision", "publicado", "rechazado", "retirado"] | None = None,
    rifa: str | None = Query(None, description="Código de una de mis rifas"),
    corte: comun.Corte = Depends(comun.corte),
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return videos.mis_videos(db, rifador, estado, rifa, corte)


@router.get("/rifador/videos/{codigo}", summary="Detalle de mi video (R21)")
def detalle(codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.detalle_rifador(db, rifador, codigo)


@router.post("/rifador/videos/{codigo}/retiro", summary="Retirar mi video o cancelar el envío (R21)")
def retirar(codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.retirar_por_rifador(db, rifador, codigo)


@router.get("/rifador/preguntas", summary="Preguntas de mis rifas: pendientes, respondidas u ocultas (R26), por cursor")
def mis_preguntas(
    estado: Literal["pendientes", "respondidas", "ocultas"] = "pendientes",
    rifa: str | None = Query(None, description="Código de una de mis rifas"),
    corte: comun.Corte = Depends(comun.corte),
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return preguntas.listar_rifador(db, rifador, estado, rifa, corte)


@router.put("/rifador/preguntas/{codigo}/respuesta", summary="Publicar o editar mi respuesta (R26)")
def responder(
    codigo: str, cuerpo: CuerpoRespuesta, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Objeto:
    return preguntas.responder(db, rifador, codigo, cuerpo.texto)


@router.post(
    "/rifador/preguntas/{codigo}/ocultamiento", summary="Ocultar una pregunta de mi rifa (R26; queda registrado)"
)
def ocultar(
    codigo: str,
    cuerpo: CuerpoOcultar | None = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return preguntas.ocultar_por_rifador(db, rifador, codigo, cuerpo.motivo if cuerpo else None)


@router.delete(
    "/rifador/preguntas/{codigo}/ocultamiento", summary="Deshacer: volver a mostrar una pregunta que oculté (R26)"
)
def mostrar(codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return preguntas.mostrar_por_rifador(db, rifador, codigo)
