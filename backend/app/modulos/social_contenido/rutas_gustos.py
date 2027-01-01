"""«Lo que te gusta» (C18) y, en el panel, cómo se ordena Descubrir y qué premios salen en cada video."""

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.modulos.acceso.dependencias import requiere_permiso, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.social_contenido import gustos, orden_panel, prueba_orden, reconocimiento
from app.modulos.social_contenido.videos import video_por_codigo

router = APIRouter(tags=["Social · contenido"])
panel = APIRouter(tags=["Panel · social"])
Objeto = dict[str, Any]

ver_descubrir = requiere_permiso("descubrir.ver", lectura=True)
cambiar_pesos = requiere_permiso("descubrir.proponer")
ver_videos = requiere_permiso("videos.ver", lectura=True)
decidir_videos = requiere_permiso("videos.decidir")


class CuerpoAjuste(BaseModel):
    ajuste: Literal["mas", "normal", "menos", "nunca"] | None = None
    elegida: bool | None = Field(None, description="Agregarla a mis intereses o quitarla")


class CuerpoPreferencias(BaseModel):
    aprender: bool | None = Field(None, description="Aprender de lo que hago")
    cierran_pronto: bool | None = None
    nuevas: bool | None = None
    distinto: bool | None = Field(None, description="Uno de cada diez, de algo distinto a lo de siempre")


class CuerpoPropuesta(BaseModel):
    respuesta: Literal["si", "no", "ignorada"]


class CuerpoPesos(BaseModel):
    gusto: int = Field(..., ge=0, le=100)
    cierra_pronto: int = Field(..., ge=0, le=100)
    interesa: int = Field(..., ge=0, le=100)
    nueva: int = Field(..., ge=0, le=100)
    siguiendo: int | None = Field(None, ge=0, le=100, description="Sigue al rifador. Si falta, queda el de hoy")
    variedad: int = Field(..., ge=0, le=100)
    motivo_codigo: str = Field(..., description="Lista configuracion")
    motivo_detalle: str | None = None


class CuerpoMotivo(BaseModel):
    motivo_codigo: str = Field(..., description="Lista configuracion")
    motivo_detalle: str | None = None


class CuerpoEjemplo(BaseModel):
    categorias: list[str] = Field(default_factory=list, max_length=12, description="Códigos de categoría que le gustan")
    municipio: str | None = Field(None, max_length=5)
    departamento: str | None = Field(None, max_length=2)


class PartePremio(BaseModel):
    premio_id: uuid.UUID
    aparece: bool = True
    desde: int | None = Field(None, ge=0, le=3600)
    hasta: int | None = Field(None, ge=0, le=3600)
    producto: str | None = Field(None, max_length=40, description="Código. Si no viene, no se toca; null: no se sabe")
    marca: str | None = Field(None, max_length=40, description="Código. Si no viene, no se toca; null: no se sabe")


class CuerpoPremios(BaseModel):
    premios: list[PartePremio] = Field(
        default_factory=list, max_length=10, description="Puede ir vacío si solo cambia el tipo de video"
    )
    formato: str | None = Field(None, max_length=24, description="Tipo de video. Si no viene, no se toca")


@router.get("/cuenta/gustos", summary="«Lo que te gusta»: qué sabe Descubrir de mí y por qué (C18)")
def ver(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return gustos.ver(db, usuario)


@router.patch("/cuenta/gustos", summary="Aprender de lo que hago y qué más me muestran (C18)")
def preferencias(
    cuerpo: CuerpoPreferencias, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return gustos.preferencias(db, usuario, cuerpo.model_dump())


@router.delete("/cuenta/gustos", summary="Borrar lo aprendido (C18). No se puede deshacer; lo elegido se queda")
def borrar(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return gustos.borrar(db, usuario)


@router.put("/cuenta/gustos/categorias/{categoria}", summary="Mostrarme más, menos o nunca una categoría (C18)")
def ajustar(
    categoria: str,
    cuerpo: CuerpoAjuste,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return gustos.ajustar(db, usuario, categoria, cuerpo.ajuste, cuerpo.elegida)


@router.delete(
    "/cuenta/gustos/detalles/{tipo}/{codigo}",
    summary="Quitar un producto, una marca, un tipo de video o un tema de lo aprendido (C18)",
)
def quitar_detalle(
    tipo: Literal["producto", "marca", "formato", "tema"],
    codigo: str,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return gustos.quitar_detalle(db, usuario, tipo, codigo)


@router.post(
    "/cuenta/gustos/propuestas/{categoria}",
    summary="Contestar «Has visto varias motos, ¿quieres ver más?» (C17). Repetible",
)
def responder_propuesta(
    categoria: str,
    cuerpo: CuerpoPropuesta,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return gustos.responder_propuesta(db, usuario, categoria, cuerpo.respuesta)


@panel.get("/admin/descubrir", summary="Cómo ordena Descubrir: pesos y cifras de los últimos 7 días (A13)")
def resumen(_: Usuario = Depends(ver_descubrir), db: Session = Depends(obtener_db)) -> Objeto:
    return orden_panel.resumen(db)


@panel.post("/admin/descubrir/pesos", status_code=202, summary="Pedir el cambio de los pesos: suman 100 (A13)")
def pesos(cuerpo: CuerpoPesos, actor: Usuario = Depends(cambiar_pesos), db: Session = Depends(obtener_db)) -> Objeto:
    return orden_panel.pedir_pesos(db, actor, cuerpo.model_dump())


@panel.post("/admin/descubrir/prueba", status_code=202, summary="Pedir que se prueben otros pesos con una parte (A13)")
def probar(cuerpo: CuerpoPesos, actor: Usuario = Depends(cambiar_pesos), db: Session = Depends(obtener_db)) -> Objeto:
    return orden_panel.pedir_pesos(db, actor, cuerpo.model_dump(), orden_panel.ACCION_PROBAR)


@panel.post(
    "/admin/descubrir/aprendido",
    status_code=202,
    summary="Pedir que se pruebe lo aprendido de todos (A13)",
)
def probar_aprendido(
    cuerpo: CuerpoMotivo, actor: Usuario = Depends(cambiar_pesos), db: Session = Depends(obtener_db)
) -> Objeto:
    return orden_panel.pedir_aprendido(db, actor, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@panel.post("/admin/descubrir/prueba/fin", summary="Terminar la prueba en curso: vuelven los pesos de todos (A13)")
def terminar_prueba(actor: Usuario = Depends(cambiar_pesos), db: Session = Depends(obtener_db)) -> Objeto:
    return prueba_orden.terminar_a_mano(db, actor)


@panel.post("/admin/descubrir/ejemplo", summary="Lo que vería una persona de ejemplo (A13). No guarda nada")
def ejemplo(cuerpo: CuerpoEjemplo, _: Usuario = Depends(ver_descubrir), db: Session = Depends(obtener_db)) -> Objeto:
    return orden_panel.ejemplo(db, cuerpo.categorias, cuerpo.municipio, cuerpo.departamento)


@panel.get("/admin/videos/{codigo}/premios", summary="Qué premios salen en el video y en qué segundos (A13)")
def premios_del_video(codigo: str, _: Usuario = Depends(ver_videos), db: Session = Depends(obtener_db)) -> Objeto:
    return reconocimiento.panel(db, video_por_codigo(db, codigo))


@panel.put("/admin/videos/{codigo}/premios", summary="Confirmar o corregir los premios del video (A13)")
def corregir_premios(
    codigo: str,
    cuerpo: CuerpoPremios,
    actor: Usuario = Depends(decidir_videos),
    db: Session = Depends(obtener_db),
) -> Objeto:
    video = video_por_codigo(db, codigo, bloquear=True)
    partes = [
        {**p.model_dump(exclude={"producto", "marca"}), **p.model_dump(exclude_unset=True)} for p in cuerpo.premios
    ]
    return reconocimiento.corregir(db, actor, video, partes, cuerpo.formato)
