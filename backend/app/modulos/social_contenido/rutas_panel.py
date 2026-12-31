"""Rutas del panel: moderación de videos (A13), territorio de una rifa y moderación de preguntas."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import NoEncontrado
from app.modulos.acceso.dependencias import lectura_panel, requiere_permiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import fotos
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import comun, perfiles, preguntas, tarjetas, videos
from app.modulos.social_contenido.rutas_publicas import AnchoFoto, NoneMatch

router = APIRouter(tags=["Panel · social"])
Objeto = dict[str, Any]

ver_videos = requiere_permiso("videos.ver", lectura=True)
decidir_videos = requiere_permiso("videos.decidir")
# Moderar preguntas usa el permiso de moderación que ya existe (A14).
moderar_preguntas = requiere_permiso("reportes.sancionar")


class CuerpoAprobar(BaseModel):
    motivo_codigo: str | None = Field(None, description="Lista aprobar_con_falla (si un chequeo no cumple)")
    motivo_detalle: str | None = Field(None, description="«Explica por qué»")


class CuerpoRechazo(BaseModel):
    motivos: list[str] = Field(..., description="Uno o más códigos de la lista rechazo_video")
    nota_rifador: str = Field(..., description="La ve el rifador tal cual (mínimo 20 caracteres)")
    nota_interna: str | None = Field(None, description="Solo el equipo")


class CuerpoMotivo(BaseModel):
    motivo_codigo: str
    motivo_detalle: str | None = None


class CuerpoTerritorio(BaseModel):
    alcance: Literal["nacional", "departamental", "municipal"]
    departamentos: list[str] = Field(default_factory=list, description="Códigos DANE de 2 cifras")
    municipios: list[str] = Field(default_factory=list, description="Códigos DANE de 5 cifras (alcance municipal)")
    fuente: str | None = Field(None, description="De dónde sale (resolución, operador…)")


@router.get(
    "/admin/personas/{codigo}/foto",
    response_class=StreamingResponse,
    summary="Foto de perfil de una persona, para el equipo (aunque no la muestre a otros)",
)
def foto_persona(
    codigo: str,
    ancho: AnchoFoto = None,
    if_none_match: NoneMatch = None,
    _: Usuario = Depends(lectura_panel),
    db: Session = Depends(obtener_db),
) -> Response:
    archivo = archivos.publico(db, perfiles.referencia_foto_panel(db, codigo), {PropositoArchivo.FOTO_PERFIL})
    return fotos.responder(db, archivo, ancho, publico=False, if_none_match=if_none_match)


@router.get(
    "/admin/rifas/{codigo}/portada",
    response_class=StreamingResponse,
    summary="La primera foto del premio de una rifa, para el equipo (aunque todavía no esté publicada)",
)
def portada_rifa(
    codigo: str,
    ancho: AnchoFoto = None,
    if_none_match: NoneMatch = None,
    _: Usuario = Depends(lectura_panel),
    db: Session = Depends(obtener_db),
) -> Response:
    ref = tarjetas.referencia_portada(db, codigo, equipo=True)
    archivo = archivos.publico(db, ref, {PropositoArchivo.FOTO_PREMIO})
    return fotos.responder(db, archivo, ancho, publico=False, if_none_match=if_none_match)


@router.get("/admin/videos", summary="Cola de moderación de videos (A13): riesgo alto primero, por cursor")
def cola(
    pestana: Literal["por_revisar", "aprobados", "rechazados", "todos"] = "por_revisar",
    riesgo: Literal["alto", "medio", "bajo"] | None = None,
    chequeo: str | None = Query(
        None,
        description="autorizacion (número o sello) | sello | rifa_en_venta | sin_promesas | sin_escasez_falsa | "
        "fecha_y_precio",
    ),
    rifador: str | None = Query(None, description="Código del rifador (US-…)"),
    q: str | None = Query(None, description="Buscar video, rifa o rifador"),
    corte: comun.Corte = Depends(comun.corte),
    _: Usuario = Depends(ver_videos),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return videos.cola(db, pestana, riesgo, chequeo, rifador, q, corte)


@router.get("/admin/videos/{codigo}", summary="Detalle de un video para moderar (A13)")
def detalle(codigo: str, actor: Usuario = Depends(ver_videos), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.detalle_admin(db, actor, codigo)


@router.post("/admin/videos/{codigo}/toma", summary="Tomar el video para revisarlo (A13)")
def tomar(codigo: str, actor: Usuario = Depends(decidir_videos), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.tomar(db, actor, codigo)


@router.delete("/admin/videos/{codigo}/toma", summary="Soltar el video (A13)")
def soltar(codigo: str, actor: Usuario = Depends(decidir_videos), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.soltar(db, actor, codigo)


@router.post("/admin/videos/{codigo}/aprobacion", summary="Aprobar y publicar (A13)")
def aprobar(
    codigo: str,
    cuerpo: CuerpoAprobar | None = None,
    actor: Usuario = Depends(decidir_videos),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return videos.aprobar(db, actor, codigo, cuerpo.model_dump() if cuerpo else {})


@router.post("/admin/videos/{codigo}/aprobacion/deshacer", summary="Deshacer la aprobación (A13, 10 segundos)")
def deshacer(codigo: str, actor: Usuario = Depends(decidir_videos), db: Session = Depends(obtener_db)) -> Objeto:
    return videos.deshacer_aprobacion(db, actor, codigo)


@router.post("/admin/videos/{codigo}/rechazo", summary="Rechazar con motivo y nota para el rifador (A13)")
def rechazar(
    codigo: str, cuerpo: CuerpoRechazo, actor: Usuario = Depends(decidir_videos), db: Session = Depends(obtener_db)
) -> Objeto:
    return videos.rechazar(db, actor, codigo, cuerpo.model_dump())


@router.post("/admin/videos/{codigo}/retiro", summary="Retirar un video publicado por moderación")
def retirar(
    codigo: str, cuerpo: CuerpoMotivo, actor: Usuario = Depends(decidir_videos), db: Session = Depends(obtener_db)
) -> Objeto:
    return videos.retirar_por_moderacion(db, actor, codigo, cuerpo.model_dump())


@router.get("/admin/rifas/{codigo}/territorio", summary="Territorio autorizado de una rifa")
def ver_territorio(codigo: str, _: Usuario = Depends(ver_videos), db: Session = Depends(obtener_db)) -> Objeto:
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo.strip().upper()))
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return videos.territorio(db, rifa)


@router.put("/admin/rifas/{codigo}/territorio", summary="Registrar el territorio autorizado de una rifa")
def fijar_territorio(
    codigo: str,
    cuerpo: CuerpoTerritorio,
    actor: Usuario = Depends(requiere_permiso("autorizaciones.tramitar")),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return videos.fijar_territorio(db, actor, codigo, cuerpo.model_dump())


@router.post("/admin/preguntas/{codigo}/ocultamiento", summary="Ocultar una pregunta por moderación")
def ocultar_pregunta(
    codigo: str, cuerpo: CuerpoMotivo, actor: Usuario = Depends(moderar_preguntas), db: Session = Depends(obtener_db)
) -> Objeto:
    return preguntas.ocultar_por_moderacion(db, actor, codigo, cuerpo.model_dump())


@router.delete("/admin/preguntas/{codigo}/ocultamiento", summary="Volver a mostrar una pregunta")
def mostrar_pregunta(
    codigo: str, actor: Usuario = Depends(moderar_preguntas), db: Session = Depends(obtener_db)
) -> Objeto:
    return preguntas.mostrar_por_moderacion(db, actor, codigo)
