"""Doble aprobación genérica del panel (COMUN §8.3) y catálogo de motivos (COMUN §8.2)."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import configuracion as _configuracion  # noqa: F401 (registra su acción)
from app.modulos.aprobaciones import servicio
from app.modulos.aprobaciones.esquemas import (
    AccionSalida,
    AprobacionSalida,
    MotivoSalida,
    PedidoAprobacion,
    RechazoAprobacion,
    SegundaAprobacion,
)
from app.modulos.catalogo import motivos

router = APIRouter(tags=["Panel · Aprobaciones"])

_lectura = requiere_permiso("tablero.ver", "configuracion.ver", lectura=True)


@router.get(
    "/admin/motivos",
    response_model=list[MotivoSalida],
    summary="Motivos estructurados de cada lista del panel (COMUN §8.2: A3, A4, A6, A7, A11…)",
)
def listar_motivos(
    lista: str | None = Query(None, max_length=48, examples=["devolver_rifa"]),
    _: Usuario = Depends(_lectura),
    db: Session = Depends(obtener_db),
) -> list[MotivoSalida]:
    return [
        MotivoSalida(
            lista=m.lista,
            codigo=m.codigo,
            texto=m.texto,
            minimo_detalle=m.minimo_detalle,
            detalle_opcional=m.detalle_opcional,
        )
        for m in motivos.listar(db, lista)
    ]


@router.get(
    "/admin/aprobaciones/acciones",
    response_model=list[AccionSalida],
    summary="Acciones que se piden con doble aprobación y sus permisos",
)
def listar_acciones(_: Usuario = Depends(_lectura)) -> list[AccionSalida]:
    return [
        AccionSalida(
            accion=a.accion,
            titulo=a.titulo,
            objeto_tipo=a.objeto_tipo,
            permiso_pedir=a.permiso_pedir,
            permiso_aprobar=a.permiso_aprobar,
            lista_motivos=a.lista_motivos,
            lista_rechazo=a.lista_rechazo,
        )
        for a in servicio.acciones()
    ]


@router.post(
    "/admin/aprobaciones",
    response_model=AprobacionSalida,
    status_code=201,
    summary="Pedir un cambio con doble aprobación: primera aprobación (A4, A6, A7, A11, A15)",
)
def pedir(
    cuerpo: PedidoAprobacion, actor: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> AprobacionSalida:
    ap = servicio.pedir(
        db, actor, cuerpo.accion, cuerpo.objeto_id, cuerpo.motivo_codigo, cuerpo.motivo_detalle, cuerpo.datos
    )
    return AprobacionSalida(**servicio.salida(db, ap, actor))


@router.get(
    "/admin/aprobaciones",
    response_model=Pagina[AprobacionSalida],
    summary="Pedidos de doble aprobación, del más reciente al más antiguo",
)
def listar(
    estado: str | None = Query(
        None, examples=["pendiente"], description="pendiente | aprobada | rechazada | cancelada | todas"
    ),
    accion: str | None = Query(None, max_length=48),
    objeto_tipo: str | None = Query(None, max_length=32),
    objeto_id: str | None = Query(None, max_length=64),
    rifa_codigo: str | None = Query(None, max_length=12),
    pag: Paginacion = Depends(paginacion),
    lector: Usuario = Depends(_lectura),
    db: Session = Depends(obtener_db),
) -> Pagina[AprobacionSalida]:
    filas, total = servicio.listar(db, pag, estado, accion, objeto_tipo, objeto_id, rifa_codigo)
    return pag.armar([AprobacionSalida(**servicio.salida(db, ap, lector)) for ap in filas], total)


@router.get("/admin/aprobaciones/{ident}", response_model=AprobacionSalida, summary="Detalle de un pedido")
def detalle(ident: str, lector: Usuario = Depends(_lectura), db: Session = Depends(obtener_db)) -> AprobacionSalida:
    return AprobacionSalida(**servicio.salida(db, servicio.obtener(db, ident), lector))


@router.post(
    "/admin/aprobaciones/{ident}/aprobacion",
    response_model=AprobacionSalida,
    summary="Segunda aprobación: ejecuta el cambio (otra persona, con permiso de aprobar)",
)
def aprobar(
    ident: str,
    cuerpo: SegundaAprobacion | None = None,
    actor: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    ap = servicio.aprobar(db, actor, ident, cuerpo.nota if cuerpo else None)
    return AprobacionSalida(**servicio.salida(db, ap, actor))


@router.post(
    "/admin/aprobaciones/{ident}/rechazo",
    response_model=AprobacionSalida,
    summary="Rechazar un pedido con motivo (otra persona, con permiso de aprobar)",
)
def rechazar(
    ident: str,
    cuerpo: RechazoAprobacion,
    actor: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    ap = servicio.rechazar(db, actor, ident, cuerpo.motivo_codigo, cuerpo.motivo_detalle)
    return AprobacionSalida(**servicio.salida(db, ap, actor))


@router.post(
    "/admin/aprobaciones/{ident}/cancelacion",
    response_model=AprobacionSalida,
    summary="Retirar un pedido pendiente (solo quien lo pidió)",
)
def cancelar(
    ident: str, actor: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> AprobacionSalida:
    ap = servicio.cancelar(db, actor, ident)
    return AprobacionSalida(**servicio.salida(db, ap, actor))
