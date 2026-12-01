"""Rutas de rifadores: alta (R2), verificación (R3, R4), cuenta bancaria (R5), inicio (R6), ventas de una
rifa (R14), historial y documentos (R18), perfil público (R19) y la cola mínima de verificaciones del
panel (A3)."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import NoEncontrado
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.rifadores import historial, perfil_publico, servicio, ventas
from app.modulos.rifadores.esquemas import (
    CuentaBancariaRespuesta,
    DecisionRespuesta,
    DecisionVerificacion,
    DocumentosRespuesta,
    EstadoVerificacionRespuesta,
    HistorialFila,
    InicioRespuesta,
    PerfilPublicoRespuesta,
    PerfilRifadorRespuesta,
    SolicitudCuentaBancaria,
    SolicitudPerfilPublico,
    SolicitudRegistro,
    SolicitudVerificacion,
    VentaReciente,
    VentasRifaRespuesta,
    VerificacionPanel,
)
from app.modulos.rifas import servicio as rifas

router = APIRouter(tags=["Rifadores"])
panel = APIRouter(tags=["Panel · Perfiles"])


@router.post(
    "/rifador/registro",
    response_model=PerfilRifadorRespuesta,
    status_code=201,
    summary="Crear la cuenta de rifador: persona natural o jurídica y declaraciones (R2)",
)
def registrar(
    cuerpo: SolicitudRegistro, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> PerfilRifadorRespuesta:
    perfil = servicio.registrar(db, usuario, cuerpo.model_dump())
    return PerfilRifadorRespuesta(**servicio.perfil_publico(perfil))


@router.get("/rifador/perfil", response_model=PerfilRifadorRespuesta, summary="Mi perfil de rifador (R2, R6)")
def mi_perfil(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> PerfilRifadorRespuesta:
    return PerfilRifadorRespuesta(**servicio.perfil_publico(servicio.perfil_de(db, usuario.id)))


@router.post(
    "/rifador/verificacion",
    response_model=EstadoVerificacionRespuesta,
    status_code=201,
    summary="Enviar la verificación de identidad: cédula, autorización biométrica y selfie (R3 → R4)",
)
def enviar_verificacion(
    cuerpo: SolicitudVerificacion, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> EstadoVerificacionRespuesta:
    return EstadoVerificacionRespuesta(**servicio.enviar_verificacion(db, usuario, cuerpo.model_dump()))


@router.get(
    "/rifador/verificacion",
    response_model=EstadoVerificacionRespuesta,
    summary="Estado de la verificación: Aprobada, En revisión manual o Rechazada (R4)",
)
def estado_verificacion(
    usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> EstadoVerificacionRespuesta:
    return EstadoVerificacionRespuesta(**servicio.estado_verificacion(db, usuario))


@router.put(
    "/rifador/cuenta-bancaria",
    response_model=CuentaBancariaRespuesta,
    summary="Registrar o cambiar la cuenta bancaria donde se desembolsa (R5)",
)
def guardar_cuenta(
    cuerpo: SolicitudCuentaBancaria, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> CuentaBancariaRespuesta:
    cuenta = servicio.guardar_cuenta(db, usuario, cuerpo.model_dump())
    perfil = servicio.perfil_de(db, usuario.id)
    return CuentaBancariaRespuesta(**servicio.cuenta_publica(cuenta, perfil, servicio.mensaje_cuenta_guardada(cuenta)))


@router.get(
    "/rifador/cuenta-bancaria",
    response_model=CuentaBancariaRespuesta,
    summary="Mi cuenta bancaria activa, con el número enmascarado (R5)",
)
def ver_cuenta(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> CuentaBancariaRespuesta:
    perfil = servicio.perfil_de(db, usuario.id)
    cuenta = servicio.cuenta_activa(db, perfil.usuario_id)
    if cuenta is None:
        raise NoEncontrado("Aún no registras tu cuenta bancaria.", "SIN_CUENTA_BANCARIA")
    return CuentaBancariaRespuesta(**servicio.cuenta_publica(cuenta, perfil))


@router.get(
    "/rifador/inicio",
    response_model=InicioRespuesta,
    summary="Inicio del rifador: ventas de hoy, cupo del mes, rifas activas y pendientes (R6)",
)
def inicio(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> InicioRespuesta:
    return InicioRespuesta(**servicio.inicio(db, usuario))


# ---- R14 · Panel de la rifa -----------------------------------------------------------------------


@router.get(
    "/rifador/rifas/{codigo}/ventas",
    response_model=VentasRifaRespuesta,
    summary="Ventas en vivo de mi rifa: hoy, total, compradores, últimos 7 días y reservas (R14)",
)
def ventas_rifa(
    codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> VentasRifaRespuesta:
    return VentasRifaRespuesta(**ventas.ventas(db, rifas.rifa_del_rifador(db, codigo, usuario)))


@router.get(
    "/rifador/rifas/{codigo}/ventas/recientes",
    response_model=Pagina[VentaReciente],
    summary="Compras recientes de mi rifa, sin documento ni contacto (R14, paginado)",
)
def ventas_recientes(
    codigo: str,
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Pagina[VentaReciente]:
    pagina = ventas.ventas_recientes(db, rifas.rifa_del_rifador(db, codigo, usuario), pag)
    return pag.armar([VentaReciente(**v) for v in pagina.items], pagina.total)


# ---- R18 · Historial y documentos ------------------------------------------------------------------


@router.get(
    "/rifador/historial",
    response_model=Pagina[HistorialFila],
    summary="Rifas anteriores: sorteadas, con premio entregado o liquidadas (R18, paginado)",
)
def ver_historial(
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Pagina[HistorialFila]:
    pagina = historial.historial(db, usuario, pag)
    return pag.armar([HistorialFila(**f) for f in pagina.items], pagina.total)


@router.get(
    "/rifador/documentos",
    response_model=DocumentosRespuesta,
    summary="Documentos: certificado de Cámara, identidad, certificación bancaria y pólizas (R18)",
)
def ver_documentos(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> DocumentosRespuesta:
    return DocumentosRespuesta(**historial.documentos(db, usuario))


# ---- R19 · Perfil público -----------------------------------------------------------------------------


@router.get(
    "/rifador/perfil-publico",
    response_model=PerfilPublicoRespuesta,
    summary="Mi perfil público: descripción, foto, ciudad, insignia y cifras (R19)",
)
def ver_perfil_publico(
    usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> PerfilPublicoRespuesta:
    return PerfilPublicoRespuesta(**perfil_publico.ver(db, usuario))


@router.patch(
    "/rifador/perfil-publico",
    response_model=PerfilPublicoRespuesta,
    summary="Editar descripción, foto y ciudad del perfil público (R19). Lo demás lo pone Clover",
)
def editar_perfil_publico(
    cuerpo: SolicitudPerfilPublico, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> PerfilPublicoRespuesta:
    return PerfilPublicoRespuesta(**perfil_publico.actualizar(db, usuario, cuerpo.model_dump(exclude_unset=True)))


# ---- Panel A3 ------------------------------------------------------------------------------------


@panel.get(
    "/admin/verificaciones",
    response_model=Pagina[VerificacionPanel],
    summary="Cola de verificaciones de identidad por revisar (A3)",
)
def cola_verificaciones(
    estado: Literal["en_revision_manual", "aprobada", "rechazada", "todas"] = Query(default="en_revision_manual"),
    pag: Paginacion = Depends(paginacion),
    actor: Usuario = Depends(requiere_permiso("perfiles.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> Pagina[VerificacionPanel]:
    pagina = servicio.cola_verificaciones(db, actor, pag, None if estado == "todas" else estado)
    return pag.armar([VerificacionPanel(**f) for f in pagina.items], pagina.total)


@panel.post(
    "/admin/verificaciones/{verificacion_id}/decision",
    response_model=DecisionRespuesta,
    summary="Aprobar o rechazar una verificación en revisión manual, con motivo de la lista (A3)",
)
def decidir(
    verificacion_id: uuid.UUID,
    cuerpo: DecisionVerificacion,
    admin: Usuario = Depends(requiere_permiso("perfiles.decidir")),
    db: Session = Depends(obtener_db),
) -> DecisionRespuesta:
    resultado = servicio.decidir_verificacion(
        db,
        admin,
        verificacion_id,
        cuerpo.decision,
        cuerpo.motivo_codigo,
        cuerpo.motivo,
        motivo_detalle=cuerpo.motivo_detalle,
        permitir_nuevo_intento=cuerpo.permitir_nuevo_intento,
        nota=cuerpo.nota,
        confirma_revision=cuerpo.confirma_revision,
    )
    return DecisionRespuesta(**resultado)


router.include_router(panel)
