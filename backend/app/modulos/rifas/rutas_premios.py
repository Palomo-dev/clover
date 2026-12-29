"""Rutas de los premios de una rifa: armar un combo (R7 y R10) y revisarlo premio por premio (A4)."""

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import NoEncontrado
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.esquemas import AprobacionSalida, RechazoAprobacion, SegundaAprobacion
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.rifas import ciclo, combos, servicio
from app.modulos.rifas.esquemas import EvidenciaSalida, RifaDetalle
from app.modulos.rifas.esquemas_premios import (
    AceptarPapelEntrada,
    AprobarPremioEntrada,
    DevolverPremiosEntrada,
    EvidenciaPremioEntrada,
    GastosEntrada,
    ModoPremioEntrada,
    OrdenPremiosEntrada,
    PremioPlan,
    PremioPlanEntrada,
    RevisionPremioSalida,
)
from app.modulos.rifas.modelos import Rifa

router = APIRouter()

RIFADOR = ["Rifas · rifador"]
PANEL = ["Rifas · panel"]
PARCIAL = Query(
    False,
    description="true: autoguardado; guarda lo que llegue. false: el premio debe quedar con nombre, categoría, valor y "
    "3 fotos.",
)
_decide = requiere_permiso("rifas.decidir")


# ---- Rifador ---------------------------------------------------------------------------------------------------


def _mia(db: Session, codigo: str, usuario: Usuario) -> Rifa:
    return servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)


def _detalle(db: Session, rifa: Rifa) -> dict[str, Any]:
    return servicio.detalle(db, ciclo.obtener(db, rifa.codigo))


@router.put(
    "/rifador/rifas/{codigo}/modo-premio",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Un solo premio o un combo de varios para una sola persona (R7)",
)
def modo_premio(
    codigo: str,
    cuerpo: ModoPremioEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return _detalle(db, combos.elegir_modo(db, _mia(db, codigo, usuario), cuerpo.es_combo, usuario))


@router.put(
    "/rifador/rifas/{codigo}/gastos",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Quién paga el impuesto, la escritura y los traspasos (R7)",
)
def gastos(
    codigo: str, cuerpo: GastosEntrada, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return _detalle(db, combos.guardar_gastos(db, _mia(db, codigo, usuario), cuerpo.quien_paga))


@router.post(
    "/rifador/rifas/{codigo}/premios",
    response_model=PremioPlan,
    status_code=201,
    tags=RIFADOR,
    summary="Agregar un premio al combo (R7)",
)
def agregar_premio(
    codigo: str,
    cuerpo: PremioPlanEntrada,
    parcial: bool = PARCIAL,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    rifa = _mia(db, codigo, usuario)
    premio = combos.agregar_premio(db, rifa, cuerpo.model_dump(exclude_unset=True), usuario, parcial)
    return combos.salida_premio(db, rifa, premio.id)


@router.put(
    "/rifador/rifas/{codigo}/premios/orden",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Ordenar los premios del combo; el primero es la portada (R7)",
)
def ordenar_premios(
    codigo: str,
    cuerpo: OrdenPremiosEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return _detalle(db, combos.ordenar(db, _mia(db, codigo, usuario), cuerpo.premios))


@router.put(
    "/rifador/rifas/{codigo}/premios/{premio_id}",
    response_model=PremioPlan,
    tags=RIFADOR,
    summary="Cambiar un premio: nombre, categoría, valor, datos y fotos (R7)",
)
def editar_premio(
    codigo: str,
    premio_id: str,
    cuerpo: PremioPlanEntrada,
    parcial: bool = PARCIAL,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    rifa = _mia(db, codigo, usuario)
    premio = combos.editar_premio(db, rifa, premio_id, cuerpo.model_dump(exclude_unset=True), parcial)
    return combos.salida_premio(db, rifa, premio.id)


@router.delete(
    "/rifador/rifas/{codigo}/premios/{premio_id}",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Quitar un premio del combo (R7)",
)
def quitar_premio(
    codigo: str, premio_id: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return _detalle(db, combos.quitar_premio(db, _mia(db, codigo, usuario), premio_id, usuario))


@router.post(
    "/rifador/rifas/{codigo}/premios/{premio_id}/evidencias",
    response_model=EvidenciaSalida,
    status_code=201,
    tags=RIFADOR,
    summary="Subir un papel de un premio (R10). Reemplaza el del mismo tipo",
)
def agregar_papel(
    codigo: str,
    premio_id: str,
    cuerpo: EvidenciaPremioEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    if cuerpo.tipo == "factura":
        servicio.leer_factura(db, usuario, codigo, cuerpo.archivo_ref, premio_id)  # antes de bloquear la rifa
    rifa = _mia(db, codigo, usuario)
    return servicio.evidencia_salida(
        combos.agregar_papel(db, rifa, premio_id, cuerpo.tipo, cuerpo.archivo_ref, cuerpo.datos)
    )


# ---- Panel · A4 ------------------------------------------------------------------------------------------------


@router.post(
    "/admin/rifas/{codigo}/premios/devolucion",
    response_model=RevisionPremioSalida,
    tags=PANEL,
    summary="Devolver uno o varios premios del combo; los demás no se vuelven a revisar (A4)",
)
def devolver_premios(
    codigo: str,
    cuerpo: DevolverPremiosEntrada,
    admin: Usuario = Depends(_decide),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return combos.devolver_premios(db, codigo, cuerpo.premios, cuerpo.motivos, cuerpo.motivo_detalle, admin)


@router.post(
    "/admin/rifas/{codigo}/premios/{premio_id}/aprobacion",
    response_model=RevisionPremioSalida,
    tags=PANEL,
    summary="Aprobar un premio del combo con sus papeles al día (A4)",
)
def aprobar_premio(
    codigo: str,
    premio_id: str,
    cuerpo: AprobarPremioEntrada | None = None,
    admin: Usuario = Depends(_decide),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    hechas = [c.model_dump() for c in cuerpo.comprobaciones] if cuerpo and cuerpo.comprobaciones is not None else None
    return combos.aprobar_premio(db, codigo, premio_id, hechas, admin, cuerpo.explicacion if cuerpo else None)


@router.post(
    "/admin/rifas/{codigo}/premios/{premio_id}/aceptacion",
    response_model=AprobacionSalida,
    status_code=201,
    tags=PANEL,
    summary="Pedir que se acepte un papel que no cumple su regla: primera aprobación (A4)",
)
def aceptar_papel(
    codigo: str,
    premio_id: str,
    cuerpo: AceptarPapelEntrada,
    admin: Usuario = Depends(_decide),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    premio = combos.premio_de(db, ciclo.obtener(db, codigo), premio_id)
    ap = aprobaciones.pedir(
        db,
        admin,
        combos.ACCION_ACEPTAR,
        str(premio.id),
        cuerpo.motivo_codigo,
        cuerpo.motivo_detalle,
        {"regla": cuerpo.regla},
    )
    return AprobacionSalida(**aprobaciones.salida(db, ap, admin))


def _pendiente(db: Session, codigo: str, premio_id: str) -> Aprobacion:
    premio = combos.premio_de(db, ciclo.obtener(db, codigo), premio_id)
    ap = db.scalar(
        select(Aprobacion).where(
            Aprobacion.accion == combos.ACCION_ACEPTAR,
            Aprobacion.objeto_id == str(premio.id),
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )
    if ap is None:
        raise NoEncontrado("Este premio no tiene un papel por aceptar.", "APROBACION_NO_ENCONTRADA")
    return ap


@router.post(
    "/admin/rifas/{codigo}/premios/{premio_id}/aceptacion/aprobacion",
    response_model=AprobacionSalida,
    tags=PANEL,
    summary="Segunda aprobación: el papel queda aceptado (A4)",
)
def aceptar_papel_aprobacion(
    codigo: str,
    premio_id: str,
    cuerpo: SegundaAprobacion | None = None,
    admin: Usuario = Depends(_decide),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    pendiente = _pendiente(db, codigo, premio_id)
    ap = aprobaciones.aprobar(db, admin, str(pendiente.id), cuerpo.nota if cuerpo else None)
    return AprobacionSalida(**aprobaciones.salida(db, ap, admin))


@router.post(
    "/admin/rifas/{codigo}/premios/{premio_id}/aceptacion/rechazo",
    response_model=AprobacionSalida,
    tags=PANEL,
    summary="No aceptar el papel, con motivo de la lista «rechazo_papel_premio» (A4)",
)
def aceptar_papel_rechazo(
    codigo: str,
    premio_id: str,
    cuerpo: RechazoAprobacion,
    admin: Usuario = Depends(_decide),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    pendiente = _pendiente(db, codigo, premio_id)
    ap = aprobaciones.rechazar(db, admin, str(pendiente.id), cuerpo.motivo_codigo, cuerpo.motivo_detalle)
    return AprobacionSalida(**aprobaciones.salida(db, ap, admin))
