"""Bitácora (A10) y fiscalización: consultas de solo lectura y exportación.

`GET /admin/bitacora` (primera ronda) se conserva igual. Lo nuevo vive en `/admin/bitacora/eventos`
(paginado, con nombres y código de rifa) y `/admin/bitacora/exportaciones` (CSV que deja registro).
"""

import hashlib
import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.db import obtener_db
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.documentos import archivos
from app.modulos.acceso.dependencias import lectura_panel, requiere_exportar, requiere_permiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import consultas, servicio
from app.modulos.auditoria.clasificacion import Evento, Origen, Tipo

router = APIRouter(prefix="/admin/bitacora", tags=["Panel · Bitácora"])


class EventoSalida(BaseModel):
    id: int
    ocurrido_en: datetime
    actor_id: str | None
    actor_rol: str | None
    accion: str
    entidad: str
    entidad_id: str | None
    datos: dict[str, Any]
    huella: str


@router.get("", response_model=list[EventoSalida], summary="Quién hizo qué y cuándo (A10, A12)")
def listar(
    entidad: str | None = None,
    entidad_id: str | None = None,
    actor_id: uuid.UUID | None = None,
    desde: datetime | None = None,
    limite: int = Query(100, ge=1, le=500),
    lector: Usuario = Depends(lectura_panel),
    db: Session = Depends(obtener_db),
) -> list[EventoSalida]:
    eventos = servicio.listar(db, entidad, entidad_id, actor_id, desde, limite)
    return [
        EventoSalida(
            id=e.id,
            ocurrido_en=e.ocurrido_en,
            actor_id=str(e.actor_id) if e.actor_id else None,
            actor_rol=e.actor_rol,
            accion=e.accion,
            entidad=e.entidad,
            entidad_id=e.entidad_id,
            datos=e.datos,
            huella=e.huella,
        )
        for e in eventos
    ]


@router.get("/integridad", summary="Comprueba la cadena de huellas de la bitácora")
def integridad(lector: Usuario = Depends(lectura_panel), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return servicio.verificar_cadena(db)


# ---- Segunda ronda: eventos paginados con nombres, detalle y exportación ----------------------------------


class ActorEvento(BaseModel):
    id: str
    codigo: str | None
    nombre: str
    clave: str | None
    roles: list[str]


class EventoPanel(EventoSalida):
    codigo: str = Field(description="Id legible: «BT-0000039»")
    actor: ActorEvento | None = Field(description="null cuando actuó el sistema")
    rifa_codigo: str | None
    tipo: Tipo
    evento: Evento | None = Field(description="Lo que hizo quien compra; null en lo demás")
    origen: Origen


class EventoDetalle(EventoPanel):
    huella_anterior: str


_ver_bitacora = requiere_permiso("bitacora.ver", lectura=True)


def _filtros(
    desde: datetime | None = None,
    hasta: datetime | None = None,
    entidad: str | None = Query(None, max_length=40),
    entidad_id: str | None = Query(None, max_length=64),
    actor_id: uuid.UUID | None = None,
    rifa_codigo: str | None = Query(None, max_length=12, examples=["RF-00142"]),
    quien: str | None = Query(None, max_length=120, description="Nombre, usuario del panel, correo o «sistema»"),
    accion: str | None = Query(None, max_length=80, description="Acción exacta o prefijo: «rifa» trae «rifa.*»"),
    q: str | None = Query(None, max_length=120, description="Texto libre en acción, entidad y datos"),
    tipo: list[Tipo] = Query(default_factory=list, description="Se puede repetir"),
    evento: list[Evento] = Query(default_factory=list, description="Se puede repetir"),
    origen: list[Origen] = Query(default_factory=list, description="Se puede repetir"),
) -> consultas.Filtros:
    return consultas.Filtros(
        desde, hasta, entidad, entidad_id, actor_id, rifa_codigo, quien, accion, q, tipo, evento, origen
    )


@router.get(
    "/eventos",
    response_model=Pagina[EventoPanel],
    summary="Bitácora paginada con filtros, nombres y código de rifa (A10, A12)",
)
def eventos(
    f: consultas.Filtros = Depends(_filtros),
    pag: Paginacion = Depends(paginacion),
    lector: Usuario = Depends(_ver_bitacora),
    db: Session = Depends(obtener_db),
) -> Pagina[EventoPanel]:
    filas, total = consultas.pagina(db, f, pag)
    resultado = pag.armar([EventoPanel(**fila) for fila in filas], total)
    consultas.registrar_consulta_fiscal(db, lector, "bitacora.eventos", {"filtros": f.usados(), "pagina": pag.pagina})
    return resultado


@router.get("/eventos/{evento_id}", response_model=EventoDetalle, summary="Un registro de la bitácora (A10)")
def evento(
    evento_id: int, lector: Usuario = Depends(_ver_bitacora), db: Session = Depends(obtener_db)
) -> EventoDetalle:
    salida = EventoDetalle(**consultas.evento(db, evento_id))
    consultas.registrar_consulta_fiscal(db, lector, "bitacora.evento", {"evento": evento_id})
    return salida


def _adjunto(extension: str) -> str:
    return f'attachment; filename="{archivos.nombre("bitacora", reloj.hoy_bogota(), ext=extension)}"'


def _cabeceras(extension: str, contenido: bytes, filas: int) -> dict[str, str]:
    return {
        "Content-Disposition": _adjunto(extension),
        "X-Huella": hashlib.sha256(contenido).hexdigest(),
        "X-Filas": str(filas),
    }


class FiltrosExportacion(BaseModel):
    entidad: str | None = Field(default=None, max_length=40)
    entidad_id: str | None = Field(default=None, max_length=64)
    actor_id: uuid.UUID | None = None
    rifa_codigo: str | None = Field(default=None, max_length=12)
    quien: str | None = Field(default=None, max_length=120)
    accion: str | None = Field(default=None, max_length=80)
    q: str | None = Field(default=None, max_length=120)
    tipo: list[Tipo] = Field(default_factory=list)
    evento: list[Evento] = Field(default_factory=list)
    origen: list[Origen] = Field(default_factory=list)


class PedidoExportacion(BaseModel):
    formato: str = Field(default="csv", examples=["csv"])
    desde: datetime | None = None
    hasta: datetime | None = None
    filtros: FiltrosExportacion = Field(default_factory=FiltrosExportacion)


@router.post(
    "/exportaciones",
    summary="Exportar la bitácora en CSV, PDF o Excel; deja «bitacora.exportada» (A10, A12)",
    response_class=Response,
    responses={
        200: {
            "content": {"text/csv": {}, "application/pdf": {}, archivos.EXCEL: {}},
            "description": "Archivo CSV (UTF-8), o PDF o Excel con la marca, quién lo exportó y la huella de los datos",
            "headers": {
                "X-Huella": {"description": "SHA-256 del archivo entregado", "schema": {"type": "string"}},
                "X-Filas": {"description": "Registros exportados", "schema": {"type": "integer"}},
            },
        }
    },
)
def exportar(
    cuerpo: PedidoExportacion,
    actor: Usuario = Depends(requiere_exportar("bitacora.exportar", "fiscalizacion.exportar")),
    db: Session = Depends(obtener_db),
) -> Response:
    f = consultas.Filtros(desde=cuerpo.desde, hasta=cuerpo.hasta, **cuerpo.filtros.model_dump())
    extra = consultas.formato_extra(cuerpo.formato)
    if extra is not None:
        datos, filas = extra.generar(db, f, actor)
        return Response(
            content=datos,
            media_type=extra.tipo_contenido,
            headers=_cabeceras(extra.extension, datos, filas),
        )
    contenido, filas = consultas.exportar_csv(db, f, actor, cuerpo.formato)
    archivo = contenido.encode("utf-8")
    return Response(content=archivo, media_type="text/csv; charset=utf-8", headers=_cabeceras("csv", archivo, filas))
