"""Rutas del módulo sorteos: cierre de ventas, resultado en dos fuentes, ganador y liquidación.

Panel (A6): permisos de la matriz de A11 por ruta (`requiere_permiso`): consultas `sorteos.ver` (lectura);
cierre, reporte previo y capturas `sorteos.capturar`; confirmación y nueva captura `sorteos.confirmar`;
corrección `sorteos.corregir` (doble aprobación); liquidación `finanzas.pedir` / `finanzas.ver` (lectura).
Rifador (R15, R17): solo el dueño de la rifa. Compradores (C11): resultado público.
"""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.esquemas import AprobacionSalida
from app.modulos.sorteos import cambio_fecha, correccion, lectura, servicio
from app.modulos.sorteos.esquemas import (
    AprobacionCorreccion,
    CierreSalida,
    CopiaGuardada,
    DiaCalendario,
    LiquidacionSalida,
    PedidoConfirmacion,
    PedidoCorreccion,
    PedidoNuevaCaptura,
    ProximoSorteo,
    ProximoSorteoDetalle,
    RechazoCorreccion,
    ReporteSalida,
    ResultadoPublico,
    SolicitudCambioFecha,
    SolicitudCaptura,
    SolicitudDecision,
    SorteoDetalle,
    SorteoResumen,
    SorteoRifador,
)

router = APIRouter(tags=["Sorteos"])

ver_sorteos = requiere_permiso("sorteos.ver", lectura=True)
capturar_sorteos = requiere_permiso("sorteos.capturar")
confirmar_sorteos = requiere_permiso("sorteos.confirmar")
corregir_sorteos = requiere_permiso("sorteos.corregir")
pedir_finanzas = requiere_permiso("finanzas.pedir")
ver_finanzas = requiere_permiso("finanzas.ver", lectura=True)


# ---- Panel (A6) -----------------------------------------------------------------------------------


@router.post(
    "/admin/rifas/{codigo}/cierre-ventas",
    response_model=CierreSalida,
    summary="Cerrar las ventas y enviar el reporte previo al sorteo (A6)",
)
def cerrar_ventas(
    codigo: str, actor: Usuario = Depends(capturar_sorteos), db: Session = Depends(obtener_db)
) -> CierreSalida:
    return CierreSalida(**servicio.cerrar_ventas(db, codigo, actor))


@router.post(
    "/admin/rifas/{codigo}/reporte-previo",
    response_model=ReporteSalida,
    summary="Reintentar el envío del reporte previo al operador (A6)",
)
def reenviar_reporte(
    codigo: str, actor: Usuario = Depends(capturar_sorteos), db: Session = Depends(obtener_db)
) -> ReporteSalida:
    return ReporteSalida(**servicio.reenviar_reporte(db, codigo, actor))


@router.get("/admin/sorteos", response_model=Pagina[SorteoResumen], summary="Cola de sorteos (A6)")
def listar_sorteos(
    estado: Literal["programado", "confirmado"] | None = Query(default=None),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_sorteos),
    db: Session = Depends(obtener_db),
) -> Pagina[SorteoResumen]:
    filas, total = servicio.listar_sorteos(db, estado, pag.desde, pag.por_pagina)
    return pag.armar([SorteoResumen(**s) for s in filas], total)


@router.get(
    "/admin/sorteos/calendario",
    response_model=list[DiaCalendario],
    summary="Calendario del mes: sorteos por día, por confirmar y por capturar (A6)",
)
def calendario(
    mes: str = Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", examples=["2026-12"]),
    _: Usuario = Depends(ver_sorteos),
    db: Session = Depends(obtener_db),
) -> list[DiaCalendario]:
    return [DiaCalendario(**d) for d in servicio.calendario(db, mes)]


@router.get(
    "/admin/sorteos/proximos",
    response_model=Pagina[ProximoSorteo],
    summary="Rifas con lotería que todavía no juegan, con las que caen en festivo (A6)",
)
def proximos(
    pag: Paginacion = Depends(paginacion), _: Usuario = Depends(ver_sorteos), db: Session = Depends(obtener_db)
) -> Pagina[ProximoSorteo]:
    filas, total = cambio_fecha.proximas(db, pag.desde, pag.por_pagina)
    return pag.armar([ProximoSorteo(**f) for f in filas], total)


@router.get(
    "/admin/sorteos/proximos/{codigo}",
    response_model=ProximoSorteoDetalle,
    summary="La fecha del sorteo de una rifa: propuesta, cambios y avisos (A6)",
)
def proximo(
    codigo: str, usuario: Usuario = Depends(ver_sorteos), db: Session = Depends(obtener_db)
) -> ProximoSorteoDetalle:
    return ProximoSorteoDetalle(**cambio_fecha.detalle(db, codigo, usuario))


@router.post(
    "/admin/rifas/{codigo}/fecha-sorteo",
    response_model=ProximoSorteoDetalle,
    summary="Pasar el sorteo a otro día y avisar a los compradores (A6, «Verificada por Clover»)",
)
def cambiar_fecha(
    codigo: str,
    cuerpo: SolicitudCambioFecha,
    actor: Usuario = Depends(confirmar_sorteos),
    db: Session = Depends(obtener_db),
) -> ProximoSorteoDetalle:
    return ProximoSorteoDetalle(**cambio_fecha.cambiar(db, codigo, cuerpo.model_dump(), actor))


@router.post(
    "/admin/rifas/{codigo}/fecha-sorteo/pedido",
    response_model=ProximoSorteoDetalle,
    status_code=201,
    summary="Con autorización: pedir el cambio de fecha con su acto; lo firma otra persona en aprobaciones (A6)",
)
def pedir_cambio_fecha(
    codigo: str,
    cuerpo: SolicitudCambioFecha,
    actor: Usuario = Depends(confirmar_sorteos),
    db: Session = Depends(obtener_db),
) -> ProximoSorteoDetalle:
    return ProximoSorteoDetalle(**cambio_fecha.pedir(db, codigo, cuerpo.model_dump(mode="json"), actor))


@router.post(
    "/admin/rifas/{codigo}/fecha-sorteo/sin-cambio",
    response_model=ProximoSorteoDetalle,
    summary="«La fecha está bien»: Clover no vuelve a proponer ese cambio (A6)",
)
def fecha_esta_bien(
    codigo: str, actor: Usuario = Depends(confirmar_sorteos), db: Session = Depends(obtener_db)
) -> ProximoSorteoDetalle:
    return ProximoSorteoDetalle(**cambio_fecha.descartar(db, codigo, actor))


@router.get(
    "/admin/sorteos/lecturas/{lectura_id}",
    response_model=CopiaGuardada,
    summary="La copia de la página que leyó Clover (A6)",
)
def copia_guardada(
    lectura_id: uuid.UUID, _: Usuario = Depends(ver_sorteos), db: Session = Depends(obtener_db)
) -> CopiaGuardada:
    fila, pagina = lectura.copia(db, lectura_id)
    return CopiaGuardada(
        nombre_fuente=fila.nombre_fuente,
        url=fila.url,
        fecha_sorteo=fila.fecha_sorteo,
        leida_en=fila.leida_en,
        resultado=fila.texto,
        sha256=fila.copia_sha256,
        pagina=pagina,
    )


@router.post(
    "/admin/sorteos/{sorteo_id}/lectura",
    response_model=SorteoDetalle,
    summary="Volver a leer ahora las páginas de la lotería (A6)",
)
def volver_a_leer(
    sorteo_id: uuid.UUID,
    actor: Usuario = Depends(requiere_permiso("sorteos.capturar", "sorteos.confirmar")),
    db: Session = Depends(obtener_db),
) -> SorteoDetalle:
    return SorteoDetalle(**lectura.leer_ya(db, sorteo_id, actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/decision",
    response_model=SorteoDetalle,
    summary="Resolver una duda del resultado: elegir el número o escribir el que se ve (A6)",
)
def decidir(
    sorteo_id: uuid.UUID,
    cuerpo: SolicitudDecision,
    actor: Usuario = Depends(confirmar_sorteos),
    db: Session = Depends(obtener_db),
) -> SorteoDetalle:
    return SorteoDetalle(**lectura.decidir(db, sorteo_id, cuerpo.model_dump(), actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/lectura/descarte",
    response_model=SorteoDetalle,
    summary="«No es este sorteo»: quitar la lectura de otro día (A6)",
)
def descartar_lectura(
    sorteo_id: uuid.UUID, actor: Usuario = Depends(confirmar_sorteos), db: Session = Depends(obtener_db)
) -> SorteoDetalle:
    return SorteoDetalle(**lectura.descartar(db, sorteo_id, actor))


@router.get(
    "/admin/sorteos/{sorteo_id}",
    response_model=SorteoDetalle,
    summary="Detalle del sorteo: fuentes, comparación y separación de funciones (A6)",
)
def detalle_sorteo(
    sorteo_id: uuid.UUID, usuario: Usuario = Depends(ver_sorteos), db: Session = Depends(obtener_db)
) -> SorteoDetalle:
    return SorteoDetalle(**servicio.detalle_sorteo(db, sorteo_id, usuario))


@router.post(
    "/admin/sorteos/{sorteo_id}/capturas",
    response_model=SorteoDetalle,
    summary="Capturar el resultado oficial de una fuente (A6)",
)
def capturar(
    sorteo_id: uuid.UUID,
    datos: SolicitudCaptura,
    actor: Usuario = Depends(capturar_sorteos),
    db: Session = Depends(obtener_db),
) -> SorteoDetalle:
    return SorteoDetalle(**servicio.capturar_resultado(db, sorteo_id, datos.model_dump(), actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/confirmacion",
    response_model=SorteoDetalle,
    summary="Confirmar el resultado: ganador o número no vendido (A6)",
)
def confirmar(
    sorteo_id: uuid.UUID, actor: Usuario = Depends(confirmar_sorteos), db: Session = Depends(obtener_db)
) -> SorteoDetalle:
    return SorteoDetalle(**servicio.confirmar_resultado(db, sorteo_id, actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/pedidos-confirmacion",
    response_model=SorteoDetalle,
    summary="Pedirle a una persona del equipo que confirme: le llega un correo y queda en la bitácora (A6)",
)
def pedir_confirmacion(
    sorteo_id: uuid.UUID,
    cuerpo: PedidoConfirmacion,
    actor: Usuario = Depends(requiere_permiso("sorteos.capturar", "sorteos.confirmar")),
    db: Session = Depends(obtener_db),
) -> SorteoDetalle:
    return SorteoDetalle(**servicio.pedir_confirmacion(db, sorteo_id, cuerpo.responsable, cuerpo.nota, actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/pedidos-captura",
    response_model=SorteoDetalle,
    summary="Pedir una nueva captura de una fuente; no cuenta para confirmar hasta reemplazarla (A6)",
)
def pedir_nueva_captura(
    sorteo_id: uuid.UUID,
    cuerpo: PedidoNuevaCaptura,
    actor: Usuario = Depends(confirmar_sorteos),
    db: Session = Depends(obtener_db),
) -> SorteoDetalle:
    return SorteoDetalle(**servicio.pedir_nueva_captura(db, sorteo_id, cuerpo.fuente, cuerpo.nota, actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/correccion",
    response_model=AprobacionSalida,
    status_code=201,
    summary="Pedir la corrección de un resultado confirmado: aprobación 1 de 2 (A6)",
)
def pedir_correccion(
    sorteo_id: uuid.UUID,
    cuerpo: PedidoCorreccion,
    actor: Usuario = Depends(corregir_sorteos),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    fuentes = [f.model_dump(mode="json") for f in cuerpo.fuentes]
    ap = correccion.pedir(db, actor, str(sorteo_id), cuerpo.motivo_codigo, cuerpo.motivo_detalle, fuentes)
    return AprobacionSalida(**aprobaciones.salida(db, ap, actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/correccion/aprobacion",
    response_model=AprobacionSalida,
    summary="Dar la segunda aprobación a la corrección del resultado (A6)",
)
def aprobar_correccion(
    sorteo_id: uuid.UUID,
    cuerpo: AprobacionCorreccion,
    actor: Usuario = Depends(corregir_sorteos),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    ap = correccion.aprobar(db, actor, str(sorteo_id), cuerpo.nota, cuerpo.reviso_evidencias)
    return AprobacionSalida(**aprobaciones.salida(db, ap, actor))


@router.post(
    "/admin/sorteos/{sorteo_id}/correccion/rechazo",
    response_model=AprobacionSalida,
    summary="Rechazar la corrección del resultado: el confirmado se mantiene (A6)",
)
def rechazar_correccion(
    sorteo_id: uuid.UUID,
    cuerpo: RechazoCorreccion,
    actor: Usuario = Depends(corregir_sorteos),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    ap = correccion.rechazar(db, actor, str(sorteo_id), cuerpo.motivo_codigo, cuerpo.motivo_detalle)
    return AprobacionSalida(**aprobaciones.salida(db, ap, actor))


@router.post(
    "/admin/rifas/{codigo}/liquidacion",
    response_model=LiquidacionSalida,
    status_code=201,
    summary="Calcular la liquidación de una rifa sorteada (A6, R17)",
)
def liquidar(
    codigo: str, actor: Usuario = Depends(pedir_finanzas), db: Session = Depends(obtener_db)
) -> LiquidacionSalida:
    return LiquidacionSalida(**servicio.liquidar(db, codigo, actor))


@router.get(
    "/admin/rifas/{codigo}/liquidacion",
    response_model=LiquidacionSalida,
    summary="Liquidación de una rifa (A6, R17)",
)
def ver_liquidacion_panel(
    codigo: str, _: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)
) -> LiquidacionSalida:
    return LiquidacionSalida(**servicio.ver_liquidacion(db, codigo))


# ---- Rifador (R15, R17) ---------------------------------------------------------------------------


@router.get(
    "/rifador/rifas/{codigo}/sorteo",
    response_model=SorteoRifador,
    summary="Sorteo y resultado de mi rifa (R15)",
)
def sorteo_rifador(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> SorteoRifador:
    return SorteoRifador(**servicio.sorteo_rifador(db, codigo, rifador))


@router.get(
    "/rifador/rifas/{codigo}/liquidacion",
    response_model=LiquidacionSalida,
    summary="Liquidación de mi rifa (R17)",
)
def liquidacion_rifador(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> LiquidacionSalida:
    return LiquidacionSalida(**servicio.ver_liquidacion(db, codigo, rifador))


# ---- Compradores (C11) ----------------------------------------------------------------------------


@router.get(
    "/rifas/{codigo}/resultado",
    response_model=ResultadoPublico,
    summary="Resultado del sorteo de una rifa (C11). Con sesión, incluye tus números.",
)
def resultado(
    codigo: str,
    usuario: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> ResultadoPublico:
    return ResultadoPublico(**servicio.resultado_publico(db, codigo, usuario))
