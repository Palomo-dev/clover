"""Rutas de rifas: crear la rifa por pasos (R7 a R13), simulador (R8), revisión y radicación del panel
(A4, A5) y catálogo público para compradores (C1 a C3).

Las rutas de números, reservas y resultado de una rifa (`/rifas/{codigo}/numeros`, `/reservas`,
`/resultado`) son de los módulos boletos y sorteos.
"""

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.db import obtener_db
from app.core.errores import NoEncontrado
from app.core.limites import limitar
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador
from app.modulos.acceso.esquemas import CasoAsignado, PasarCaso
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.esquemas import AprobacionSalida, RechazoAprobacion, SegundaAprobacion
from app.modulos.pagos import servicio as pagos
from app.modulos.rifas import ciclo, compradores, facturas, servicio, tramites
from app.modulos.rifas.esquemas import (
    AccionPanelSalida,
    AccionTramiteSalida,
    CompradorDeRifa,
    CompraMinimaEntrada,
    DecisionEntrada,
    DesistimientoEntrada,
    EnvioEntrada,
    EvidenciaEntrada,
    EvidenciaSalida,
    FilaTramite,
    LeerFacturaEntrada,
    LeerFacturaSalida,
    LeerSerialEntrada,
    LeerSerialSalida,
    ListaMisRifas,
    ListaRifasPanel,
    NumerosEntrada,
    PagoPrevioCreado,
    PagoPrevioEntrada,
    PolizaEntrada,
    PremioEntrada,
    RadicacionEntrada,
    ReaperturaEntrada,
    RespuestaOperadorEntrada,
    RespuestaSimuladaEntrada,
    ResumenSalida,
    RifaDetalle,
    RifaPanelDetalle,
    SimulacionEntrada,
    SimulacionSalida,
    SorteoEntrada,
)
from app.modulos.rifas.modelos import EstadoRifa

router = APIRouter()

RIFADOR = ["Rifas · rifador"]
PANEL = ["Rifas · panel"]
PUBLICO = ["Rifas · compradores"]

PARCIAL = Query(
    False,
    description="true: autoguardado; guarda lo que llegue sin exigir el paso completo. "
    "false («Siguiente»): el paso debe quedar completo.",
)


def _detalle(db: Session, codigo: str) -> dict[str, Any]:
    return servicio.detalle(db, ciclo.obtener(db, codigo))


# ---- Rifador ---------------------------------------------------------------------------------------


@router.post(
    "/rifador/rifas",
    response_model=RifaDetalle,
    status_code=201,
    tags=RIFADOR,
    summary="Crear una rifa en borrador (R7)",
)
def crear(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    rifa = servicio.crear_borrador(db, usuario)
    return servicio.detalle(db, rifa)


@router.get("/rifador/rifas", response_model=ListaMisRifas, tags=RIFADOR, summary="Mis rifas (paginado)")
def mis_rifas(
    incluir_canceladas: bool = Query(False, description="true: incluye los borradores descartados"),
    con_detalle: bool = Query(False, description="true: cada fila trae su detalle y no hay que pedirlas una por una"),
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.mis_rifas(db, usuario, pag, incluir_canceladas, con_detalle)


@router.get(
    "/rifador/rifas/{codigo}",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Mi rifa: pasos, faltantes, pago previo y estado de la revisión (R7 a R13)",
)
def ver(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return servicio.detalle(db, servicio.rifa_del_rifador(db, codigo, usuario))


@router.delete(
    "/rifador/rifas/{codigo}",
    status_code=204,
    tags=RIFADOR,
    summary="Descartar un borrador: pasa a «cancelada» (R7 a R12). Otros estados → 409",
)
def descartar(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Response:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.descartar(db, rifa, usuario)
    return Response(status_code=204)


@router.put("/rifador/rifas/{codigo}/premio", response_model=RifaDetalle, tags=RIFADOR, summary="Premio (R7)")
def premio(
    codigo: str,
    cuerpo: PremioEntrada,
    parcial: bool = PARCIAL,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.guardar_premio(db, rifa, cuerpo.model_dump(exclude_unset=True), parcial)
    return _detalle(db, codigo)


@router.put(
    "/rifador/rifas/{codigo}/numeros", response_model=RifaDetalle, tags=RIFADOR, summary="Números y precio (R8)"
)
def numeros(
    codigo: str,
    cuerpo: NumerosEntrada,
    parcial: bool = PARCIAL,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.guardar_numeros(db, rifa, cuerpo.model_dump(exclude_unset=True), parcial)
    return _detalle(db, codigo)


@router.put(
    "/rifador/rifas/{codigo}/sorteo",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Sorteo: lotería y fecha válida, y cómo se elige al ganador (R9)",
)
def sorteo(
    codigo: str,
    cuerpo: SorteoEntrada,
    parcial: bool = PARCIAL,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.guardar_sorteo(db, rifa, cuerpo.model_dump(exclude_unset=True), parcial)
    return _detalle(db, codigo)


@router.post(
    "/rifador/rifas/{codigo}/evidencias",
    response_model=EvidenciaSalida,
    status_code=201,
    tags=RIFADOR,
    summary="Subir factura, serial o prueba de propiedad (R10). Reemplaza la del mismo tipo",
    dependencies=[Depends(limitar("factura", 60))],
)
def agregar_evidencia(
    codigo: str,
    cuerpo: EvidenciaEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    if cuerpo.tipo == "factura":
        servicio.leer_factura(db, usuario, codigo, cuerpo.archivo_ref)  # antes de bloquear la rifa: toma unos segundos
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    ev = servicio.agregar_evidencia(db, rifa, cuerpo.tipo, cuerpo.archivo_ref, cuerpo.datos)
    return servicio.evidencia_salida(ev)


@router.post(
    "/rifador/rifas/{codigo}/factura/lectura",
    response_model=LeerFacturaSalida,
    tags=RIFADOR,
    summary="Leer la factura recién subida (R10): si no sirve o es de otra persona, dice por qué; si no, qué dice",
    dependencies=[Depends(limitar("factura", 60))],
)
def leer_factura(
    codigo: str,
    cuerpo: LeerFacturaEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    leida = servicio.leer_factura(db, usuario, codigo, cuerpo.archivo_ref, cuerpo.premio_id, cuerpo.serial)
    return {"lectura": facturas.salida(leida)}


@router.post(
    "/rifador/rifas/{codigo}/serial/lectura",
    response_model=LeerSerialSalida,
    tags=RIFADOR,
    summary="Leer la foto del serial recién subida (R10): el número que sale y si es el de la factura. No guarda nada",
    dependencies=[Depends(limitar("factura", 60))],
)
def leer_serial(
    codigo: str,
    cuerpo: LeerSerialEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    leida = servicio.leer_serial(db, usuario, codigo, cuerpo.archivo_ref, cuerpo.premio_id, cuerpo.factura_ref)
    return {"lectura": leida}


@router.delete(
    "/rifador/rifas/{codigo}/evidencias/{evidencia_id}",
    status_code=204,
    tags=RIFADOR,
    summary="Quitar un documento (R10)",
)
def quitar_evidencia(
    codigo: str,
    evidencia_id: uuid.UUID,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Response:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.quitar_evidencia(db, rifa, evidencia_id)
    return Response(status_code=204)


@router.put(
    "/rifador/rifas/{codigo}/poliza",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Póliza: cotizar con la aseguradora aliada o subir una propia (R11)",
)
def poliza(
    codigo: str,
    cuerpo: PolizaEntrada,
    parcial: bool = PARCIAL,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.guardar_poliza(db, rifa, cuerpo.model_dump(exclude_unset=True), parcial)
    return _detalle(db, codigo)


@router.get(
    "/rifador/rifas/{codigo}/compradores",
    response_model=Pagina[CompradorDeRifa],
    tags=RIFADOR,
    summary="Quiénes compraron: una fila por persona con el total de sus boletos vigentes (R14)",
)
def compradores_de_rifa(
    codigo: str,
    orden: compradores.Orden = Query("recientes", description="recientes: última compra; boletos: quien más lleva"),
    alias: str = Query("", max_length=60, description="Parte del alias"),
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Pagina[Any]:
    return compradores.listar(db, servicio.rifa_del_rifador(db, codigo, usuario), pag, orden, alias)


@router.get(
    "/rifador/rifas/{codigo}/resumen",
    response_model=ResumenSalida,
    tags=RIFADOR,
    summary="Revisa y paga: bloques, pago previo con la fuente de cada porcentaje, faltantes y cupo (R12)",
)
def resumen(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return servicio.resumen(db, servicio.rifa_del_rifador(db, codigo, usuario))


@router.post(
    "/rifador/rifas/{codigo}/pago-previo",
    response_model=PagoPrevioCreado,
    status_code=201,
    tags=RIFADOR,
    summary="Pagar y enviar a revisión (R12). Abre la pasarela; la rifa pasa a revisión al aprobarse el pago",
)
def pago_previo(
    codigo: str,
    cuerpo: PagoPrevioEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> PagoPrevioCreado:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    pago, previo = servicio.iniciar_pago_previo(
        db, rifa, cuerpo.medio, cuerpo.confirma_veracidad, cuerpo.acepta_reglamento, usuario
    )
    url = pagos.abrir(db, pago)
    return PagoPrevioCreado(
        referencia=pago.referencia,
        estado=pago.estado,
        medio=pago.medio,
        monto=pago.monto,
        derechos=previo.derechos,
        comision=previo.comision,
        poliza=previo.poliza,
        url_pasarela=url,
    )


@router.post(
    "/rifador/rifas/{codigo}/envio",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Enviar a revisión sin pago: rifa «Verificada por Clover» (R12)",
)
def envio(
    codigo: str, cuerpo: EnvioEntrada, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.enviar(db, rifa, cuerpo.confirma_veracidad, cuerpo.acepta_reglamento, usuario)
    return _detalle(db, codigo)


@router.post(
    "/rifador/rifas/{codigo}/reenvio",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Reenviar a revisión después de corregir, sin pagar de nuevo (R10 modo corrección, R13)",
)
def reenvio(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.reenviar(db, rifa, usuario)
    return _detalle(db, codigo)


@router.post(
    "/rifador/rifas/{codigo}/publicacion",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Publicar la rifa autorizada, o aprobada si es «verificada»: se abren las ventas (R13)",
)
def publicacion(
    codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.publicar(db, rifa, usuario)
    return _detalle(db, codigo)


@router.put(
    "/rifador/rifas/{codigo}/compra-minima",
    response_model=RifaDetalle,
    tags=RIFADOR,
    summary="Bajar o quitar la compra mínima con la rifa en venta: nunca sube",
)
def compra_minima(
    codigo: str,
    cuerpo: CompraMinimaEntrada,
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    rifa = servicio.rifa_del_rifador(db, codigo, usuario, bloquear=True)
    servicio.bajar_compra_minima(db, rifa, cuerpo.cantidad, usuario)
    return _detalle(db, codigo)


# ---- Simulador -------------------------------------------------------------------------------------


@router.post(
    "/simulaciones",
    response_model=SimulacionSalida,
    tags=["Rifas · simulador"],
    summary="Simulador de números y precio: regla del premio mínimo, pago previo y lo que te queda (R8)",
    dependencies=[Depends(limitar("simulaciones"))],
)
def simulacion(cuerpo: SimulacionEntrada, db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return servicio.simular(
        db,
        cuerpo.cantidad,
        cuerpo.precio,
        cuerpo.valor_premio,
        cuerpo.poliza,
        cuerpo.nivel_garantias,
        cuerpo.compra_minima,
        cuerpo.quien_paga_gastos,
    )


# ---- Panel -----------------------------------------------------------------------------------------
# Permisos por ruta (matriz de A11): A4 lee con `rifas.ver` y decide con `rifas.decidir`; la reapertura pide
# `rifas.reabrir`; A5 lee con `autorizaciones.ver` y tramita con `autorizaciones.tramitar`. La fiscalización
# lee todo y recibe SOLO_LECTURA al escribir.

_ver_rifas = requiere_permiso("rifas.ver", "autorizaciones.ver", lectura=True)


@router.get("/admin/rifas", response_model=ListaRifasPanel, tags=PANEL, summary="Revisión de rifas: la cola (A4)")
def cola_panel(
    estado: EstadoRifa | None = Query(None, description="Por ejemplo en_revision"),
    q: str | None = Query(None, max_length=80, description="Código, premio, rifador o radicado"),
    loteria: str | None = Query(None, max_length=60, description="Código o nombre de la lotería"),
    riesgo: Literal["alto", "medio", "bajo"] | None = Query(None),
    orden: Literal["riesgo_y_vencimiento", "recibido"] | None = Query(
        None, description="recibido (por omisión): las más viejas primero"
    ),
    nivel: Literal["verificada", "cinco_garantias"] | None = Query(None, description="Nivel de garantías"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(_ver_rifas),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.listar_panel(db, estado.value if estado else None, pag, q, loteria, riesgo, orden, nivel)


@router.get(
    "/admin/tramites",
    response_model=Pagina[FilaTramite],
    tags=PANEL,
    summary="Autorizaciones: trámites por paso con plazos en días hábiles (A5)",
)
def cola_tramites(
    paso: Literal["por_radicar", "esperando", "por_registrar", "autorizada", "negada"] | None = Query(
        None, description="Sin paso: los pendientes (por radicar, esperando y por registrar)"
    ),
    modo: Literal["simulado", "aliado", "propio"] | None = Query(None),
    loteria: str | None = Query(None, max_length=60),
    q: str | None = Query(None, max_length=80, description="Rifa, código, rifador o radicado"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(requiere_permiso("autorizaciones.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> Pagina[dict[str, Any]]:
    return tramites.cola(db, pag, paso, modo, loteria, q)


@router.get(
    "/admin/rifas/{codigo}",
    response_model=RifaPanelDetalle,
    tags=PANEL,
    summary="Detalle para revisar o radicar: premio, evidencias, póliza, pagos, rifador, chequeo e historial (A4, A5)",
)
def detalle_panel(codigo: str, _: Usuario = Depends(_ver_rifas), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return servicio.detalle_panel(db, ciclo.obtener(db, codigo))


@router.post(
    "/admin/rifas/{codigo}/asignacion",
    response_model=CasoAsignado,
    tags=PANEL,
    summary="Pasarle la revisión de la rifa a otra persona del equipo, con motivo (A4)",
)
def pasar_rifa(
    codigo: str,
    cuerpo: PasarCaso,
    actor: Usuario = Depends(requiere_permiso("rifas.decidir")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.pasar(db, actor, "rifa", codigo, cuerpo.responsable, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.post(
    "/admin/tramites/{codigo}/asignacion",
    response_model=CasoAsignado,
    tags=PANEL,
    summary="Pasarle la autorización de la rifa a otra persona del equipo, con motivo (A5)",
)
def pasar_tramite(
    codigo: str,
    cuerpo: PasarCaso,
    actor: Usuario = Depends(requiere_permiso("autorizaciones.tramitar")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.pasar(
        db, actor, "autorizacion", codigo, cuerpo.responsable, cuerpo.motivo_codigo, cuerpo.motivo_detalle
    )


@router.post(
    "/admin/rifas/{codigo}/decision",
    response_model=AccionPanelSalida,
    tags=PANEL,
    summary="Aprobar, devolver o rechazar una rifa en revisión, con motivo de la lista (A4)",
)
def decision(
    codigo: str,
    cuerpo: DecisionEntrada,
    admin: Usuario = Depends(requiere_permiso("rifas.decidir")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.decidir(
        db,
        codigo,
        cuerpo.decision,
        cuerpo.motivo,
        cuerpo.observaciones,
        admin,
        motivo_codigo=cuerpo.motivo_codigo,
        motivo_detalle=cuerpo.motivo_detalle,
        motivos=cuerpo.motivos,
        comprobaciones=[c.model_dump() for c in cuerpo.comprobaciones] if cuerpo.comprobaciones is not None else None,
    )


@router.post(
    "/admin/rifas/{codigo}/reapertura",
    response_model=AprobacionSalida,
    status_code=201,
    tags=PANEL,
    summary="Pedir la reapertura de una rifa rechazada: primera aprobación de «rifa.reabrir» (A4)",
)
def reapertura(
    codigo: str,
    cuerpo: ReaperturaEntrada,
    actor: Usuario = Depends(requiere_permiso("rifas.reabrir")),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    ap = aprobaciones.pedir(
        db, actor, servicio.ACCION_REABRIR, codigo.upper(), cuerpo.motivo_codigo, cuerpo.motivo_detalle
    )
    return AprobacionSalida(**aprobaciones.salida(db, ap, actor))


@router.post(
    "/admin/rifas/{codigo}/reapertura/aprobacion",
    response_model=AprobacionSalida,
    tags=PANEL,
    summary="Segunda aprobación de la reapertura: la rifa vuelve a revisión (A4)",
)
def reapertura_aprobacion(
    codigo: str,
    cuerpo: SegundaAprobacion | None = None,
    actor: Usuario = Depends(requiere_permiso("rifas.reabrir")),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    pendiente = servicio.aprobacion_pendiente(db, codigo)
    ap = aprobaciones.aprobar(db, actor, str(pendiente.id), cuerpo.nota if cuerpo else None)
    return AprobacionSalida(**aprobaciones.salida(db, ap, actor))


@router.post(
    "/admin/rifas/{codigo}/reapertura/rechazo",
    response_model=AprobacionSalida,
    tags=PANEL,
    summary="Rechazar la reapertura pedida, con motivo de la lista «rechazo_reapertura» (A4)",
)
def reapertura_rechazo(
    codigo: str,
    cuerpo: RechazoAprobacion,
    actor: Usuario = Depends(requiere_permiso("rifas.reabrir")),
    db: Session = Depends(obtener_db),
) -> AprobacionSalida:
    pendiente = servicio.aprobacion_pendiente(db, codigo)
    ap = aprobaciones.rechazar(db, actor, str(pendiente.id), cuerpo.motivo_codigo, cuerpo.motivo_detalle)
    return AprobacionSalida(**aprobaciones.salida(db, ap, actor))


@router.post(
    "/admin/rifas/{codigo}/radicacion",
    response_model=AccionPanelSalida,
    tags=PANEL,
    summary="Radicar la rifa aprobada ante el operador; cuerpo opcional para la radicación propia (A5)",
)
def radicacion(
    codigo: str,
    cuerpo: RadicacionEntrada | None = None,
    admin: Usuario = Depends(requiere_permiso("autorizaciones.tramitar")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return tramites.radicar(db, codigo, admin, cuerpo.model_dump() if cuerpo else None)


@router.post(
    "/admin/rifas/{codigo}/respuesta-operador",
    response_model=AccionTramiteSalida,
    tags=PANEL,
    summary="Registrar la respuesta del operador: autorizada, con observaciones o negada (A5)",
)
def respuesta_operador(
    codigo: str,
    cuerpo: RespuestaOperadorEntrada,
    admin: Usuario = Depends(requiere_permiso("autorizaciones.tramitar")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return tramites.respuesta_operador(db, codigo, admin, cuerpo.model_dump())


@router.post(
    "/admin/rifas/{codigo}/desistimiento",
    response_model=AccionPanelSalida,
    tags=PANEL,
    summary="Desistir del trámite: la rifa aprobada o radicada vuelve al rifador (A5)",
)
def desistimiento(
    codigo: str,
    cuerpo: DesistimientoEntrada,
    admin: Usuario = Depends(requiere_permiso("autorizaciones.tramitar")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return tramites.desistir(db, codigo, admin, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.post(
    "/ensayo/operador/{codigo}/respuesta",
    response_model=AccionTramiteSalida,
    tags=["Ensayo"],
    summary="Operador simulado: responde a una rifa radicada que espera respuesta (A5, solo local y ensayo)",
)
def respuesta_simulada(
    codigo: str,
    cuerpo: RespuestaSimuladaEntrada,
    admin: Usuario = Depends(requiere_permiso("autorizaciones.tramitar")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    if not obtener_settings().permite_herramientas_de_ensayo:
        raise NoEncontrado()
    return tramites.simular_respuesta(db, codigo, admin, cuerpo.tipo, cuerpo.demora_dias, cuerpo.registrar)


# ---- Premios y combos -------------------------------------------------------------------------------

from app.modulos.rifas import rutas_premios  # noqa: E402

router.include_router(rutas_premios.router)


# ---- Catálogo público --------------------------------------------------------------------------------
# Las rutas públicas (C1 a C3) viven en `rutas_publicas.py` (comprador, segunda ronda) y se montan aquí
# para no cambiar `main.py`.

from app.modulos.rifas import rutas_publicas  # noqa: E402

router.include_router(rutas_publicas.router)
