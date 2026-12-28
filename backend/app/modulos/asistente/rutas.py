"""Rutas del asistente: apps (C30, C31, R23, R27), rifador (R28), panel (A16, riesgo de A4 y A13) y ensayo."""

import json
import uuid
from collections.abc import Iterator
from typing import Any, Literal

from fastapi import APIRouter, Depends, Path, Query, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.db import nueva_sesion, obtener_db
from app.core.errores import NoEncontrado
from app.core.limites import limitar
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual
from app.modulos.acceso.modelos import Usuario

from . import automaticas, calidad, riesgo, servicio
from .esquemas import (
    AccionSalida,
    CambioLimite,
    Cierre,
    ConfigAutomaticas,
    Confirmacion,
    ConfirmacionSalida,
    ContenidoEntrada,
    ConversacionSalida,
    Correccion,
    Escalamiento,
    MensajeComprador,
    MensajeSalida,
    NuevaConversacion,
    NuevoMensaje,
    PedidoSugerencias,
    Presentacion,
    Reporte,
    ReporteAutomatica,
    Valoracion,
)
from .modelos import Mensaje

router = APIRouter()
_limite = Depends(limitar("asistente"))
_ver = requiere_permiso("asistente.ver", lectura=True)
_corregir = requiere_permiso("asistente.corregir")
# «Cambiar límite» (A16): mismo permiso que corregir; la matriz de A11 no se toca.
_limites = requiere_permiso("asistente.corregir")
_riesgo_rifas = requiere_permiso("rifas.ver", lectura=True)
_riesgo_videos = requiere_permiso("videos.ver", lectura=True)

TAG_APP = "Asistente · C30 C31 R23 R27"
TAG_RIFADOR = "Asistente · R28 respuestas automáticas"
TAG_PANEL = "Panel · A16 calidad del asistente"


def _uuid(valor: str, que: str = "recurso") -> uuid.UUID:
    try:
        return uuid.UUID(valor)
    except ValueError as e:
        raise NoEncontrado(f"No encontramos ese {que}.") from e


# ---- C30 · C31 · R27 ----------------------------------------------------------------------------------------------


@router.get(
    "/asistente/presentacion",
    response_model=Presentacion,
    tags=[TAG_APP],
    summary="Presentación fija, chips de inicio y línea «es una inteligencia artificial» (C30, R27)",
)
def presentacion(
    app: Literal["compradores", "rifadores"] = Query(...),
    video: bool = Query(False, description="R27 variante B (videos)"),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.presentacion(db, app, usuario, {"video": "si"} if video else None)


@router.post(
    "/asistente/conversaciones",
    response_model=ConversacionSalida,
    status_code=201,
    tags=[TAG_APP],
    summary="Conversación nueva con su presentación (C30 «Conversación nueva», R27 con contexto de la rifa)",
)
def crear_conversacion(
    datos: NuevaConversacion, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return servicio.crear_conversacion(db, usuario, datos.app, datos.contexto.model_dump() if datos.contexto else None)


@router.get("/asistente/conversaciones", tags=[TAG_APP], summary="Tus conversaciones con el asistente (paginado)")
def listar_conversaciones(
    app: Literal["compradores", "rifadores"] = Query(...),
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.listar_conversaciones(db, usuario, app, pag)


@router.get(
    "/asistente/conversaciones/{conversacion_id}",
    response_model=ConversacionSalida,
    tags=[TAG_APP],
    summary="Hilo de una conversación (más nuevos al final; `antes` para cargar los anteriores)",
)
def ver_conversacion(
    conversacion_id: str = Path(..., max_length=40),
    antes: int | None = Query(None, ge=1),
    limite: int = Query(30, ge=1, le=100),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.conversacion(db, usuario, _uuid(conversacion_id, "conversación"), antes, limite)


@router.delete(
    "/asistente/conversaciones/{conversacion_id}",
    status_code=204,
    tags=[TAG_APP],
    summary="Borrar la conversación (R27). Lo ya aplicado a la rifa no cambia",
)
def borrar_conversacion(
    conversacion_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Response:
    servicio.borrar_conversacion(db, usuario, _uuid(conversacion_id, "conversación"))
    return Response(status_code=204)


def _eventos(m: dict[str, Any]) -> Iterator[str]:
    """SSE: el texto ya pasó por los filtros del servidor; se entrega en fragmentos para el «Pensando…»."""

    def ev(nombre: str, datos: Any) -> str:
        return f"event: {nombre}\ndata: {json.dumps(datos, ensure_ascii=False, default=str)}\n\n"

    try:
        yield ev("inicio", {"id": m["id"], "autor": m["autor"]})
        palabras = m["texto"].split(" ")
        for i in range(0, len(palabras), 6):
            yield ev("texto", {"fragmento": " ".join(palabras[i : i + 6]) + (" " if i + 6 < len(palabras) else "")})
        for b in m["bloques"]:
            yield ev("bloque", b)
        yield ev("fin", m)
    except GeneratorExit:  # la app cortó («Detener»): queda marcado
        with nueva_sesion() as db:
            fila = db.get(Mensaje, uuid.UUID(m["id"]))
            if fila is not None:
                fila.interrumpida = True
                db.commit()
        raise


@router.post(
    "/asistente/conversaciones/{conversacion_id}/mensajes",
    response_model=MensajeSalida,
    tags=[TAG_APP],
    summary="Preguntar al asistente. JSON o, con `Accept: text/event-stream`, eventos inicio/texto/bloque/fin",
    responses={200: {"content": {"text/event-stream": {}}}},
)
def preguntar(
    request: Request,
    datos: NuevoMensaje,
    conversacion_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
    _l: None = _limite,
) -> Any:
    m = servicio.responder(db, usuario, _uuid(conversacion_id, "conversación"), datos.texto, datos.adjuntos)
    if "text/event-stream" in request.headers.get("accept", ""):
        return StreamingResponse(_eventos(m), media_type="text/event-stream")
    return m


@router.post(
    "/asistente/mensajes/{mensaje_id}/reporte",
    tags=[TAG_APP],
    summary="Reportar una respuesta del asistente (C30). Llega a A16",
)
def reportar_mensaje(
    datos: Reporte,
    mensaje_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.reportar_mensaje(db, usuario, _uuid(mensaje_id, "mensaje"), datos.motivo_codigo, datos.detalle)


@router.post(
    "/asistente/mensajes/{mensaje_id}/valoracion",
    tags=[TAG_APP],
    summary="«Me sirvió» / «No me sirvió». «No me sirvió» llega a A16 como duda",
)
def valorar(
    datos: Valoracion,
    mensaje_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.valorar_mensaje(db, usuario, _uuid(mensaje_id, "mensaje"), datos.util)


@router.post("/asistente/pausa", tags=[TAG_APP], summary="«Sí, por hoy no»: el asistente no muestra rifas hasta mañana")
def pausar(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return servicio.pausar_hoy(db, usuario)


@router.get(
    "/asistente/acciones/{accion_id}",
    response_model=AccionSalida,
    tags=[TAG_APP],
    summary="Estado de una propuesta (pendiente, confirmada, vencida…)",
)
def ver_accion(
    accion_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.obtener_accion(db, usuario, _uuid(accion_id, "propuesta"))


@router.post(
    "/asistente/acciones/{accion_id}/confirmacion",
    response_model=ConfirmacionSalida,
    tags=[TAG_APP],
    summary="La persona confirma («Sí, reservar», «Sí, cambiar», «Sí, llenar»). Única forma de que algo cambie",
)
def confirmar(
    datos: Confirmacion,
    accion_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    ubicacion = datos.ubicacion.model_dump() if datos.ubicacion else None
    return servicio.confirmar_accion(db, usuario, _uuid(accion_id, "propuesta"), datos.confirmo, ubicacion)


@router.post(
    "/asistente/acciones/{accion_id}/cancelacion",
    response_model=AccionSalida,
    tags=[TAG_APP],
    summary="«Cambiar número» / «Cancelar»: descarta la propuesta",
)
def cancelar(
    accion_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.cancelar_accion(db, usuario, _uuid(accion_id, "propuesta"))


@router.post(
    "/asistente/acciones/{accion_id}/deshacer",
    tags=[TAG_APP],
    summary="R27 «Deshacer»: vuelve a la descripción anterior",
)
def deshacer(
    accion_id: str = Path(..., max_length=40),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.deshacer_accion(db, usuario, _uuid(accion_id, "propuesta"))


# ---- R23 · R28 ----------------------------------------------------------------------------------------------------


@router.post(
    "/asistente/sugerencias-respuesta",
    tags=[TAG_APP],
    summary="R23 · Tres respuestas sugeridas para el rifador. Nunca se envían solas",
)
def sugerencias(
    datos: PedidoSugerencias,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
    _l: None = _limite,
) -> dict[str, Any]:
    return automaticas.sugerencias(
        db, rifador, datos.rifa_codigo, datos.conversacion_id, [m.model_dump() for m in datos.mensajes]
    )


@router.post(
    "/asistente/preguntas/{codigo}/sugerencia",
    tags=[TAG_APP],
    summary="R26 · Una respuesta sugerida para una pregunta pública de mi rifa, o null. Nunca se publica sola",
)
def sugerencia_pregunta(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db), _l: None = _limite
) -> dict[str, Any]:
    return automaticas.sugerencia_pregunta(db, rifador, codigo)


@router.post(
    "/asistente/respuestas-automaticas/reporte",
    tags=[TAG_APP],
    summary="Reportar una respuesta automática (R28 desde el registro, o el comprador que la recibió)",
)
def reportar_automatica(
    datos: ReporteAutomatica, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    registro_id = _uuid(datos.registro_id, "registro") if datos.registro_id else None
    return automaticas.reportar(db, usuario, registro_id, datos.motivo_codigo, datos.detalle, datos.mensaje_id)


@router.get(
    "/rifador/respuestas-automaticas",
    tags=[TAG_RIFADOR],
    summary="R28 · Tus rifas en venta y si tienen respuestas automáticas",
)
def mis_automaticas(rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    items = automaticas.rifas_del_rifador(db, rifador)
    return {
        "items": items,
        "vacio": not items,
        "mensaje_vacio": "Las respuestas automáticas funcionan con rifas en venta. Ahora no tienes ninguna."
        if not items
        else None,
    }


@router.get(
    "/rifador/respuestas-automaticas/registro",
    tags=[TAG_RIFADOR],
    summary="R28 · Registro de todas mis rifas: lo que contestó y lo que me pasó (paginado)",
)
def registro_de_todas(
    rifa: str | None = Query(None, max_length=12, description="Código de una de mis rifas"),
    estado: Literal["respondida", "pasada", "pendiente", "cancelada"] | None = Query(None),
    pag: Paginacion = Depends(paginacion),
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return automaticas.registro(db, rifador, rifa, pag, estado)


@router.get(
    "/rifador/rifas/{codigo}/respuestas-automaticas",
    tags=[TAG_RIFADOR],
    summary="R28 · Configuración por rifa: temas con su ejemplo en vivo, lo que nunca contesta y resumen",
)
def ver_automaticas(
    codigo: str = Path(..., max_length=12), rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return automaticas.configuracion(db, rifador, codigo)


@router.put(
    "/rifador/rifas/{codigo}/respuestas-automaticas",
    tags=[TAG_RIFADOR],
    summary="R28 · Guardar: activar o apagar, cuándo contesta y temas",
)
def guardar_automaticas(
    datos: ConfigAutomaticas,
    codigo: str = Path(..., max_length=12),
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return automaticas.guardar(db, rifador, codigo, datos.activa, datos.modo, list(datos.temas))


@router.get(
    "/rifador/rifas/{codigo}/respuestas-automaticas/registro",
    tags=[TAG_RIFADOR],
    summary="R28 · Registro de lo respondido y lo pasado al rifador (paginado)",
)
def registro_automaticas(
    codigo: str = Path(..., max_length=12),
    estado: Literal["respondida", "pasada", "pendiente", "cancelada"] | None = Query(None),
    pag: Paginacion = Depends(paginacion),
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return automaticas.registro(db, rifador, codigo, pag, estado)


@router.post(
    "/ensayo/asistente/mensaje-comprador",
    tags=["Ensayo"],
    summary="Ensayo: simula que un comprador escribe en el chat de una rifa (sustituto de la mensajería)",
)
def ensayo_mensaje_comprador(
    datos: MensajeComprador, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    if not obtener_settings().permite_herramientas_de_ensayo:
        raise NoEncontrado()
    return automaticas.simular_mensaje_comprador(db, usuario, datos.rifa_codigo, datos.texto)


# ---- A16 ----------------------------------------------------------------------------------------------------------


@router.get("/admin/asistente/casos", tags=[TAG_PANEL], summary="Cola de A16 por pestaña, con filtros y resumen")
def casos(
    estado: Literal["por_revisar", "corregida", "escalada", "cerrada"] = Query("por_revisar"),
    origen: Literal["queja", "duda", "deteccion", "automatica_reportada"] | None = Query(None),
    falla: str | None = Query(None, max_length=40),
    riesgo_: Literal["alto", "medio", "bajo"] | None = Query(None, alias="riesgo"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(_ver),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return calidad.listar(db, estado, origen, falla, riesgo_, pag)


@router.get(
    "/admin/asistente/casos/{codigo}",
    tags=[TAG_PANEL],
    summary="Detalle: qué pasó, conversación, original y borrador, reglas, sugerencia, consumo, historial",
)
def caso(
    codigo: str = Path(..., max_length=16), _: Usuario = Depends(_ver), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return calidad.detalle(db, codigo)


@router.post("/admin/asistente/casos/{codigo}/toma", tags=[TAG_PANEL], summary="Tomar el caso")
def tomar(
    codigo: str = Path(..., max_length=16), actor: Usuario = Depends(_corregir), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return calidad.tomar(db, codigo, actor)


@router.post(
    "/admin/asistente/casos/{codigo}/correccion",
    tags=[TAG_PANEL],
    summary="Guardar corrección (tipo de falla obligatorio; aviso opcional al usuario; pausar tema)",
)
def corregir(
    datos: Correccion,
    codigo: str = Path(..., max_length=16),
    actor: Usuario = Depends(_corregir),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return calidad.corregir(
        db,
        codigo,
        actor,
        datos.texto,
        datos.fallas,
        datos.nota,
        datos.aviso_usuario,
        datos.pausar_tema,
        datos.avisar_rifador,
    )


@router.post(
    "/admin/asistente/casos/{codigo}/escalamiento", tags=[TAG_PANEL], summary="Escalar con destino, motivo y nota"
)
def escalar(
    datos: Escalamiento,
    codigo: str = Path(..., max_length=16),
    actor: Usuario = Depends(_corregir),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return calidad.escalar(db, codigo, actor, datos.destino, datos.motivo_codigo, datos.detalle)


@router.post("/admin/asistente/casos/{codigo}/cierre", tags=[TAG_PANEL], summary="Cerrar sin cambios (con motivo)")
def cerrar(
    datos: Cierre,
    codigo: str = Path(..., max_length=16),
    actor: Usuario = Depends(_corregir),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return calidad.cerrar(db, codigo, actor, datos.motivo_codigo, datos.detalle)


@router.get(
    "/admin/asistente/consumo",
    tags=[TAG_PANEL],
    summary="Consumo por usuario del periodo (mayor uso del límite primero)",
)
def consumo(
    periodo: str | None = Query(None, max_length=7, examples=["2026-12"]),
    tipo: Literal["comprador", "rifador"] | None = Query(None),
    q: str | None = Query(None, max_length=80),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(_ver),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return calidad.consumo(db, periodo, tipo, q, pag)


@router.put(
    "/admin/asistente/consumo/{usuario_id}/limite",
    tags=[TAG_PANEL],
    summary="Cambiar el límite de un usuario hasta fin de mes (motivo obligatorio)",
)
def cambiar_limite(
    datos: CambioLimite,
    usuario_id: str = Path(..., max_length=40),
    actor: Usuario = Depends(_limites),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return calidad.cambiar_limite(
        db, _uuid(usuario_id, "usuario"), actor, datos.limite, datos.motivo_codigo, datos.detalle
    )


# ---- A4 · A13 · señal de riesgo ------------------------------------------------------------------------------------


@router.get(
    "/admin/asistente/riesgo/rifas",
    tags=[TAG_PANEL],
    summary="A4 · Señal de riesgo de varias rifas (para ordenar la cola). Nunca decide",
)
def riesgo_lote(
    codigos: str = Query(..., max_length=1500, description="Códigos separados por coma"),
    _: Usuario = Depends(_riesgo_rifas),
    db: Session = Depends(obtener_db),
) -> list[dict[str, Any]]:
    return riesgo.lote(db, codigos.split(","))


@router.get(
    "/admin/asistente/riesgo/rifas/{codigo}", tags=[TAG_PANEL], summary="A4 · Señal de riesgo de una rifa, explicada"
)
def riesgo_rifa(
    codigo: str = Path(..., max_length=12), _: Usuario = Depends(_riesgo_rifas), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    from app.modulos.rifas import ciclo

    return riesgo.evaluar_rifa(db, ciclo.obtener(db, codigo))


@router.post(
    "/admin/asistente/riesgo/contenido",
    tags=[TAG_PANEL],
    summary="A13 · Revisión previa de un video (texto y subtítulos) contra las reglas de contenido",
)
def riesgo_contenido(
    datos: ContenidoEntrada, _: Usuario = Depends(_riesgo_videos), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return riesgo.contenido(db, datos.texto, datos.subtitulos, datos.rifa_codigo)
