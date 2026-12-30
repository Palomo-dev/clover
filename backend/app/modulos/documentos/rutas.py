"""Rutas de descarga. Cada lista dice qué hay (`disponible`), en qué formatos y dónde (`ruta`).

Con varios formatos, `ruta` termina en el primero: los demás se piden cambiando la extensión.
"""

import uuid
from datetime import date
from hashlib import sha256
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.db import obtener_db
from app.core.limites import limitar
from app.core.memoria import Memoria
from app.modulos.acceso import permisos
from app.modulos.acceso.dependencias import (
    requiere_exportar,
    requiere_permiso,
    solo_rifador,
    usuario_actual,
    usuario_opcional,
)
from app.modulos.acceso.modelos import Usuario
from app.modulos.dinero_entrega.finanzas import Filtros
from app.modulos.dinero_entrega.rutas import filtros_finanzas
from app.modulos.documentos import de_control, de_finanzas, de_garantias, de_panel, de_rifador, servicio
from app.modulos.documentos.servicio import TIPOS, Listo

router = APIRouter(tags=["Documentos"])
pruebas_router = APIRouter(tags=["Documentos"])  # solo si `transparencia` está activo
respaldo_router = APIRouter(tags=["Documentos"])  # solo si `respaldo` está activo
regalos_router = APIRouter(tags=["Documentos"])  # solo si `regalos` está activo
control_router = APIRouter(tags=["Documentos"])  # solo si `juego_responsable` está activo

ver_autorizaciones = requiere_permiso("autorizaciones.ver", lectura=True)
ver_finanzas = requiere_permiso("finanzas.ver", lectura=True)
ver_rifas = requiere_permiso("rifas.ver", "autorizaciones.ver", "finanzas.ver", "sorteos.ver", lectura=True)
ver_aprobaciones = requiere_permiso("tablero.ver", "configuracion.ver", lectura=True)
ver_sorteos = requiere_permiso("sorteos.ver", lectura=True)
ver_entregas = requiere_permiso("entregas.ver", lectura=True)
ver_respaldos = requiere_permiso("respaldos.ver", lectura=True)
ver_juego = requiere_permiso("juego.ver", lectura=True)
gestionar_juego = requiere_permiso("juego.gestionar")


class DocumentoSalida(BaseModel):
    clave: str = Field(examples=["reporte_ventas"])
    titulo: str
    detalle: str = Field(description="Qué trae o, si todavía no se puede bajar, por qué")
    formatos: list[str] = Field(examples=[["pdf", "xlsx", "csv"]])
    disponible: bool
    ruta: str = Field(description="En el primer formato. Los otros: la misma ruta con otra extensión")


class ListaDocumentos(BaseModel):
    documentos: list[DocumentoSalida]


PremioDelCombo = Annotated[uuid.UUID | None, Query(description="Id del premio, en un combo")]
Intento = Annotated[int | None, Query(ge=1, le=99, description="Qué sorteo; sin él, el último")]


# Hacer un PDF gasta procesador, y estos los puede pedir cualquiera sin ingresar.
_ritmo = [Depends(limitar("documentos_publicos", 30))]


def _baja(*formatos: str) -> dict[str, Any]:
    """Cómo se ve la respuesta en el contrato: un archivo, no un JSON."""
    contenido = {TIPOS[f].split(";")[0]: {"schema": {"type": "string", "format": "binary"}} for f in formatos}
    return {"response_class": Response, "responses": {200: {"content": contenido, "description": "El archivo"}}}


# Los públicos ya armados: el reglamento de una rifa lo descarga mucha gente y siempre es el mismo.
_publicos: Memoria[bytes] = Memoria(maximo=60)


def _archivo(listo: Listo) -> Response:
    return Response(
        _publicos.dar(sha256(listo.huella.encode()).digest(), listo.hacer) if listo.huella else listo.hacer(),
        media_type=listo.tipo,
        headers={"Content-Disposition": f'attachment; filename="{listo.nombre}"', "Cache-Control": "private, no-store"},
    )


def _lista(filas: list[dict[str, Any]]) -> ListaDocumentos:
    return ListaDocumentos(documentos=[DocumentoSalida(**f) for f in filas])


# ---- Quien compra --------------------------------------------------------------------------------------------------


@router.get(
    "/pagos/{referencia}/documentos", response_model=ListaDocumentos, summary="Qué se puede descargar de un pago (C6)"
)
def documentos_pago(
    referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> ListaDocumentos:
    return _lista(servicio.lista_pago(db, servicio.pago_propio(db, referencia, usuario)))


@router.get("/pagos/{referencia}/comprobante.pdf", summary="Comprobante de compra (C6)", **_baja("pdf"))
def comprobante_compra(
    referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(servicio.comprobante_compra(db, servicio.pago_propio(db, referencia, usuario)))


@router.get("/pagos/{referencia}/boletos.pdf", summary="Todos los boletos de una compra (C6, C8)", **_baja("pdf"))
def boletos_compra(
    referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(servicio.boletos_compra(db, servicio.pago_propio(db, referencia, usuario)))


@router.get("/pagos/{referencia}/devolucion.pdf", summary="Comprobante de devolución (C6)", **_baja("pdf"))
def devolucion(
    referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(servicio.comprobante_devolucion(db, servicio.pago_propio(db, referencia, usuario)))


@router.get(
    "/premios/{boleto_id}/documentos", response_model=ListaDocumentos, summary="Qué se puede descargar del premio (C14)"
)
def documentos_premio(
    boleto_id: uuid.UUID, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> ListaDocumentos:
    filas = servicio.lista_premio(db, usuario, boleto_id)
    db.commit()  # pudo crear la entrega que faltaba
    return _lista(filas)


@router.get("/premios/{boleto_id}/acta.pdf", summary="Acta de entrega del premio (C14)", **_baja("pdf"))
def acta_entrega(
    boleto_id: uuid.UUID,
    premio: PremioDelCombo = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Response:
    return _archivo(servicio.acta_entrega(db, usuario, boleto_id, premio))


@router.get(
    "/premios/{boleto_id}/declaracion.pdf", summary="Declaración jurada, para imprimir y firmar (C14)", **_baja("pdf")
)
def declaracion(
    boleto_id: uuid.UUID,
    premio: PremioDelCombo = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Response:
    return _archivo(servicio.declaracion(db, usuario, boleto_id, premio))


@router.get("/cuenta/reclamos/{numero}/respuesta.pdf", summary="Respuesta a un reclamo (C16)", **_baja("pdf"))
def respuesta_reclamo(
    numero: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(servicio.respuesta_reclamo(db, usuario, "comprador", numero))


@router.get("/cuenta/autorizaciones.pdf", summary="Lo que la persona aceptó y cuándo (C16)", **_baja("pdf"))
def autorizaciones(usuario: Usuario = Depends(usuario_actual)) -> Response:
    return _archivo(servicio.autorizaciones(usuario))


# ---- Público -------------------------------------------------------------------------------------------------------


@router.get(
    "/rifas/{codigo}/documentos", response_model=ListaDocumentos, summary="Documentos públicos de una rifa (C2, C11)"
)
def documentos_rifa(codigo: str, db: Session = Depends(obtener_db)) -> ListaDocumentos:
    return _lista(servicio.lista_publica(db, codigo))


@router.get(
    "/rifas/{codigo}/reglamento.pdf",
    summary="Reglamento de una rifa publicada (C2)",
    dependencies=_ritmo,
    **_baja("pdf"),
)
def reglamento_publico(codigo: str, db: Session = Depends(obtener_db)) -> Response:
    return _archivo(servicio.reglamento(db, servicio.catalogo_publico.rifa_publica(db, codigo)))


@router.get(
    "/rifas/{codigo}/acta-resultado.pdf",
    summary="Acta del resultado confirmado (C11)",
    dependencies=_ritmo,
    **_baja("pdf"),
)
def acta_resultado(
    codigo: str,
    intento: Intento = None,
    usuario: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> Response:
    r = servicio.catalogo_publico.rifa_publica(db, codigo)
    return _archivo(servicio.acta_resultado(db, r, usuario, intento))


@router.get(
    "/legales/{cual}.pdf",
    summary="Términos, términos de rifadores y política de datos (C16)",
    dependencies=_ritmo,
    **_baja("pdf"),
)
def legal(cual: Literal["terminos", "terminos-rifadores", "politica-datos"]) -> Response:
    return _archivo(servicio.legal(cual))


# ---- Quien rifa ----------------------------------------------------------------------------------------------------


@router.get(
    "/rifador/rifas/{codigo}/documentos",
    response_model=ListaDocumentos,
    summary="Qué se puede descargar de mi rifa (R14, R17)",
)
def documentos_rifador(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> ListaDocumentos:
    return _lista(de_rifador.lista(db, de_rifador.propia(db, codigo, rifador), rifador))


@router.get("/rifador/rifas/{codigo}/reglamento.pdf", summary="Reglamento de mi rifa (R11)", **_baja("pdf"))
def reglamento_rifador(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(servicio.reglamento(db, de_rifador.propia(db, codigo, rifador)))


@router.get("/rifador/rifas/{codigo}/afiche.pdf", summary="Afiche con QR (R14)", **_baja("pdf"))
def afiche(codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Response:
    return _archivo(de_rifador.afiche(db, de_rifador.propia(db, codigo, rifador)))


@router.get("/rifador/rifas/{codigo}/numeros-disponibles.pdf", summary="Números por vender (R14)", **_baja("pdf"))
def numeros_disponibles(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(de_rifador.numeros_disponibles(db, de_rifador.propia(db, codigo, rifador)))


@router.get(
    "/rifador/rifas/{codigo}/comprobante-publicacion.pdf",
    summary="Comprobante del pago para publicar (R12)",
    **_baja("pdf"),
)
def comprobante_publicacion(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(de_rifador.comprobante_publicacion(db, de_rifador.propia(db, codigo, rifador)))


@router.get(
    "/rifador/rifas/{codigo}/reporte-ventas.{formato}",
    summary="Reporte de ventas, con alias (R14)",
    **_baja("pdf", "xlsx", "csv"),
)
def reporte_ventas(
    codigo: str,
    formato: Literal["pdf", "xlsx", "csv"],
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Response:
    return _archivo(de_rifador.reporte_ventas(db, de_rifador.propia(db, codigo, rifador), formato))


@router.get(
    "/rifador/rifas/{codigo}/reporte-previo.{formato}",
    summary="Reporte antes del sorteo, con alias (R15)",
    **_baja("pdf", "xlsx"),
)
def reporte_previo(
    codigo: str,
    formato: Literal["pdf", "xlsx"],
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Response:
    return _archivo(de_rifador.reporte_previo(db, de_rifador.propia(db, codigo, rifador), formato))


@router.get("/rifador/rifas/{codigo}/liquidacion.pdf", summary="Liquidación (R17)", **_baja("pdf"))
def liquidacion(codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Response:
    return _archivo(de_rifador.liquidacion(db, de_rifador.propia(db, codigo, rifador), rifador))


@router.get("/rifador/rifas/{codigo}/acta-entrega.pdf", summary="Acta de entrega de un premio (R16)", **_baja("pdf"))
def acta_entrega_rifador(
    codigo: str,
    premio: PremioDelCombo = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Response:
    """Con el nombre de quien ganó y su documento terminado en…, nunca completo."""
    return _archivo(de_rifador.acta_entrega(db, de_rifador.propia(db, codigo, rifador), premio))


@router.get("/rifador/rifas/{codigo}/transferencia.pdf", summary="Comprobante de transferencia (R17)", **_baja("pdf"))
def transferencia(codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Response:
    return _archivo(de_rifador.transferencia(db, de_rifador.propia(db, codigo, rifador), rifador))


@router.get("/rifador/extracto", tags=["Documentos"], summary="Extracto de pagos: las mismas cifras del PDF (R17)")
def extracto_datos(
    desde: date | None = None,
    hasta: date | None = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return de_rifador.extracto_datos(db, rifador, desde, hasta)


@router.get("/rifador/extracto.{formato}", summary="Extracto de pagos (R17)", **_baja("pdf", "xlsx"))
def extracto(
    formato: Literal["pdf", "xlsx"],
    desde: date | None = Query(None, description="Sin él, el primer día del mes de «hasta»"),
    hasta: date | None = Query(None, description="Sin él, hoy"),
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Response:
    return _archivo(de_rifador.extracto(db, rifador, desde, hasta, formato))


@router.get("/rifador/soporte/{numero}/respuesta.pdf", summary="Respuesta a un caso de soporte (R18)", **_baja("pdf"))
def respuesta_soporte(
    numero: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Response:
    return _archivo(servicio.respuesta_reclamo(db, rifador, "rifador", numero))


# ---- Panel: con datos personales, todo a la bitácora ---------------------------------------------------------------


@router.get(
    "/admin/rifas/{codigo}/documentos", response_model=ListaDocumentos, summary="Documentos para la autoridad (A3, A5)"
)
def documentos_panel(
    codigo: str, lector: Usuario = Depends(ver_rifas), db: Session = Depends(obtener_db)
) -> ListaDocumentos:
    return _lista(de_panel.lista(db, de_panel.rifa(db, codigo, lector), lector))


@router.get(
    "/admin/rifas/{codigo}/solicitud-autorizacion.pdf",
    summary="Solicitud de autorización ante el operador (A5)",
    **_baja("pdf"),
)
def solicitud(
    codigo: str, lector: Usuario = Depends(ver_autorizaciones), db: Session = Depends(obtener_db)
) -> Response:
    r = de_panel.rifa(db, codigo, lector)
    respuesta = _archivo(de_panel.solicitud(db, r))
    de_panel.anotar(db, lector, "rifa", r.codigo, "solicitud_autorizacion")
    return respuesta


@router.get("/admin/rifas/{codigo}/derechos.pdf", summary="Comprobante de derechos de explotación (A7)", **_baja("pdf"))
def derechos(codigo: str, lector: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)) -> Response:
    r = de_panel.rifa(db, codigo, lector)
    respuesta = _archivo(de_panel.derechos(db, r))
    de_panel.anotar(db, lector, "rifa", r.codigo, "derechos")
    return respuesta


@router.get(
    "/admin/rifas/{codigo}/reporte-previo-autoridad.{formato}",
    summary="Reporte antes del sorteo, con nombres y documento terminado en… (A6)",
    **_baja("pdf", "xlsx"),
)
def reporte_previo_autoridad(
    codigo: str,
    formato: Literal["pdf", "xlsx"],
    lector: Usuario = Depends(ver_sorteos),
    db: Session = Depends(obtener_db),
) -> Response:
    r = de_panel.rifa(db, codigo, lector)
    respuesta = _archivo(
        de_rifador.reporte_previo(db, r, formato, para_autoridad=True, quien=de_panel.quien_exporta(lector))
    )
    de_panel.anotar(db, lector, "rifa", r.codigo, "reporte_previo_autoridad", formato)
    return respuesta


@router.get("/admin/rifas/{codigo}/acta-entrega.pdf", summary="Acta de entrega de un premio (A8, A12)", **_baja("pdf"))
def acta_entrega_panel(
    codigo: str,
    premio: PremioDelCombo = None,
    lector: Usuario = Depends(ver_entregas),
    db: Session = Depends(obtener_db),
) -> Response:
    r = de_panel.rifa(db, codigo, lector)
    respuesta = _archivo(de_panel.acta_entrega(db, r, premio))
    de_panel.anotar(db, lector, "rifa", r.codigo, "acta_entrega")
    return respuesta


@router.get(
    "/admin/rifas/{codigo}/declaracion.pdf",
    summary="Declaración jurada de quien ganó: el texto para firmar, no la copia firmada (A8, A12)",
    **_baja("pdf"),
)
def declaracion_panel(
    codigo: str,
    premio: PremioDelCombo = None,
    lector: Usuario = Depends(ver_entregas),
    db: Session = Depends(obtener_db),
) -> Response:
    r = de_panel.rifa(db, codigo, lector)
    respuesta = _archivo(de_panel.declaracion(db, r, premio))
    de_panel.anotar(db, lector, "rifa", r.codigo, "declaracion")
    return respuesta


@router.get(
    "/admin/finanzas/corte.{formato}",
    summary="Último corte de la pasarela, rifa por rifa (A7)",
    **_baja("pdf", "xlsx", "csv"),
)
def corte_pasarela(
    formato: Literal["pdf", "xlsx", "csv"],
    lector: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Response:
    listo = de_finanzas.corte(db, formato, de_panel.quien_exporta(lector), permisos.es_solo_lectura(lector))
    respuesta = _archivo(listo)
    de_panel.anotar(db, lector, "corte_pasarela", listo.nombre.rsplit(".", 1)[0][-10:], "corte_pasarela", formato)
    return respuesta


def _reporte_de_finanzas(db: Session, lector: Usuario, listo: Listo, documento: str, formato: str) -> Response:
    respuesta = _archivo(listo)
    de_panel.anotar(db, lector, "reporte_finanzas", reloj.hoy_bogota().isoformat(), documento, formato)
    return respuesta


@router.get(
    "/admin/finanzas/derechos.{formato}",
    summary="Reporte de derechos de explotación, con los filtros de la pantalla (A7)",
    **_baja("pdf", "xlsx", "csv"),
)
def reporte_derechos(
    formato: Literal["pdf", "xlsx", "csv"],
    segmento: Literal["todos", "por_liquidar", "por_girar", "girados", "devueltos"] = "todos",
    filtros: Filtros = Depends(filtros_finanzas),
    lector: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Response:
    listo = de_finanzas.derechos(db, formato, filtros, segmento, de_panel.quien_exporta(lector))
    return _reporte_de_finanzas(db, lector, listo, "derechos", formato)


@router.get(
    "/admin/finanzas/comisiones.{formato}",
    summary="Reporte de la comisión de Clover, con los filtros de la pantalla (A7)",
    **_baja("pdf", "xlsx", "csv"),
)
def reporte_comisiones(
    formato: Literal["pdf", "xlsx", "csv"],
    segmento: Literal["todas", "por_liquidar", "liquidadas"] = "todas",
    filtros: Filtros = Depends(filtros_finanzas),
    lector: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Response:
    listo = de_finanzas.comisiones(db, formato, filtros, segmento, de_panel.quien_exporta(lector))
    return _reporte_de_finanzas(db, lector, listo, "comisiones", formato)


@router.get(
    "/admin/finanzas/compradores.{formato}",
    summary="Quién ha comprado, con código y alias (A7). La autoridad no lo baja",
    **_baja("pdf", "xlsx", "csv"),
)
def reporte_compradores(
    formato: Literal["pdf", "xlsx", "csv"],
    desde: Annotated[date | None, Query(description="Fecha de la compra")] = None,
    hasta: date | None = None,
    lector: Usuario = Depends(requiere_exportar("finanzas.ver")),
    db: Session = Depends(obtener_db),
) -> Response:
    listo = de_finanzas.compradores(db, formato, desde, hasta, de_panel.quien_exporta(lector))
    return _reporte_de_finanzas(db, lector, listo, "compradores", formato)


@router.get(
    "/admin/finanzas/conciliacion/{codigo}/partidas.{formato}",
    summary="Partidas de la conciliación de una rifa, con alias (A7)",
    **_baja("pdf", "xlsx", "csv"),
)
def partidas(
    codigo: str,
    formato: Literal["pdf", "xlsx", "csv"],
    lector: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Response:
    r = de_panel.rifa(db, codigo, lector)
    respuesta = _archivo(de_finanzas.partidas(db, r, formato, lector, de_panel.quien_exporta(lector)))
    de_panel.anotar(db, lector, "rifa", r.codigo, "partidas", formato)
    return respuesta


@router.get(
    "/admin/aprobaciones/{ident}/acta.pdf", summary="Acta de una decisión de dos personas (A11)", **_baja("pdf")
)
def acta_control(
    ident: str, lector: Usuario = Depends(ver_aprobaciones), db: Session = Depends(obtener_db)
) -> Response:
    listo = de_panel.acta_control(db, ident, lector)
    respuesta = _archivo(listo)
    de_panel.anotar(db, lector, "aprobacion", ident, "acta_control")
    return respuesta


# ---- Pruebas públicas (con `transparencia`) ------------------------------------------------------------------------


@pruebas_router.get(
    "/rifas/{codigo}/prueba-sorteo.{formato}",
    summary="Prueba del sorteo con número al azar, sola o con la lista de boletos (C11)",
    dependencies=_ritmo,
    **_baja("pdf", "zip"),
)
def prueba_sorteo(
    codigo: str, formato: Literal["pdf", "zip"], intento: Intento = None, db: Session = Depends(obtener_db)
) -> Response:
    from app.modulos.documentos import pruebas

    return _archivo((pruebas.prueba_sorteo if formato == "pdf" else pruebas.paquete_sorteo)(db, codigo, intento))


@pruebas_router.get("/boletos/{boleto_id}/prueba-sello.pdf", summary="Prueba del sello (C8)", **_baja("pdf"))
def prueba_sello(
    boleto_id: uuid.UUID, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    from app.modulos.documentos import pruebas

    return _archivo(pruebas.prueba_sello(db, usuario, boleto_id))


# ---- Tu control ------------------------------------------------------------------------------------------------------


@control_router.get("/cuenta/control/constancia.pdf", summary="Constancia de tu autoexclusión", **_baja("pdf"))
def constancia(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Response:
    return _archivo(de_control.constancia(db, usuario))


@control_router.get(
    "/admin/juego/autoexclusiones/{codigo}/constancia.pdf",
    summary="La constancia, para mandársela a la persona que la pidió",
    **_baja("pdf"),
)
def constancia_panel(
    codigo: str, actor: Usuario = Depends(gestionar_juego), db: Session = Depends(obtener_db)
) -> Response:
    respuesta = _archivo(de_control.de_codigo(db, codigo))
    de_panel.anotar(db, actor, "autoexclusion", codigo.upper(), "constancia_autoexclusion", "pdf")
    return respuesta


@control_router.get(
    "/admin/juego/informe.{formato}",
    summary="Informe de juego responsable: totales por mes, sin datos de nadie",
    **_baja("pdf", "xlsx", "csv"),
)
def informe_juego(
    formato: Literal["pdf", "xlsx", "csv"],
    desde: date,
    hasta: date,
    pais: Annotated[
        str, Query(min_length=2, max_length=2, description="Uno por informe: cada país en su moneda")
    ] = "CO",
    lector: Usuario = Depends(ver_juego),
    db: Session = Depends(obtener_db),
) -> Response:
    respuesta = _archivo(de_control.informe(db, formato, desde, hasta, pais, de_panel.quien_exporta(lector)))
    de_panel.anotar(db, lector, "juego", "todos", "informe_juego", formato)
    return respuesta


# ---- Garantía de entrega y regalos -----------------------------------------------------------------------------------


@respaldo_router.get(
    "/respaldos/{codigo}/documento.pdf",
    summary="Respaldo de entrega Clover, por su código (C2)",
    dependencies=_ritmo,
    **_baja("pdf"),
)
def respaldo(codigo: str, db: Session = Depends(obtener_db)) -> Response:
    return _archivo(de_garantias.respaldo(db, codigo))


@respaldo_router.get(
    "/admin/respaldos/reporte.{formato}",
    summary="Todos los respaldos emitidos y lo que Clover ha pagado (A8)",
    **_baja("pdf", "xlsx", "csv"),
)
def reporte_respaldos(
    formato: Literal["pdf", "xlsx", "csv"],
    lector: Usuario = Depends(ver_respaldos),
    db: Session = Depends(obtener_db),
) -> Response:
    respuesta = _archivo(de_garantias.reporte_respaldos(db, formato, de_panel.quien_exporta(lector)))
    de_panel.anotar(db, lector, "respaldos", "todos", "reporte_respaldos", formato)
    return respuesta


@regalos_router.get(
    "/regalos/{codigo}/documento.pdf", summary="Cómo se eligió un regalo (C2)", dependencies=_ritmo, **_baja("pdf")
)
def prueba_regalo(codigo: str, db: Session = Depends(obtener_db)) -> Response:
    return _archivo(de_garantias.regalo(db, codigo))
