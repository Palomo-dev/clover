"""Rutas de las apps (compradores y rifadores): bandeja, conversaciones, mensajes, tiempo real, grupos, canal,
reportes y sanciones propias. Rutas delgadas: la lógica está en los servicios del módulo."""

from collections.abc import Iterator
from typing import Any, BinaryIO

from fastapi import APIRouter, Depends, Header, Query, Request, Response, WebSocket
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.db import obtener_db, soltar
from app.core.errores import ErrorClover, NoAutenticado
from app.core.limites import limitar
from app.modulos.acceso.dependencias import token_actual, usuario_actual, usuario_opcional, usuario_para_apelar
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import fotos
from app.modulos.archivos.modelos import Archivo
from app.modulos.social_mensajes import (
    canal,
    decisiones,
    entrada_grupos,
    esquemas,
    grupos,
    perfil_comprador,
    reglas,
    reportes,
    servicio,
    solicitudes,
    tiempo_real,
)
from app.modulos.social_mensajes.modelos import Conversacion, Mensaje

router = APIRouter(tags=["Mensajes · conversaciones"])
router_grupos = APIRouter(tags=["Mensajes · grupos y canal"])
router_reportes = APIRouter(tags=["Mensajes · reportes y sanciones"])


# ---- Bandeja y conversaciones (C24, C25, R22, R23) ------------------------------------------------------------


@router.get("/mensajes/bandeja", summary="Bandeja de conversaciones (C24, R22)")
def bandeja(
    filtro: str = Query("todos", description="todos · rifadores · compradores · grupos · canales"),
    q: str | None = Query(None, max_length=80, description="Busca por nombre o mensaje"),
    archivadas: bool = Query(False),
    request: Request = None,  # type: ignore[assignment]
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    if q:
        limitar("mensajes_busqueda")(request)  # la búsqueda es la parte cara: con límite por IP
    items = servicio.bandeja(db, usuario, filtro, q, archivadas)
    return {"items": items, "total": len(items)}


@router.get("/mensajes/contador", summary="No leídos para la barra de pestañas (C24, R22, R6)")
def contador(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return servicio.contador(db, usuario)


@router.post(
    "/mensajes/revision",
    summary="Qué ocultaría el filtro antes de enviar (C25, R23)",
    dependencies=[Depends(limitar("mensajes_revision"))],
)
def revision(cuerpo: esquemas.Revision, usuario: Usuario = Depends(usuario_actual)) -> dict[str, Any]:
    return servicio.revision(cuerpo.texto)


@router.get("/mensajes/novedades", summary="Respaldo por consulta del tiempo real")
def novedades(
    despues: int = Query(0, ge=0, description="Última secuencia recibida"),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.novedades(db, usuario, despues)


@router.get(
    "/mensajes/eventos",
    response_class=StreamingResponse,
    summary="Tiempo real por SSE (mensajes nuevos de mis conversaciones)",
    responses={200: {"content": {"text/event-stream": {}}}},
)
def eventos(
    request: Request,
    despues: int | None = Query(None, ge=0),
    ultimo_evento: str | None = Header(None, alias="Last-Event-ID"),
    token: str | None = Depends(token_actual),
) -> StreamingResponse:
    # Sin sesión de base por dependencia: un flujo abierto no retiene conexiones del pool.
    usuario_id, problema = tiempo_real.autenticar_sse(token)
    if problema == "expulsado":
        raise ErrorClover("CUENTA_EXPULSADA", "Tu cuenta está cerrada por una expulsión.", 403)
    if problema == "no_autenticado" or usuario_id is None:
        raise NoAutenticado()
    if not tiempo_real.hay_cupo(usuario_id):
        raise ErrorClover(
            "DEMASIADAS_CONEXIONES",
            "Ya tienes otras conexiones en vivo abiertas. Cierra alguna e intenta de nuevo.",
            429,
        )
    if despues is None and ultimo_evento and ultimo_evento.isdigit():
        despues = int(ultimo_evento)
    return StreamingResponse(
        tiempo_real.flujo_sse(usuario_id, token or "", request, despues),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


@router.websocket("/mensajes/tiempo-real")
async def tiempo_real_ws(ws: WebSocket) -> None:
    """Primer mensaje: {"tipo": "autenticar", "token": "…", "despues": n}. Ver tiempo_real.py."""
    await tiempo_real.websocket(ws)


@router.get(
    "/mensajes/adjuntos/{referencia}",
    response_class=StreamingResponse,
    summary="Foto de un mensaje (solo para quien está en la conversación)",
    responses={200: {"content": {"image/*": {}}}},
)
def adjunto(
    referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> StreamingResponse:
    archivo, flujo = servicio.abrir_adjunto(db, usuario, referencia)
    soltar(db)
    return _servir_foto(archivo, flujo)


def _servir_foto(archivo: Archivo, flujo: BinaryIO) -> StreamingResponse:
    def partes() -> Iterator[bytes]:
        try:
            while parte := flujo.read(256 * 1024):
                yield parte
        finally:
            flujo.close()

    return StreamingResponse(
        partes(),
        media_type=archivo.tipo_contenido,
        headers={
            "Content-Length": str(archivo.tamano),
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "Cache-Control": "private, no-store",
        },
    )


@router.post(
    "/conversaciones",
    summary="Abrir un chat uno a uno (C25, R23; desde C19, C22, C28)",
    dependencies=[Depends(limitar("conversaciones_abrir"))],
)
def abrir(
    cuerpo: esquemas.AbrirConversacion,
    response: Response,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    conv, creada = servicio.abrir(db, usuario, cuerpo.usuario_id, cuerpo.rifa_codigo)
    response.status_code = 201 if creada else 200
    return {**servicio.detalle(db, usuario, str(conv.id)), "creada": creada}


@router.get("/conversaciones/{ident}", summary="Encabezado, tarjeta de la rifa y si puedes escribir")
def detalle(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return servicio.detalle(db, usuario, ident)


@router.get(
    "/conversaciones/{ident}/comprador",
    response_model=esquemas.CompradorDelChat,
    summary="Quien me escribe, visto por el rifador: alias y lo que compró en mis rifas (R23)",
)
def comprador_del_chat(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return perfil_comprador.ver(db, usuario, ident)


@router.get("/conversaciones/{ident}/mensajes", summary="Mensajes con cursor (antes / despues)")
def mensajes(
    ident: str,
    antes: int | None = Query(None, ge=0),
    despues: int | None = Query(None, ge=0),
    limite: int = Query(30, ge=1, le=servicio.LIMITE_PAGINA),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.mensajes(db, usuario, ident, antes, despues, limite)


def _mensaje_enviado(db: Session, m: Mensaje, usuario: Usuario) -> dict[str, Any]:
    conv = db.get(Conversacion, m.conversacion_id)
    return servicio.salidas(db, [m], usuario.id, con_lecturas=True, conv=conv)[0]  # `lo_vieron`: solo en un canal


@router.post("/conversaciones/{ident}/mensajes", summary="Enviar un mensaje (filtro de contacto y pago en el servidor)")
def enviar(
    ident: str,
    cuerpo: esquemas.NuevoMensaje,
    response: Response,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    m, nuevo = servicio.enviar(db, usuario, ident, cuerpo.texto, cuerpo.adjuntos, cuerpo.rifa_codigo, cuerpo.id_cliente)
    response.status_code = 201 if nuevo else 200
    return _mensaje_enviado(db, m, usuario)


@router.post("/conversaciones/{ident}/lectura", summary="Marcar como leído hasta una secuencia")
def lectura(
    ident: str, cuerpo: esquemas.Lectura, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return servicio.marcar_leido(db, usuario, ident, cuerpo.hasta)


@router.patch("/conversaciones/{ident}/ajustes", summary="Silenciar, archivar o marcar como no leída")
def ajustes(
    ident: str, cuerpo: esquemas.Ajustes, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return servicio.ajustes(db, usuario, ident, cuerpo.model_dump(exclude_none=True))


# ---- Solicitudes de mensaje (C24, C25) -------------------------------------------------------------------------


@router.get("/mensajes/solicitudes", summary="Solicitudes de mensaje que me llegaron")
def solicitudes_mensaje(
    usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return solicitudes.listar(db, usuario)


@router.post("/mensajes/solicitudes/{ident}/aceptacion", summary="Aceptar: queda como un chat normal")
def aceptar_solicitud(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return solicitudes.aceptar(db, usuario, ident)


@router.post("/mensajes/solicitudes/{ident}/rechazo", status_code=204, summary="«No, gracias»: no se le avisa a nadie")
def rechazar_solicitud(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    solicitudes.rechazar(db, usuario, ident)
    return Response(status_code=204)


@router.post("/mensajes/solicitudes/{ident}/bloqueo", summary="Rechazar y bloquear a quien la mandó")
def bloquear_solicitud(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return solicitudes.bloquear(db, usuario, ident)


# ---- Grupos (C26, C27, R25) ------------------------------------------------------------------------------------


@router_grupos.get("/grupos", summary="Mis grupos (R25) con su rol y el límite de grupos creados")
def mis_grupos(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return grupos.mis_grupos(db, usuario)


@router_grupos.post("/grupos", status_code=201, summary="Crear un grupo (C27, R25)")
def crear_grupo(
    cuerpo: esquemas.NuevoGrupo, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return grupos.crear(db, usuario, cuerpo.model_dump())


@router_grupos.get("/grupos/invitaciones", summary="Mis invitaciones pendientes")
def mis_invitaciones(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    items = grupos.mis_invitaciones(db, usuario)
    return {"items": items, "total": len(items)}


@router_grupos.get(
    "/grupos/enlace/{codigo}",
    summary="Vista previa de un enlace de invitación. Sin sesión: nombre, tema, descripción y cuántas personas",
    dependencies=[Depends(limitar("grupos_enlace", 20))],
)
def vista_enlace(
    codigo: str, usuario: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return entrada_grupos.vista_enlace(db, usuario, codigo)


@router_grupos.get(
    "/grupos/publicos",
    summary="Buscar grupos públicos por nombre o categoría",
    dependencies=[Depends(limitar("grupos_publicos"))],
)
def grupos_publicos(
    q: str | None = Query(None, max_length=40, description="Parte del nombre (3 letras o más)"),
    categoria: str | None = Query(None, max_length=40, description="Grupo de interés del catálogo"),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return entrada_grupos.publicos(db, usuario, q, categoria)


@router_grupos.get(
    "/grupos/para-invitar",
    summary="Mis grupos para invitar a una persona, y en cuáles ya está",
    dependencies=[Depends(limitar("grupos_para_invitar"))],
)
def grupos_para_invitar(
    persona: str = Query(..., alias="usuario", max_length=40, description="uuid o código «US-100214»"),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return entrada_grupos.para_invitar(db, usuario, persona)


@router_grupos.get("/grupos/{ident}", summary="Detalle del grupo (C26)")
def grupo(ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return grupos.detalle(db, usuario, ident)


@router_grupos.patch("/grupos/{ident}", summary="Editar el grupo (administradores)")
def editar_grupo(
    ident: str,
    cuerpo: esquemas.CambiosGrupo,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return grupos.editar(db, usuario, ident, cuerpo.model_dump(exclude_unset=True))


@router_grupos.get("/grupos/{ident}/miembros", summary="Pestaña «Miembros» (C26)")
def miembros(
    ident: str,
    q: str | None = Query(None, max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    items = grupos.miembros(db, usuario, ident, q)
    return {"items": items, "total": len(items)}


@router_grupos.get("/grupos/{ident}/rifas", summary="Pestaña «Rifas compartidas» (C26)")
def rifas_compartidas(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    items = grupos.rifas_compartidas(db, usuario, ident)
    return {"items": items, "total": len(items)}


@router_grupos.post("/grupos/{ident}/rifas", status_code=201, summary="Compartir una rifa en el grupo")
def compartir_rifa(
    ident: str,
    cuerpo: esquemas.CompartirRifa,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return grupos.compartir_rifa(db, usuario, ident, cuerpo.rifa_codigo, cuerpo.id_cliente)


@router_grupos.post("/grupos/{ident}/invitaciones", summary="Invitar desde a quién sigues")
def invitar(
    ident: str, cuerpo: esquemas.Invitar, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return grupos.invitar(db, usuario, ident, cuerpo.usuarios)


@router_grupos.post(
    "/grupos/{ident}/union",
    summary="Aceptar la invitación, o pedir entrar por enlace, a un grupo público o como seguidor",
    dependencies=[Depends(limitar("grupos_union"))],
)
def unirse(
    ident: str, cuerpo: esquemas.Unirse, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return entrada_grupos.unirse(db, usuario, ident, cuerpo.enlace)


@router_grupos.delete("/grupos/{ident}/solicitud", status_code=204, summary="Retirar mi solicitud para entrar")
def cancelar_solicitud_grupo(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    entrada_grupos.cancelar_solicitud(db, usuario, ident)
    return Response(status_code=204)


@router_grupos.get("/grupos/{ident}/solicitudes", summary="Quién pide entrar (administradores)")
def solicitudes_grupo(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return entrada_grupos.solicitudes(db, usuario, ident)


@router_grupos.post("/grupos/{ident}/solicitudes/{persona}/aceptacion", summary="Aceptar a quien pide entrar")
def aceptar_solicitud_grupo(
    ident: str, persona: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return entrada_grupos.aceptar(db, usuario, ident, persona)


@router_grupos.post(
    "/grupos/{ident}/solicitudes/{persona}/rechazo", status_code=204, summary="No aceptar a quien pide entrar"
)
def rechazar_solicitud_grupo(
    ident: str, persona: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    entrada_grupos.rechazar(db, usuario, ident, persona)
    return Response(status_code=204)


@router_grupos.get("/grupos/{ident}/invitables", summary="A quién puedo invitar: a quienes sigo, o mis seguidores")
def invitables(
    ident: str,
    q: str | None = Query(None, max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return entrada_grupos.invitables(db, usuario, ident, q)


@router_grupos.get(
    "/grupos/{ident}/foto",
    response_class=StreamingResponse,
    summary="Foto del grupo (miembros, invitados y quien tenga el enlace; todos si es público)",
    responses={200: {"content": {"image/*": {}}}},
)
def foto_grupo(
    ident: str,
    enlace: str | None = Query(None, max_length=12),
    ancho: fotos.Ancho | None = Query(None, description="320, 800 o 1600 (WebP). Sin él, la original"),
    if_none_match: str | None = Header(None, alias="If-None-Match"),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Response:
    archivo = entrada_grupos.foto(db, usuario, ident, enlace)
    return fotos.responder(db, archivo, ancho, publico=False, if_none_match=if_none_match)


@router_grupos.post("/grupos/{ident}/cierre", status_code=204, summary="Cerrar el grupo para siempre (creador)")
def cerrar_grupo(ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Response:
    grupos.cerrar(db, usuario, ident)
    return Response(status_code=204)


@router_grupos.post("/grupos/{ident}/invitacion/rechazo", status_code=204, summary="Rechazar una invitación")
def rechazar_invitacion(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    grupos.rechazar_invitacion(db, usuario, ident)
    return Response(status_code=204)


@router_grupos.post(
    "/grupos/{ident}/enlace", summary="Generar otro enlace de invitación, con vencimiento; el anterior deja de servir"
)
def nuevo_enlace(
    ident: str,
    cuerpo: esquemas.NuevoEnlace | None = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return grupos.regenerar_enlace(db, usuario, ident, cuerpo.dias if cuerpo else None)


@router_grupos.delete("/grupos/{ident}/enlace", status_code=204, summary="Revocar el enlace (administradores)")
def revocar_enlace(
    ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    grupos.revocar_enlace(db, usuario, ident)
    return Response(status_code=204)


@router_grupos.delete(
    "/grupos/{ident}/miembros/{miembro}", status_code=204, summary="Quitar del grupo (administradores)"
)
def quitar(
    ident: str, miembro: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    grupos.quitar(db, usuario, ident, miembro)
    return Response(status_code=204)


@router_grupos.patch("/grupos/{ident}/miembros/{miembro}", summary="Nombrar o quitar administrador (creador)")
def cambiar_rol(
    ident: str,
    miembro: str,
    cuerpo: esquemas.CambioRol,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return grupos.cambiar_rol(db, usuario, ident, miembro, cuerpo.rol)


@router_grupos.post("/grupos/{ident}/salida", status_code=204, summary="Salir del grupo")
def salir(ident: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Response:
    grupos.salir(db, usuario, ident)
    return Response(status_code=204)


# ---- Canal de la rifa (C28, R24) -------------------------------------------------------------------------------


@router_grupos.get("/rifas/{codigo}/canal", summary="Canal de la rifa: compradores con boleto y su rifador (C28, R24)")
def ver_canal(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return canal.abrir(db, usuario, codigo)


@router_grupos.post("/rifador/rifas/{codigo}/canal/novedades", status_code=201, summary="Publicar una novedad (R24)")
def publicar_novedad(
    codigo: str,
    cuerpo: esquemas.NuevaNovedad,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    m = canal.publicar_novedad(db, usuario, codigo, cuerpo.texto, cuerpo.titulo, cuerpo.foto_ref, cuerpo.id_cliente)
    return _mensaje_enviado(db, m, usuario)


@router_grupos.delete(
    "/rifador/rifas/{codigo}/canal/novedades/{mensaje_id}", status_code=204, summary="Borrar una novedad (R24)"
)
def borrar_novedad(
    codigo: str, mensaje_id: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    canal.borrar_novedad(db, usuario, codigo, mensaje_id)
    return Response(status_code=204)


# ---- Reportar (C29) y sanciones propias -------------------------------------------------------------------------


@router_reportes.get("/reportes/motivos", summary="Motivos de C29 para un tipo")
def motivos_reporte(tipo: str | None = Query(None), usuario: Usuario = Depends(usuario_actual)) -> dict[str, Any]:
    return {"items": reglas.motivos_para(tipo), "emergencia": sorted(reglas.MOTIVOS_EMERGENCIA)}


@router_reportes.get("/reportes/estado", summary="¿Ya reportaste esto? (C29 «Ya reportado»)")
def estado_reporte(
    objeto_tipo: str, objeto_id: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return reportes.estado(db, usuario, objeto_tipo, objeto_id)


@router_reportes.post(
    "/reportes", status_code=201, summary="Reportar un mensaje, conversación, grupo, canal, perfil o video (C29)"
)
def reportar(
    cuerpo: esquemas.NuevoReporte, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    salida = reportes.crear(db, usuario, cuerpo.model_dump())
    if cuerpo.bloquear and not salida["bloqueo_aplicado"]:
        salida["bloquear_con"] = "PUT /bloqueos/{codigo} (módulo de perfiles)"
    return salida


@router_reportes.get("/cuenta/sanciones", summary="Mis sanciones, su efecto y si puedo apelar")
def mis_sanciones(usuario: Usuario = Depends(usuario_para_apelar), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return decisiones.mias(db, usuario)


@router_reportes.post(
    "/cuenta/sanciones/{codigo}/apelacion", status_code=201, summary="Apelar una sanción (una vez, dentro del plazo)"
)
def apelar(
    codigo: str,
    cuerpo: esquemas.Apelar,
    usuario: Usuario = Depends(usuario_para_apelar),  # la sesión de un expulsado sirve solo aquí y para ver la sanción
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    a = decisiones.apelar(db, usuario, codigo, cuerpo.texto)
    return {"codigo": a.codigo, "estado": a.estado, "vence_en": a.vence_en}
