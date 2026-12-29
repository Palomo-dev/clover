"""Rutas de compradores y públicas: Descubrir (C17, C18), perfiles (C19, C21, C22), privacidad y bloqueos (C23),
seguir, preguntas (C20) y el contenido de videos y fotos."""

import re
import uuid
from collections.abc import Iterator
from typing import Annotated, Any, BinaryIO, Literal

from fastapi import APIRouter, Depends, Header, Query, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.db import obtener_db, soltar
from app.core.errores import ErrorClover
from app.core.limites import contar, direccion, limitar
from app.modulos.acceso.dependencias import usuario_actual, usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import fotos
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import Archivo, PropositoArchivo
from app.modulos.jugadores import lugar as lugar_persona
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.rifas import video_premio
from app.modulos.social_contenido import comun, comunidad, descubrir, perfiles, preguntas, relaciones, tarjetas
from app.modulos.social_contenido.adaptador_video import PROPOSITOS_SERVIBLES, servicio_video

router = APIRouter(tags=["Social · contenido"])

TODAS = Query(
    False, description="Incluye los videos de rifas que no se venden donde está la persona (puede_comprar_aqui=false)"
)
Objeto = dict[str, Any]


def donde_mira(
    municipio: str | None = Query(None, max_length=5, description="Municipio de quien mira (código DANE de 5 cifras)"),
    departamento: str | None = Query(
        None, description="Departamento de quien mira (código DANE de 2 cifras, p. ej. 05 Antioquia)"
    ),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> LugarPersona:
    """Lo que diga la consulta; si no dice nada, el municipio del registro."""
    return lugar_persona.de_consulta(db, visor, municipio, departamento)


class CuerpoVista(BaseModel):
    segundos: int = Field(0, ge=0, le=3600, description="Hasta qué segundo del video llegó (se guarda el mayor)")
    salida: Literal["deslizo", "otra"] | None = Field(
        None, description="«deslizo»: pasó al siguiente video. Con menos de 3 segundos, baja un poco ese tema"
    )
    premio_id: uuid.UUID | None = Field(
        None, description="En un combo, el premio al que saltó: de los intereses, la vista cuenta solo para ese"
    )


class CuerpoPerfil(BaseModel):
    alias: str | None = Field(None, description="3 a 20 caracteres: letras, números, espacios, punto o guion; único")
    foto_ref: str | None = Field(
        None, description="Referencia ARC-… de POST /archivos (propósito foto_perfil); vacío quita"
    )


class CuerpoPrivacidad(BaseModel):
    mostrar_foto: bool | None = None
    mostrar_intereses: bool | None = None
    mostrar_siguiendo: bool | None = None
    mostrar_premios: bool | None = None
    mostrar_ciudad: bool | None = Field(None, description="La ciudad de tu cuenta, en tu perfil")
    mostrar_grupos: bool | None = Field(None, description="Tus grupos; cuáles, con PATCH /conversaciones/{id}/ajustes")
    mostrar_rifas: bool | None = Field(None, description="Las rifas en las que vas, nunca tus números ni cuánto gastas")
    quien_escribe: Literal["todos", "seguidos", "nadie"] | None = None


class CuerpoPregunta(BaseModel):
    texto: str = Field(..., description="10 a 280 caracteres, sin teléfonos, correos ni enlaces")


# ---- C17 · Descubrir ---------------------------------------------------------------------------------------


def intereses_sin_cuenta(
    request: Request,
    intereses: list[Annotated[str, StringConstraints(max_length=60)]] | None = Query(
        None, max_length=10, description="Sin cuenta: las categorías que eligió. No se guardan; con cuenta no cuentan"
    ),
    cursor: str | None = Query(None, include_in_schema=False),
    visor: Usuario | None = Depends(usuario_opcional),
) -> list[str] | None:
    """Cada grupo de intereses arma su propia lista. Si de una misma dirección piden demasiadas (varias personas
    comparten la del operador móvil), Descubrir no se cierra: sale la lista general."""
    if visor is not None or not intereses:
        return None
    if cursor is None:
        try:
            contar(f"descubrir_intereses:{direccion(request)}", obtener_settings().limite_consultas_minuto)
        except ErrorClover as e:
            if e.estado_http != 429:
                raise
            return None
    return intereses


@router.get("/descubrir", summary="Feed de videos «Para ti» o «Siguiendo» (C17), por cursor")
def feed(
    pestana: Literal["para_ti", "siguiendo"] = "para_ti",
    persona: LugarPersona = Depends(donde_mira),
    todas: bool = TODAS,
    intereses: list[str] | None = Depends(intereses_sin_cuenta),
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.feed(db, visor, pestana, persona, corte, todas, intereses)


@router.get(
    "/descubrir/intereses", summary="Opciones de intereses y las elegidas (C18; se guardan con PATCH /usuarios/yo)"
)
def intereses(visor: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)) -> Objeto:
    return descubrir.opciones_intereses(db, visor)


@router.get("/videos/{codigo}", summary="Un video público (C17)")
def video(
    codigo: str,
    persona: LugarPersona = Depends(donde_mira),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.detalle(db, codigo, visor, persona)


_RE_RANGO = re.compile(r"^bytes=(\d*)-(\d*)$")


NoneMatch = Annotated[str | None, Header(alias="If-None-Match")]
IfRange = Annotated[str | None, Header(alias="If-Range")]
AnchoFoto = Annotated[
    fotos.Ancho | None,
    Query(description="Ancho en puntos: 320, 800 o 1600 (WebP, sin los datos de la cámara). Sin él, la original"),
]


def _servir(
    db: Session,
    archivo: Archivo,
    flujo: BinaryIO,
    rango: str | None,
    publico: bool,
    if_none_match: str | None = None,
    if_range: str | None = None,
) -> Response:
    etag = fotos.etiqueta(archivo)
    comunes = {"ETag": etag, "Cache-Control": fotos.CACHE_PUBLICA if publico else fotos.CACHE_PRIVADA}
    if fotos.coincide(etag, if_none_match):
        flujo.close()
        return Response(status_code=304, headers=comunes)
    if if_range and if_range.strip() != etag:
        rango = None  # lo que tenía a medias es de otro archivo: va completo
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
    soltar(db)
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
        **comunes,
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
    range_: str | None = Header(None, alias="Range"),
    if_none_match: NoneMatch = None,
    if_range: IfRange = None,
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Response:
    v = descubrir.video_para_contenido(db, codigo, visor)
    archivo, flujo = servicio_video().abrir(db, v.archivo_ref)
    return _servir(db, archivo, flujo, range_, v.estado == "publicado", if_none_match, if_range)


@router.get("/videos/{codigo}/portada", response_class=StreamingResponse, summary="Portada del video")
def portada(
    codigo: str,
    ancho: AnchoFoto = None,
    if_none_match: NoneMatch = None,
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Response:
    v = descubrir.video_para_contenido(db, codigo, visor)
    if not v.portada_ref:
        return Response(status_code=404)
    archivo = archivos.publico(db, v.portada_ref, PROPOSITOS_SERVIBLES)
    return fotos.responder(db, archivo, ancho, publico=v.estado == "publicado", if_none_match=if_none_match)


@router.post("/videos/{codigo}/vistas", summary="Registrar que vi el video (idempotente)")
def vista(
    codigo: str,
    cuerpo: CuerpoVista | None = None,
    usuario: Usuario = Depends(usuario_actual),
    persona: LugarPersona = Depends(donde_mira),
    db: Session = Depends(obtener_db),
) -> Objeto:
    cuerpo = cuerpo or CuerpoVista()
    return descubrir.registrar_vista(db, usuario, codigo, cuerpo.segundos, cuerpo.salida, persona, cuerpo.premio_id)


@router.put("/videos/{codigo}/guardado", summary="Guardar el video (idempotente)")
def guardar(
    codigo: str,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.guardar(db, usuario, codigo)


@router.delete("/videos/{codigo}/guardado", summary="Quitar de guardados (idempotente)")
def quitar_guardado(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return descubrir.quitar_guardado(db, usuario, codigo)


@router.post("/videos/{codigo}/compartidos", summary="Contar un compartido y obtener el texto y el enlace")
def compartir(
    codigo: str,
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.compartir(db, visor, codigo)


@router.put("/videos/{codigo}/no-me-interesa", summary="«No me interesa»: sale de mi feed (idempotente)")
def no_me_interesa(
    codigo: str,
    premio: uuid.UUID | None = Query(None, description="En un combo, el premio que no le interesa: solo baja ese"),
    motivo: Literal["precio", "combo"] | None = Query(
        None, description="Por qué: baja las rifas con boletos de ese precio o más, o las de varios premios"
    ),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.no_me_interesa(db, usuario, codigo, premio, motivo)


@router.delete("/videos/{codigo}/no-me-interesa", summary="Deshacer «No me interesa» (idempotente)")
def deshacer_no_me_interesa(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return descubrir.deshacer_no_me_interesa(db, usuario, codigo)


@router.get("/videos/{codigo}/por-que", summary="«Por qué veo esto»: las razones y qué usamos (C17)")
def por_que(
    codigo: str,
    persona: LugarPersona = Depends(donde_mira),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.por_que(db, codigo, visor, persona)


@router.get("/cuenta/guardados", summary="Mis videos guardados (por cursor)")
def guardados(
    persona: LugarPersona = Depends(donde_mira),
    todas: bool = TODAS,
    corte: comun.Corte = Depends(comun.corte),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return descubrir.mis_guardados(db, usuario, persona, corte, todas)


@router.get("/cuenta/rifas-guardadas", summary="Los códigos de las rifas que guardé")
def rifas_guardadas(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return descubrir.rifas_guardadas(db, usuario)


@router.put("/rifas/{codigo}/guardada", summary="Guardar la rifa, tenga video o no (idempotente)")
def guardar_rifa(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return descubrir.guardar_rifa(db, usuario, codigo)


@router.delete("/rifas/{codigo}/guardada", summary="Quitar la rifa de guardadas (idempotente)")
def quitar_rifa_guardada(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return descubrir.quitar_rifa(db, usuario, codigo)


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
    persona: LugarPersona = Depends(donde_mira),
    todas: bool = TODAS,
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.videos_rifador(db, visor, codigo, persona, corte, todas)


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
def foto(
    codigo: str,
    ancho: AnchoFoto = None,
    if_none_match: NoneMatch = None,
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Response:
    archivo = archivos.publico(db, perfiles.referencia_foto(db, visor, codigo), {PropositoArchivo.FOTO_PERFIL})
    return fotos.responder(db, archivo, ancho, publico=False, if_none_match=if_none_match)


@router.get(
    "/rifas/{codigo}/portada",
    response_class=StreamingResponse,
    summary="Primera foto del premio de una rifa publicada (sin sesión)",
)
def portada_rifa(
    codigo: str, ancho: AnchoFoto = None, if_none_match: NoneMatch = None, db: Session = Depends(obtener_db)
) -> Response:
    return _foto_de_rifa(db, tarjetas.referencia_portada(db, codigo), ancho, if_none_match)


def _foto_de_rifa(db: Session, ref: str, ancho: fotos.Ancho | None, if_none_match: str | None) -> Response:
    archivo = archivos.publico(db, ref, {PropositoArchivo.FOTO_PREMIO})
    return fotos.responder(db, archivo, ancho, publico=True, if_none_match=if_none_match)


@router.get(
    "/rifas/{codigo}/fotos/{n}",
    response_class=StreamingResponse,
    summary="Una foto de una rifa publicada, desde 1 (sin sesión). La ficha trae la lista en `fotos_url`",
)
def foto_rifa(
    codigo: str, n: int, ancho: AnchoFoto = None, if_none_match: NoneMatch = None, db: Session = Depends(obtener_db)
) -> Response:
    return _foto_de_rifa(db, tarjetas.referencia_foto(db, codigo, n), ancho, if_none_match)


@router.get(
    "/rifas/{codigo}/video",
    response_class=StreamingResponse,
    summary="El video del premio de una rifa publicada (sin sesión, admite Range)",
)
def video_del_premio(
    codigo: str,
    range_: str | None = Header(None, alias="Range"),
    if_none_match: NoneMatch = None,
    if_range: IfRange = None,
    db: Session = Depends(obtener_db),
) -> Response:
    ref = video_premio.referencia(db, tarjetas.rifa_publica(db, codigo).id, "video")
    archivo, flujo = archivos.abrir_publico(db, ref, {PropositoArchivo.VIDEO_PREMIO})
    return _servir(db, archivo, flujo, range_, True, if_none_match, if_range)


@router.get(
    "/rifas/{codigo}/video/portada",
    response_class=StreamingResponse,
    summary="La portada del video del premio de una rifa publicada (sin sesión)",
)
def portada_del_video_del_premio(
    codigo: str, ancho: AnchoFoto = None, if_none_match: NoneMatch = None, db: Session = Depends(obtener_db)
) -> Response:
    ref = video_premio.referencia(db, tarjetas.rifa_publica(db, codigo).id, "portada")
    archivo = archivos.publico(db, ref, {video_premio.PROPOSITO_PORTADA})
    return fotos.responder(db, archivo, ancho, publico=True, if_none_match=if_none_match)


@router.get(
    "/rifas/{codigo}/premios/{orden}/fotos/{n}",
    response_class=StreamingResponse,
    summary="Una foto de un premio del combo, desde 1 (sin sesión). Cada premio trae su lista en `fotos_url`",
)
def foto_premio(
    codigo: str,
    orden: int,
    n: int,
    ancho: AnchoFoto = None,
    if_none_match: NoneMatch = None,
    db: Session = Depends(obtener_db),
) -> Response:
    return _foto_de_rifa(db, tarjetas.referencia_foto(db, codigo, n, orden), ancho, if_none_match)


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


@router.put(
    "/seguimientos/{codigo}",
    summary="Seguir a un rifador o a un comprador (idempotente)",
    dependencies=[Depends(limitar("seguimientos"))],
)
def seguir(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return relaciones.seguir(db, usuario, codigo)


@router.delete("/seguimientos/{codigo}", summary="Dejar de seguir (idempotente)")
def dejar_de_seguir(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    return relaciones.dejar_de_seguir(db, usuario, codigo)


TipoPersona = Literal["comprador", "rifador"]


@router.get("/usuarios/{codigo}/seguidores", summary="Quién me sigue (solo el dueño ve la lista), por cursor")
def seguidores(
    codigo: str,
    tipo: TipoPersona | None = Query(None, description="Solo compradores o solo rifadores"),
    sin_seguir: bool = Query(False, description="Solo quienes me siguen y yo no sigo («Seguir también»)"),
    corte: comun.Corte = Depends(comun.corte),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.seguidores(db, usuario, codigo, corte, tipo, sin_seguir)


@router.get("/usuarios/{codigo}/seguidos", summary="A quién sigue (si lo muestra), por cursor")
def seguidos(
    codigo: str,
    tipo: TipoPersona | None = Query(None, description="Solo compradores o solo rifadores"),
    corte: comun.Corte = Depends(comun.corte),
    visor: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.seguidos(db, visor, codigo, corte, tipo)


@router.get("/cuenta/amigos", summary="Mis amigos: compradores que sigo y me siguen, por cursor")
def amigos(
    corte: comun.Corte = Depends(comun.corte),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return perfiles.amigos(db, usuario, corte)


# ---- Comunidad ---------------------------------------------------------------------------------------------


@router.get(
    "/comunidad",
    summary="«Tu gente en Clover»: personas y grupos por rifas, seguidos e intereses en común",
    dependencies=[Depends(limitar("comunidad"))],
)
def ver_comunidad(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Objeto:
    return comunidad.ver(db, usuario)


@router.get(
    "/comunidad/busqueda",
    summary="Buscar un alias o un grupo público",
    dependencies=[Depends(limitar("comunidad_busqueda"))],
)
def buscar_comunidad(
    q: str = Query(..., max_length=40, description="Desde el principio del alias o parte del nombre del grupo"),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return comunidad.buscar(db, usuario, q)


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
