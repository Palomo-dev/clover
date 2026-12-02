"""Rutas de compradores y públicas: Descubrir (C17, C18), perfiles (C19, C21, C22), privacidad y bloqueos (C23),
seguir, preguntas (C20) y el contenido de videos y fotos."""

import re
from collections.abc import Iterator
from typing import Any, BinaryIO, Literal

from fastapi import APIRouter, Depends, Header, Query
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.modulos.acceso.dependencias import usuario_actual, usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos.modelos import Archivo
from app.modulos.social_contenido import comun, descubrir, perfiles, preguntas, relaciones
from app.modulos.social_contenido.adaptador_video import servicio_video

router = APIRouter(tags=["Social · contenido"])

DEP = Query(None, description="Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia)")
Objeto = dict[str, Any]


class CuerpoVista(BaseModel):
    segundos: int = Field(0, ge=0, le=3600, description="Segundos vistos (se guarda el mayor)")


class CuerpoPerfil(BaseModel):
    alias: str | None = Field(None, description="3 a 20 caracteres: letras, números, punto o guion bajo; único")
    foto_ref: str | None = Field(
        None, description="Referencia ARC-… de POST /archivos (propósito foto_perfil); vacío quita"
    )


class CuerpoPrivacidad(BaseModel):
    mostrar_foto: bool | None = None
    mostrar_intereses: bool | None = None
    mostrar_siguiendo: bool | None = None
    mostrar_premios: bool | None = None
    quien_escribe: Literal["todos", "seguidos", "nadie"] | None = None


class CuerpoPregunta(BaseModel):
    texto: str = Field(..., description="10 a 280 caracteres, sin teléfonos, correos ni enlaces")


# ---- C17 · Descubrir ---------------------------------------------------------------------------------------


@router.get("/descubrir", summary="Feed de videos «Para ti» o «Siguiendo» (C17), por cursor")
def feed(
    pestana: Literal["para_ti", "siguiendo"] = "para_ti",
    departamento: str | None = DEP,
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.feed(db, visor, pestana, departamento, corte)


@router.get(
    "/descubrir/intereses", summary="Opciones de intereses y las elegidas (C18; se guardan con PATCH /usuarios/yo)"
)
def intereses(visor: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)) -> Objeto:
    return descubrir.opciones_intereses(db, visor)


@router.get("/videos/{codigo}", summary="Un video público (C17)")
def video(
    codigo: str,
    departamento: str | None = DEP,
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.detalle(db, codigo, visor, departamento)


_RE_RANGO = re.compile(r"^bytes=(\d*)-(\d*)$")


def _servir(archivo: Archivo, flujo: BinaryIO, rango: str | None, publico: bool) -> Response:
    total = archivo.tamano
    inicio, fin = 0, total - 1
    estado = 200
    if rango:
        m = _RE_RANGO.match(rango.strip())
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                inicio = int(m.group(1))
                fin = min(int(m.group(2)), total - 1) if m.group(2) else total - 1
            else:
                inicio = max(0, total - int(m.group(2)))
            if inicio > fin or inicio >= total:
                flujo.close()
                return Response(status_code=416, headers={"Content-Range": f"bytes */{total}"})
            estado = 206
    flujo.seek(inicio)
    restante = fin - inicio + 1

    def partes() -> Iterator[bytes]:
        nonlocal restante
        try:
            while restante > 0:
                parte = flujo.read(min(1024 * 1024, restante))
                if not parte:
                    break
                restante -= len(parte)
                yield parte
        finally:
            flujo.close()

    cabeceras = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(fin - inicio + 1),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=300" if publico else "private, no-store",
    }
    if estado == 206:
        cabeceras["Content-Range"] = f"bytes {inicio}-{fin}/{total}"
    return StreamingResponse(partes(), status_code=estado, media_type=archivo.tipo_contenido, headers=cabeceras)


@router.get(
    "/videos/{codigo}/contenido",
    response_class=StreamingResponse,
    summary="Archivo del video (admite Range). Público si el video es visible; el dueño y el panel siempre",
)
def contenido(
    codigo: str,
    departamento: str | None = DEP,
    range_: str | None = Header(None, alias="Range"),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Response:
    v = descubrir.video_para_contenido(db, codigo, visor, departamento)
    archivo, flujo = servicio_video().abrir(db, v.archivo_ref)
    return _servir(archivo, flujo, range_, publico=v.estado == "publicado")


@router.get("/videos/{codigo}/portada", response_class=StreamingResponse, summary="Portada del video")
def portada(
    codigo: str,
    departamento: str | None = DEP,
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Response:
    v = descubrir.video_para_contenido(db, codigo, visor, departamento)
    if not v.portada_ref:
        return Response(status_code=404)
    archivo, flujo = servicio_video().abrir(db, v.portada_ref)
    return _servir(archivo, flujo, None, publico=v.estado == "publicado")


@router.post("/videos/{codigo}/vistas", summary="Registrar que vi el video (idempotente)")
def vista(
    codigo: str,
    cuerpo: CuerpoVista | None = None,
    departamento: str | None = DEP,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.registrar_vista(db, usuario, codigo, departamento, cuerpo.segundos if cuerpo else 0)


@router.put("/videos/{codigo}/guardado", summary="Guardar el video (idempotente)")
def guardar(
    codigo: str,
    departamento: str | None = DEP,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.guardar(db, usuario, codigo, departamento)


@router.delete("/videos/{codigo}/guardado", summary="Quitar de guardados (idempotente)")
def quitar_guardado(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return descubrir.quitar_guardado(db, usuario, codigo)


@router.post("/videos/{codigo}/compartidos", summary="Contar un compartido y obtener el texto y el enlace")
def compartir(
    codigo: str,
    departamento: str | None = DEP,
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.compartir(db, visor, codigo, departamento)


@router.put("/videos/{codigo}/no-me-interesa", summary="«No me interesa»: sale de mi feed (idempotente)")
def no_me_interesa(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return descubrir.no_me_interesa(db, usuario, codigo)


@router.get("/cuenta/guardados", summary="Mis videos guardados (por cursor)")
def guardados(
    departamento: str | None = DEP,
    corte: comun.Corte = Depends(comun.corte),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.mis_guardados(db, usuario, departamento, corte)


# ---- C19 · Perfil del rifador -------------------------------------------------------------------------------


@router.get("/rifadores/{codigo}/perfil", summary="Perfil del rifador (C19): R19 + seguidores, insignia y estado")
def perfil_rifador(
    codigo: str, visor: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)
) -> Objeto:
    return perfiles.perfil_rifador(db, visor, codigo)


@router.get("/rifadores/{codigo}/rifas", summary="Rifas activas o pasadas del rifador (C19), por cursor")
def rifas_rifador(
    codigo: str,
    tipo: Literal["activas", "pasadas"] = "activas",
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.rifas_rifador(db, visor, codigo, tipo, corte)


@router.get("/rifadores/{codigo}/videos", summary="Videos publicados del rifador (C19), por cursor")
def videos_rifador(
    codigo: str,
    departamento: str | None = DEP,
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.videos_rifador(db, visor, codigo, departamento, corte)


@router.get("/rifadores/{codigo}/entregas", summary="Premios entregados con evidencia (C19), por cursor")
def entregas_rifador(
    codigo: str,
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.entregas_rifador(db, visor, codigo, corte)


# ---- C21 · Mi perfil · C22 · Otro comprador · C23 · Privacidad --------------------------------------------


@router.get("/cuenta/perfil-social", summary="Mi perfil (C21)")
def mi_perfil(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return perfiles.mi_perfil(db, usuario)


@router.patch("/cuenta/perfil-social", summary="Editar alias y foto (C21). La ciudad va por PATCH /usuarios/yo")
def editar_perfil(
    cuerpo: CuerpoPerfil, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return perfiles.actualizar_mi_perfil(db, usuario, cuerpo.model_dump(exclude_unset=True))


@router.get("/cuenta/perfil-social/vista-publica", summary="«Ver cómo te ven» (C21 → C22)")
def vista_publica(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return perfiles.vista_publica(db, usuario)


@router.get("/compradores/{alias}", summary="Perfil de otro comprador: solo lo que decidió mostrar (C22)")
def perfil_comprador(
    alias: str, visor: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)
) -> Objeto:
    return perfiles.perfil_comprador(db, visor, alias)


@router.get("/perfiles/{codigo}/foto", response_class=StreamingResponse, summary="Foto de perfil (si es visible)")
def foto(codigo: str, visor: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)) -> Response:
    ref = perfiles.referencia_foto(db, visor, codigo)
    archivo, flujo = servicio_video().abrir(db, ref)
    return _servir(archivo, flujo, None, publico=False)


@router.get("/cuenta/privacidad", summary="Mi privacidad (C23)")
def ver_privacidad(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    perfil = relaciones.perfil_de(db, usuario.id)
    assert perfil is not None
    db.commit()
    return relaciones.privacidad(perfil)


@router.put("/cuenta/privacidad", summary="Guardar mi privacidad (C23)")
def guardar_privacidad(
    cuerpo: CuerpoPrivacidad, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return relaciones.guardar_privacidad(db, usuario, cuerpo.model_dump(exclude_unset=True))


@router.get("/cuenta/bloqueos", summary="Personas que bloqueé (C23), por cursor")
def mis_bloqueos(
    corte: comun.Corte = Depends(comun.corte),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.bloqueados(db, usuario, corte)


@router.put("/bloqueos/{codigo}", summary="Bloquear a alguien (idempotente; corta los seguimientos; no se le avisa)")
def bloquear(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return relaciones.bloquear(db, usuario, codigo)


@router.delete("/bloqueos/{codigo}", summary="Desbloquear (inmediato, idempotente)")
def desbloquear(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return relaciones.desbloquear(db, usuario, codigo)


# ---- Seguir ------------------------------------------------------------------------------------------------


@router.put("/seguimientos/{codigo}", summary="Seguir a un rifador o a un comprador (idempotente)")
def seguir(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return relaciones.seguir(db, usuario, codigo)


@router.delete("/seguimientos/{codigo}", summary="Dejar de seguir (idempotente)")
def dejar_de_seguir(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return relaciones.dejar_de_seguir(db, usuario, codigo)


@router.get("/usuarios/{codigo}/seguidores", summary="Quién me sigue (solo el dueño ve la lista), por cursor")
def seguidores(
    codigo: str,
    corte: comun.Corte = Depends(comun.corte),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.seguidores(db, usuario, codigo, corte)


@router.get("/usuarios/{codigo}/seguidos", summary="A quién sigue (si lo muestra), por cursor")
def seguidos(
    codigo: str,
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.seguidos(db, visor, codigo, corte)


# ---- C20 · Preguntas ----------------------------------------------------------------------------------------


@router.get("/rifas/{codigo}/preguntas", summary="Preguntas públicas de la rifa (C20), por cursor")
def listar_preguntas(
    codigo: str,
    filtro: Literal["recientes", "respondidas", "sin_responder"] = "recientes",
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return preguntas.listar(db, visor, codigo, filtro, corte)


@router.post("/rifas/{codigo}/preguntas", status_code=201, summary="Preguntar en una rifa en venta (C20)")
def preguntar(
    codigo: str, cuerpo: CuerpoPregunta, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return preguntas.preguntar(db, usuario, codigo, cuerpo.texto)
