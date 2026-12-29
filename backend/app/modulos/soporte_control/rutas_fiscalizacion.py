"""A12 · Fiscalización: solo lectura para la autoridad (y para Cumplimiento y el superadministrador).

Cada consulta de la autoridad deja «fiscalizacion.consulta» en la bitácora; cada exportación deja
«fiscalizacion.exportacion» y su huella en `sop_exportaciones`. Ninguna ruta de aquí cambia datos del negocio.
"""

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import ErrorClover
from app.core.paginacion import Paginacion, paginacion
from app.documentos import reportes
from app.modulos.acceso import permisos
from app.modulos.acceso.dependencias import requiere_exportar, requiere_permiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import consultas as bitacora
from app.modulos.soporte_control import comun, exportar, fiscalizacion
from app.modulos.soporte_control.esquemas import PedidoExportacion
from app.modulos.soporte_control.modelos import SopExportacion

router = APIRouter(prefix="/fiscalizacion", tags=["Fiscalización (A12) · solo lectura"])

_ver = requiere_permiso("fiscalizacion.ver", lectura=True)
_exportar = requiere_exportar("fiscalizacion.exportar", "bitacora.exportar")

BANDA = (
    "Solo lectura · Puedes consultar, filtrar, ver comprobantes y exportar. Nada de lo que hagas aquí cambia datos. "
    "Tus consultas y exportaciones quedan en la bitácora."
)


def _filtros(
    desde: date | None = None,
    hasta: date | None = None,
    loteria: str | None = Query(None, max_length=32),
    estado: str | None = Query(None, max_length=24),
    rifador: str | None = Query(None, max_length=120, description="Código US-… o parte del nombre"),
    q: str | None = Query(None, max_length=120, description="Id, rifa o número de autorización"),
) -> fiscalizacion.Filtros:
    return fiscalizacion.Filtros(desde, hasta, loteria, estado, rifador, q)


def _consulta(db: Session, lector: Usuario, consulta: str, datos: dict[str, Any]) -> None:
    bitacora.registrar_consulta_fiscal(db, lector, consulta, datos)


@router.get("/resumen", summary="Encabezado de A12: datos al, rifas autorizadas, ventas y derechos pagados")
def resumen(lector: Usuario = Depends(_ver), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    salida = {**fiscalizacion.resumen(db), "banda": BANDA}
    _consulta(db, lector, "fiscalizacion.resumen", {})
    return salida


def _tabla(tabla: str, resumen_ruta: str) -> None:
    @router.get(f"/{tabla}", summary=resumen_ruta)
    def listar(
        f: fiscalizacion.Filtros = Depends(_filtros),
        pag: Paginacion = Depends(paginacion),
        lector: Usuario = Depends(_ver),
        db: Session = Depends(obtener_db),
    ) -> dict[str, Any]:
        fiscalizacion.validar_rango(db, f.desde, f.hasta)
        filas, total, totales = fiscalizacion.pagina(db, tabla, f, pag)
        salida = {**pag.armar(filas, total).model_dump(), "totales_pagina": totales}
        _consulta(db, lector, f"fiscalizacion.{tabla}", {"filtros": f.usados(), "pagina": pag.pagina})
        return salida


_tabla("rifas", "Rifas radicadas, con autorización, lotería, sorteo, boletos, valor y estado (A12)")
_tabla("ventas", "Ventas por rifa: vendidos, recaudado, pasarela y diferencia, con totales de la página (A12)")
_tabla("resultados", "Resultados: premio mayor, cifras, boleto ganador y fuentes (A12)")
_tabla("derechos", "Derechos de explotación: total emitido, derechos, pago y comprobante, con totales (A12)")


@router.get("/rifas/{codigo}", summary="Ficha completa de una rifa: datos legales, ventas, resultado, derechos (A12)")
def ficha(codigo: str, lector: Usuario = Depends(_ver), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    salida = fiscalizacion.ficha(db, codigo)
    _consulta(db, lector, "fiscalizacion.ficha", {"rifa_codigo": salida["codigo"]})
    return salida


def _archivo(a: exportar.Archivo) -> Response:
    return Response(
        content=a.contenido,
        media_type=a.tipo,
        headers={
            "Content-Disposition": f'attachment; filename="{a.nombre}"',
            "X-Huella": a.huella,
            "X-Filas": str(a.filas),
            "X-Exportacion": a.codigo,
        },
    )


@router.get(
    "/rifas/{codigo}/acta.pdf",
    summary="Acta del resultado en PDF (A12 · ver comprobante); deja «Consultó» en la bitácora",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}}},
)
def acta(codigo: str, lector: Usuario = Depends(_ver), db: Session = Depends(obtener_db)) -> Response:
    return _archivo(exportar.acta_resultado(db, lector, codigo))


@router.post(
    "/exportaciones",
    summary="Exportar un reporte (rifas, ventas, resultados, derechos, bitácora, ficha) en PDF, Excel o CSV (A12, A10)",
    response_class=Response,
    responses={
        200: {"content": {t: {} for t in reportes.TIPO.values()}, "description": "Dice quién lo exportó y su huella"}
    },
)
def exportacion(
    cuerpo: PedidoExportacion, actor: Usuario = Depends(_exportar), db: Session = Depends(obtener_db)
) -> Response:
    if cuerpo.reporte != "bitacora" and not permisos.puede(db, actor, "fiscalizacion.ver", lectura=True):
        raise permisos.error_sin_permiso(("fiscalizacion.ver",))
    if cuerpo.reporte == "bitacora" and not permisos.puede(
        db, actor, "bitacora.ver", "fiscalizacion.ver", lectura=True
    ):
        raise ErrorClover("SIN_PERMISO", permisos.MENSAJE_SIN_PERMISO, 403)
    f = fiscalizacion.Filtros(None, None, cuerpo.loteria, cuerpo.estado, cuerpo.rifador, cuerpo.q)
    archivo = exportar.exportar(
        db, actor, cuerpo.reporte, cuerpo.formato, cuerpo.desde, cuerpo.hasta, f, cuerpo.rifa_codigo
    )
    return _archivo(archivo)


@router.get("/exportaciones", summary="Exportaciones hechas: quién, cuándo, qué y su huella (A12)")
def exportaciones(
    pag: Paginacion = Depends(paginacion), lector: Usuario = Depends(_ver), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    q = select(SopExportacion)
    if permisos.es_solo_lectura(lector):  # la autoridad ve solo las suyas
        q = q.where(SopExportacion.pedida_por == lector.id)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    filas = list(db.scalars(q.order_by(SopExportacion.pedida_en.desc()).offset(pag.desde).limit(pag.por_pagina)))
    items = [
        {
            "codigo": e.codigo,
            "reporte": e.reporte,
            "formato": e.formato,
            "filtros": e.filtros,
            "filas": e.filas,
            "huella": e.huella,
            "archivo": e.nombre_archivo,
            "pedida_por": comun.persona_equipo(db.get(Usuario, e.pedida_por)),
            "pedida_en": e.pedida_en,
        }
        for e in filas
    ]
    _consulta(db, lector, "fiscalizacion.exportaciones", {"pagina": pag.pagina})
    return pag.armar(items, total).model_dump()
