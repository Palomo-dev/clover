"""Rutas del módulo dinero_entrega. Delgadas: validan la entrada y llaman al servicio.

Comprador (C12–C14): `/premios…` (titular del boleto ganador). Rifador (R16, R17): `/rifador/rifas/{codigo}/…`.
Panel (A7, A8): `/admin/finanzas/…`, `/admin/entregas/…`, con los permisos de la matriz de A11.
Avisos firmados (servidor a servidor): `/dinero/avisos/banco` y `/dinero/avisos/pasarela`.
Ensayo (404 en producción): `/ensayo/banco/…`, `/ensayo/pasarela/devoluciones/…`, `/ensayo/pasarela/contracargos`,
`/ensayo/pasarela/corte`.
"""

import uuid
from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Header, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.cuerpo import cuerpo_crudo
from app.core.db import obtener_db
from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.esquemas import AprobacionSalida
from app.modulos.dinero_entrega import (
    avisos,
    conciliacion,
    contracargos,
    desembolsos,
    desembolsos_automaticos,
    deudas,
    devoluciones,
    entregas,
    finanzas,
    giros,
    libro,
    no_vendido,
    vivienda,
)
from app.modulos.dinero_entrega.modelos import Desembolso, DestinatarioDevolucion, Devolucion
from app.modulos.dinero_entrega.proveedores import aviso_firmado
from app.modulos.rifas import ciclo

router = APIRouter()
Json = dict[str, Any]

ver_finanzas = requiere_permiso("finanzas.ver", lectura=True)
ver_entregas = requiere_permiso("entregas.ver", lectura=True)
cerrar_entregas = requiere_permiso("entregas.cerrar")
simular_dinero = requiere_permiso("finanzas.pedir")  # los simuladores mueven los libros
decidir_perfiles = requiere_permiso("perfiles.decidir")


PremioDelCombo = Annotated[
    uuid.UUID | None,
    Query(
        description="Id del premio, en un combo. Al leer, sin él llega el premio que sigue (y `combo` con todos); "
        "al escribir es obligatorio: 422 `PREMIO_REQUERIDO`. Con un solo premio no hace falta."
    ),
]


# ---- Esquemas de entrada ------------------------------------------------------------------------------


class Motivo(BaseModel):
    motivo_codigo: str | None = Field(default=None, examples=["entrega_vencida"])
    motivo_detalle: str | None = Field(default=None, max_length=1000)


class MotivoLibre(BaseModel):
    motivo: str = Field(max_length=500, description="Por qué, con al menos 10 caracteres")


class RegistroGiro(BaseModel):
    valor: int = Field(description="Pesos enteros: todo lo que falta por girar de esa rifa")
    fecha: date = Field(description="Día en que salió del banco")
    referencia: str = Field(min_length=4, max_length=64, description="La que dio el banco")
    soporte_ref: str = Field(description="Referencia ARC-… (propósito «soporte_giro»: PDF, JPG o PNG)")
    nota: str | None = Field(default=None, max_length=1000)


class MensajeAlRifador(BaseModel):
    texto: str | None = Field(default=None, description="Hasta 2.000 caracteres")


class EnvioVerificacion(BaseModel):
    cedula_frente_ref: str | None = Field(default=None, description="Referencia ARC-… (propósito «identidad»)")
    cedula_reverso_ref: str | None = None
    selfie_ref: str | None = None
    biometria_autorizada: bool = Field(description="Sin autorización: verificación en persona el día de la entrega")
    escenario: Literal["aprobada", "en_revision", "rechazada", "no_coincide"] | None = Field(
        default=None, description="Solo ensayo: respuesta del proveedor simulado"
    )
    motivo_codigo: str | None = Field(default=None, description="Solo ensayo: motivo del rechazo simulado")


class Aceptacion(BaseModel):
    direccion: str | None = Field(default=None, max_length=200, description="Solo la ve el rifador, para esta entrega")


class Contrapropuesta(BaseModel):
    fecha: date
    franja: str = Field(examples=["09:00-12:00"])
    comentario: str | None = Field(default=None, max_length=200)
    direccion: str | None = Field(default=None, max_length=200, description="Solo la ve el rifador, para esta entrega")


class AceptacionRifador(BaseModel):
    """Hace falta cuando quien ganó propuso primero: el rifador no ha dicho quién entrega ni dónde."""

    lugar: str | None = Field(default=None, max_length=200)
    quien_entrega: str | None = Field(default=None, max_length=120)
    telefono: str | None = Field(default=None, max_length=20)


class Declaracion(BaseModel):
    archivo_ref: str = Field(description="Referencia ARC-… de la declaración firmada (PDF, JPG o PNG)")


class Recibido(BaseModel):
    confirmo: bool = Field(description="«Recibí el premio nuevo, en su empaque y en buen estado.»")


class Propuesta(BaseModel):
    fecha: date
    franja: str | None = Field(default=None, examples=["09:00-12:00"])
    hora: str | None = Field(default=None, examples=["10:30"])
    lugar: str = Field(max_length=200)
    quien_entrega: str = Field(max_length=120)
    telefono: str = Field(max_length=20)
    comentario: str | None = Field(default=None, max_length=200)


class ActaEntrada(BaseModel):
    codigo_verificacion: str | None = Field(
        default=None, description="Código único que el ganador le da al rifador al recibir el premio (A-18)"
    )
    entregado_en: str | None = Field(default=None, description="ISO con zona; por omisión, ahora")
    lugar: str | None = None
    serial: str | None = None
    foto_premio_ref: str | None = None
    foto_con_ganador_ref: str | None = None
    tarjeta_propiedad_ref: str | None = None
    autoriza_fotos: bool = False
    autoriza_publicar: bool = False
    firma_entrega_ref: str | None = None
    firma_entrega_en: str | None = None
    firma_recibe_ref: str | None = None
    firma_recibe_en: str | None = None
    declaracion_rifador_aceptada: bool = False
    cedula_vista_en_persona: bool = False


class PasoVivienda(BaseModel):
    fecha: date = Field(description="La del documento; en `cita`, la de la notaría")
    archivo_ref: str | None = Field(
        default=None, description="ARC-… en PDF (propósito «acta_entrega»); no va en `cita`"
    )
    notaria: str | None = Field(default=None, max_length=120, examples=["Notaría 00 de Medellín"])
    hora: str | None = Field(default=None, examples=["09:00"], description="Solo en `cita`")
    numero: str | None = Field(default=None, max_length=40, description="Número de la escritura o del radicado")
    a_nombre_de_quien_gano: bool = Field(default=False, description="Obligatorio en `certificado`")


class Cierre(BaseModel):
    revisado: bool = Field(description="«Revisé el acta, la declaración juramentada y la foto.»")
    revision: dict[str, bool] = Field(default_factory=dict, description="Casillas de la lista de revisión")


class DecisionVerificacion(BaseModel):
    decision: Literal["aprobar", "rechazar"]
    motivo_codigo: str | None = None
    motivo_detalle: str | None = None
    nota: str | None = None


class Pausa(BaseModel):
    motivo: str = Field(min_length=10, max_length=500)


class AprobacionDinero(BaseModel):
    revisado: bool = Field(default=False, description="«Revisé el desglose y la cuenta de destino.» (desembolsos)")
    motivo_codigo: str | None = Field(
        default=None, description="Obligatorio sobre el umbral (lista aprobar_desembolso)"
    )
    motivo_detalle: str | None = None
    nota: str | None = None


class PedidoDevolucion(BaseModel):
    tipo: Literal["boleto", "compradores_rifa", "pago_sin_boleto", "pago_previo_rifador"]
    rifa_codigo: str | None = None
    boletos: list[uuid.UUID] = Field(default_factory=list)
    pago_referencia: str | None = None
    motivo_codigo: str
    motivo_detalle: str | None = None
    caso: str | None = None


class RespuestaContracargo(BaseModel):
    evidencias: list[str] = Field(examples=[["boleto_nominativo", "segundo_paso"]])


class LecturaCorte(BaseModel):
    fecha: date | None = None


class ResolucionNoVendido(BaseModel):
    opcion: Literal["sortear_de_nuevo", "devolver_a_compradores"]
    nota: str | None = Field(default=None, max_length=500)


# ---- C12–C14 · Ganador -----------------------------------------------------------------------------


@router.get("/premios", tags=["Premios"], summary="Mis premios por reclamar o entregados (C12)")
def mis_premios(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> list[Json]:
    return entregas.mis_premios(db, usuario)


@router.get("/premios/{boleto_id}", tags=["Premios"], summary="Premio con sus tres pasos, plazo y entrega (C12–C14)")
def premio(
    boleto_id: uuid.UUID,
    premio: PremioDelCombo = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.reclamo(db, usuario, boleto_id, premio)


@router.post(
    "/premios/{boleto_id}/verificacion",
    tags=["Premios"],
    summary="Enviar la verificación de identidad del ganador (C13)",
)
def verificar(
    boleto_id: uuid.UUID,
    cuerpo: EnvioVerificacion,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Json:
    datos = cuerpo.model_dump()
    if obtener_settings().es_produccion:
        datos["escenario"] = datos["motivo_codigo"] = None
    return entregas.enviar_verificacion(db, usuario, boleto_id, datos)


@router.post(
    "/premios/{boleto_id}/entrega/aceptacion",
    tags=["Premios"],
    summary="Aceptar la propuesta de entrega del rifador (C14)",
)
def aceptar_propuesta(
    boleto_id: uuid.UUID,
    cuerpo: Aceptacion,
    premio: PremioDelCombo = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.aceptar_ganador(db, usuario, boleto_id, cuerpo.model_dump(), premio)


@router.post(
    "/premios/{boleto_id}/entrega/contrapropuesta",
    tags=["Premios"],
    summary="Proponer fecha y franja, primero o en respuesta al rifador (C14)",
)
def contraproponer(
    boleto_id: uuid.UUID,
    cuerpo: Contrapropuesta,
    premio: PremioDelCombo = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.contraproponer_ganador(db, usuario, boleto_id, cuerpo.model_dump(mode="json"), premio)


@router.post(
    "/premios/{boleto_id}/codigo",
    tags=["Premios"],
    summary="Generar un código de verificación nuevo; se muestra una sola vez (C12, A-18)",
)
def codigo_nuevo(
    boleto_id: uuid.UUID, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Json:
    return entregas.generar_codigo(db, usuario, boleto_id)


@router.put("/premios/{boleto_id}/declaracion", tags=["Premios"], summary="Subir la declaración jurada firmada (C14)")
def declaracion(
    boleto_id: uuid.UUID,
    cuerpo: Declaracion,
    premio: PremioDelCombo = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.subir_declaracion_ganador(db, usuario, boleto_id, cuerpo.archivo_ref, premio)


@router.post(
    "/premios/{boleto_id}/recibido", tags=["Premios"], summary="Confirmar que recibió el premio (C14, irreversible)"
)
def recibido(
    boleto_id: uuid.UUID,
    cuerpo: Recibido,
    premio: PremioDelCombo = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.confirmar_recibido(db, usuario, boleto_id, cuerpo.confirmo, premio)


# ---- R16, R17 · Rifador ----------------------------------------------------------------------------


@router.get("/rifador/rifas/{codigo}/entrega", tags=["Rifador"], summary="Entrega del premio (R16)")
def entrega_rifador(
    codigo: str,
    premio: PremioDelCombo = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.vista_rifador(db, rifador, codigo, premio)


@router.post(
    "/rifador/rifas/{codigo}/entrega/propuesta", tags=["Rifador"], summary="Proponer fecha, hora y lugar (R16)"
)
def proponer(
    codigo: str,
    cuerpo: Propuesta,
    premio: PremioDelCombo = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.proponer_rifador(db, rifador, codigo, cuerpo.model_dump(mode="json"), premio)


@router.post(
    "/rifador/rifas/{codigo}/entrega/aceptacion",
    tags=["Rifador"],
    summary="Aceptar la contrapropuesta del ganador (R16)",
)
def aceptar_contrapropuesta(
    codigo: str,
    cuerpo: AceptacionRifador | None = None,
    premio: PremioDelCombo = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.aceptar_rifador(db, rifador, codigo, premio, cuerpo.model_dump() if cuerpo else None)


@router.post("/rifador/rifas/{codigo}/entrega/acta", tags=["Rifador"], summary="Registrar la entrega con el acta (R16)")
def acta(
    codigo: str,
    cuerpo: ActaEntrada,
    premio: PremioDelCombo = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.registrar_acta(db, rifador, codigo, cuerpo.model_dump(), premio)


@router.put(
    "/rifador/rifas/{codigo}/entrega/declaracion-ganador",
    tags=["Rifador"],
    summary="Subir la declaración del ganador firmada en papel (R16)",
)
def declaracion_ganador(
    codigo: str,
    cuerpo: Declaracion,
    premio: PremioDelCombo = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.subir_declaracion_rifador(db, rifador, codigo, cuerpo.archivo_ref, premio)


@router.put(
    "/rifador/rifas/{codigo}/entrega/vivienda/{paso}",
    tags=["Rifador"],
    summary="Papeles de una vivienda: tradición, cita, escritura, registro y certificado nuevo (R16)",
)
def paso_vivienda(
    codigo: str,
    paso: Literal["tradicion", "cita", "escritura", "registro", "certificado"],
    cuerpo: PasoVivienda,
    premio: PremioDelCombo = None,
    rifador: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Json:
    return vivienda.guardar_paso(db, rifador, codigo, paso, cuerpo.model_dump(mode="json"), premio)


@router.get(
    "/rifador/rifas/{codigo}/desembolso", tags=["Rifador"], summary="Desembolso: línea, estado y comprobante (R17)"
)
def desembolso_rifador(
    codigo: str, rifador: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Json:
    return desembolsos.vista_rifador(db, rifador, codigo)


# ---- A8 · Entregas ---------------------------------------------------------------------------------


@router.get("/admin/entregas", tags=["Panel · Entregas"], summary="Cola de entregas (A8)")
def listar_entregas(
    pestana: Literal["pendientes", "cerradas", "todas"] = "pendientes",
    vencidas: bool = False,
    q: str | None = None,
    loteria: str | None = None,
    rifador: str | None = None,
    estado_premio: Literal["pendiente_por_reclamar", "prescrito", "entregado"] | None = None,
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = entregas.listar_panel(db, pag, pestana, vencidas, q, loteria, rifador, estado_premio)
    return {"resumen": salida["resumen"], **pag.armar(salida["filas"], salida["total"]).model_dump()}


@router.get(
    "/admin/entregas/reporte-premios",
    tags=["Panel · Entregas"],
    summary="Reporte «Premios por tiquete»: Pagado, Por pagar o Prescrito (A8, RQ-269)",
)
def reporte_premios(
    desde: date | None = None,
    hasta: date | None = None,
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    filas = entregas.reporte_premios(db, desde, hasta)
    return pag.cortar(filas).model_dump()


@router.get("/admin/entregas/{codigo}", tags=["Panel · Entregas"], summary="Detalle de la entrega de una rifa (A8)")
def detalle_entrega(
    codigo: str,
    premio: PremioDelCombo = None,
    lector: Usuario = Depends(ver_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.detalle_panel(db, codigo, lector, premio)


@router.post("/admin/entregas/{codigo}/cierre", tags=["Panel · Entregas"], summary="Cerrar la entrega (A8)")
def cerrar_entrega(
    codigo: str,
    cuerpo: Cierre,
    premio: PremioDelCombo = None,
    actor: Usuario = Depends(cerrar_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.cerrar(db, actor, codigo, cuerpo.revisado, cuerpo.revision, premio)


@router.post("/admin/entregas/{codigo}/correccion", tags=["Panel · Entregas"], summary="Pedir corrección del acta (A8)")
def corregir_entrega(
    codigo: str,
    cuerpo: Motivo,
    premio: PremioDelCombo = None,
    actor: Usuario = Depends(cerrar_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.pedir_correccion(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle, premio)


@router.post(
    "/admin/entregas/{codigo}/incumplimiento", tags=["Panel · Entregas"], summary="Abrir caso de incumplimiento (A8)"
)
def incumplimiento(
    codigo: str,
    cuerpo: Motivo,
    premio: PremioDelCombo = None,
    actor: Usuario = Depends(cerrar_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.caso_incumplimiento(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle, premio)


@router.post(
    "/admin/entregas/{codigo}/mensajes",
    status_code=201,
    tags=["Panel · Entregas"],
    summary="Escribirle a quien rifa sobre esta entrega (A8)",
)
def escribir_al_rifador(
    codigo: str,
    cuerpo: MensajeAlRifador,
    premio: PremioDelCombo = None,
    actor: Usuario = Depends(cerrar_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.escribir_al_rifador(db, actor, codigo, cuerpo.texto, premio)


@router.post(
    "/admin/entregas/{codigo}/prorroga",
    tags=["Panel · Entregas"],
    summary="Dar más plazo a una vivienda con la escritura radicada (A8)",
)
def dar_prorroga(
    codigo: str,
    cuerpo: Motivo,
    premio: PremioDelCombo = None,
    actor: Usuario = Depends(cerrar_entregas),
    db: Session = Depends(obtener_db),
) -> Json:
    return vivienda.dar_prorroga(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle, premio)


@router.post(
    "/admin/entregas/{codigo}/pausa",
    tags=["Panel · Entregas"],
    summary="Pausar la entrega por fraude o corrección (A8)",
)
def pausar(
    codigo: str, cuerpo: Pausa, actor: Usuario = Depends(cerrar_entregas), db: Session = Depends(obtener_db)
) -> Json:
    if not entregas.pausar(db, codigo, cuerpo.motivo, actor.id):
        raise ErrorClover("ENTREGA_NO_PAUSABLE", "La entrega ya está en pausa, cerrada o no existe.", 409)
    db.commit()
    return entregas.detalle_panel(db, codigo, actor)


@router.post("/admin/entregas/{codigo}/reanudacion", tags=["Panel · Entregas"], summary="Reanudar la entrega (A8)")
def reanudar(
    codigo: str, cuerpo: Pausa, actor: Usuario = Depends(cerrar_entregas), db: Session = Depends(obtener_db)
) -> Json:
    if not entregas.reanudar(db, codigo, cuerpo.motivo, actor.id):
        raise ErrorClover("ENTREGA_NO_PAUSADA", "La entrega no está en pausa.", 409)
    db.commit()
    return entregas.detalle_panel(db, codigo, actor)


@router.post(
    "/admin/entregas/{codigo}/verificacion/decision",
    tags=["Panel · Entregas"],
    summary="Decidir la revisión manual del ganador (C13)",
)
def decidir_verificacion(
    codigo: str,
    cuerpo: DecisionVerificacion,
    actor: Usuario = Depends(decidir_perfiles),
    db: Session = Depends(obtener_db),
) -> Json:
    return entregas.decidir_verificacion(db, actor, codigo, cuerpo.model_dump())


@router.get(
    "/admin/rifas/{codigo}/ganador-no-vendido",
    tags=["Panel · Sorteos"],
    summary="Estado de la regla «ganador no vendido» (A6)",
)
def ver_no_vendido(
    codigo: str, _: Usuario = Depends(requiere_permiso("sorteos.ver", lectura=True)), db: Session = Depends(obtener_db)
) -> Json:
    return no_vendido.estado(db, codigo)


@router.post(
    "/admin/rifas/{codigo}/ganador-no-vendido/resolucion",
    tags=["Panel · Sorteos"],
    summary="Decidir qué pasa si el ganador no se vendió (A6)",
)
def resolver_no_vendido(
    codigo: str,
    cuerpo: ResolucionNoVendido,
    actor: Usuario = Depends(requiere_permiso("sorteos.confirmar")),
    db: Session = Depends(obtener_db),
) -> Json:
    return no_vendido.resolver(db, actor, codigo, cuerpo.opcion, cuerpo.nota)


# ---- A7 · Finanzas ---------------------------------------------------------------------------------


@router.get(
    "/admin/finanzas/resumen",
    tags=["Panel · Finanzas"],
    summary="Encabezado de finanzas: pendientes, corte y conteos (A7)",
)
def resumen(_: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)) -> Json:
    return finanzas.resumen(db)


# Filtros comunes de las colas de finanzas.
Buscar = Annotated[str | None, Query(max_length=80, description="Código o nombre de la rifa, o nombre de quien rifa")]
DeLoteria = Annotated[str | None, Query(max_length=40, description="Código de la lotería")]
DeRifador = Annotated[str | None, Query(max_length=40, description="US-… o el identificador")]


def filtros_finanzas(
    q: Buscar = None,
    loteria: DeLoteria = None,
    rifador: DeRifador = None,
    desde: Annotated[date | None, Query(description="Fecha del sorteo")] = None,
    hasta: date | None = None,
    lector: Usuario = Depends(ver_finanzas),
) -> finanzas.Filtros:
    return finanzas.Filtros(q, loteria, rifador, desde, hasta, solo_radicadas=permisos.es_solo_lectura(lector))


@router.get(
    "/admin/finanzas/derechos",
    tags=["Panel · Finanzas"],
    summary="Derechos de explotación, rifa por rifa: pagados, causados y por girar (A7)",
)
def listar_derechos(
    segmento: Literal["todos", "por_liquidar", "por_girar", "girados", "devueltos"] = "todos",
    filtros: finanzas.Filtros = Depends(filtros_finanzas),
    pag: Paginacion = Depends(paginacion),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = finanzas.derechos(db, filtros, pag, segmento)
    return {"resumen": salida["resumen"], **pag.armar(salida["filas"], salida["total"]).model_dump()}


@router.post(
    "/admin/finanzas/derechos/{codigo}/giro",
    tags=["Panel · Finanzas"],
    status_code=201,
    response_model=AprobacionSalida,
    summary="Registrar el giro de derechos al operador: lo aprueba otra persona (A7)",
)
def registrar_giro(
    codigo: str,
    cuerpo: RegistroGiro,
    actor: Usuario = Depends(requiere_permiso("finanzas.pedir")),
    db: Session = Depends(obtener_db),
) -> Json:
    """No mueve dinero: deja el registro. Se aprueba en `/admin/aprobaciones/{id}/aprobacion`."""
    ap = giros.pedir(db, actor, codigo, cuerpo.model_dump(exclude={"nota"}, mode="json"), cuerpo.nota)
    return aprobaciones.salida(db, ap, actor)


@router.get("/admin/finanzas/comisiones", tags=["Panel · Finanzas"], summary="Comisión de Clover, rifa por rifa (A7)")
def listar_comisiones(
    segmento: Literal["todas", "por_liquidar", "liquidadas"] = "todas",
    filtros: finanzas.Filtros = Depends(filtros_finanzas),
    pag: Paginacion = Depends(paginacion),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = finanzas.comisiones(db, filtros, pag, segmento)
    return {"resumen": salida["resumen"], **pag.armar(salida["filas"], salida["total"]).model_dump()}


@router.get("/admin/finanzas/desembolsos", tags=["Panel · Finanzas"], summary="Desembolsos por segmento (A7)")
def listar_desembolsos(
    segmento: Literal["abiertos", "por_aprobar", "solos", "retenidos", "pagados"] = "abiertos",
    mas_del_umbral: bool = False,
    loteria: str | None = None,
    rifador: str | None = None,
    q: str | None = None,
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = desembolsos.listar(db, pag, segmento, mas_del_umbral, loteria, rifador, q)
    return {
        "segmento": segmento,
        "segmentos": salida["segmentos"],
        **pag.armar(salida["filas"], salida["total"]).model_dump(),
    }


@router.get(
    "/admin/finanzas/desembolsos/{codigo}", tags=["Panel · Finanzas"], summary="Detalle del desembolso de una rifa (A7)"
)
def detalle_desembolso(codigo: str, lector: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)) -> Json:
    return desembolsos.detalle(db, codigo, lector)


@router.post(
    "/admin/finanzas/desembolsos/{codigo}/freno",
    tags=["Panel · Finanzas"],
    summary="Frenar un pago que sale solo: pasa a una persona (A7)",
)
def frenar_pago_solo(
    codigo: str,
    cuerpo: MotivoLibre,
    actor: Usuario = Depends(requiere_permiso("finanzas.pedir")),
    db: Session = Depends(obtener_db),
) -> Json:
    return desembolsos_automaticos.frenar(db, actor, codigo, cuerpo.motivo)


@router.get("/admin/finanzas/pagos-solos", tags=["Panel · Finanzas"], summary="Interruptor de los pagos solos (A7)")
def ver_pagos_solos(_: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)) -> Json:
    return desembolsos_automaticos.estado(db)


@router.post(
    "/admin/finanzas/pagos-solos/apagado",
    tags=["Panel · Finanzas"],
    summary="Apagar los pagos solos: inmediato, una persona. Encender: dos, por parámetro (A7)",
)
def apagar_pagos_solos(
    cuerpo: MotivoLibre,
    actor: Usuario = Depends(requiere_permiso("finanzas.pedir", "finanzas.aprobar")),
    db: Session = Depends(obtener_db),
) -> Json:
    return desembolsos_automaticos.apagar(db, actor, cuerpo.motivo)


@router.post(
    "/admin/finanzas/desembolsos/{codigo}/solicitud", tags=["Panel · Finanzas"], summary="Pedir el desembolso (A7)"
)
def pedir_desembolso(
    codigo: str, actor: Usuario = Depends(requiere_permiso("finanzas.pedir")), db: Session = Depends(obtener_db)
) -> Json:
    return desembolsos.pedir(db, actor, codigo)


@router.post(
    "/admin/finanzas/desembolsos/{codigo}/aprobacion",
    tags=["Panel · Finanzas"],
    summary="Aprobar el desembolso: 1 de 1, 1 de 2 o 2 de 2 (A7)",
)
def aprobar_desembolso(
    codigo: str,
    cuerpo: AprobacionDinero,
    actor: Usuario = Depends(requiere_permiso("finanzas.aprobar")),
    db: Session = Depends(obtener_db),
) -> Json:
    return desembolsos.aprobar(db, actor, codigo, cuerpo.model_dump())


@router.post(
    "/admin/finanzas/desembolsos/{codigo}/retencion", tags=["Panel · Finanzas"], summary="Retener el desembolso (A7)"
)
def retener_desembolso(
    codigo: str,
    cuerpo: Motivo,
    actor: Usuario = Depends(requiere_permiso("finanzas.pedir")),
    db: Session = Depends(obtener_db),
) -> Json:
    return desembolsos.retener(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.delete(
    "/admin/finanzas/desembolsos/{codigo}/retencion",
    tags=["Panel · Finanzas"],
    summary="Liberar el desembolso (A7, «Deshacer»)",
)
def liberar_desembolso(
    codigo: str,
    motivo_codigo: str = Query(...),
    motivo_detalle: str | None = Query(default=None),
    actor: Usuario = Depends(requiere_permiso("finanzas.pedir")),
    db: Session = Depends(obtener_db),
) -> Json:
    return desembolsos.liberar(db, actor, codigo, motivo_codigo, motivo_detalle)


@router.get("/admin/finanzas/cortes", tags=["Panel · Finanzas"], summary="Cortes de la pasarela ya leídos (A7)")
def listar_cortes(
    desde: date | None = None,
    hasta: date | None = None,
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = conciliacion.cortes(db, pag, desde, hasta)
    return pag.armar(salida["filas"], salida["total"]).model_dump()


@router.post("/admin/finanzas/cortes", tags=["Panel · Finanzas"], summary="Leer el corte de la pasarela (A7)")
def leer_corte(
    cuerpo: LecturaCorte,
    actor: Usuario = Depends(requiere_permiso("finanzas.aprobar")),
    db: Session = Depends(obtener_db),
) -> Json:
    corte = conciliacion.leer_corte(db, actor, cuerpo.fecha)
    db.commit()
    return {"fecha": corte.fecha.isoformat(), "corte": corte.corte_en.isoformat(), "origen": corte.origen}


@router.get("/admin/finanzas/conciliacion", tags=["Panel · Finanzas"], summary="Conciliación por rifa (A7)")
def listar_conciliacion(
    estado: Literal["con_diferencia", "conciliado"] | None = None,
    q: Buscar = None,
    loteria: DeLoteria = None,
    rifador: DeRifador = None,
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = conciliacion.listar(db, pag, estado, q, loteria, rifador)
    return {"corte": salida["corte"], **pag.armar(salida["filas"], salida["total"]).model_dump()}


@router.get(
    "/admin/finanzas/conciliacion/{codigo}",
    tags=["Panel · Finanzas"],
    summary="Conciliación de una rifa con sus partidas (A7)",
)
def detalle_conciliacion(
    codigo: str, lector: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)
) -> Json:
    return conciliacion.detalle_conciliacion(db, codigo, lector)


_ACCIONES_PARTIDA = {
    "explicacion": conciliacion.explicar,
    "devolucion": conciliacion.pedir_devolucion,
    "anulacion": conciliacion.anular_boleto,
    "caso": conciliacion.abrir_caso,
}


@router.post(
    "/admin/finanzas/conciliacion/{codigo}/partidas/{partida}/{accion}",
    tags=["Panel · Finanzas"],
    summary="Resolver una partida: explicacion, devolucion, anulacion o caso (A7)",
)
def accion_partida(
    codigo: str,
    partida: str,
    accion: Literal["explicacion", "devolucion", "anulacion", "caso"],
    cuerpo: Motivo,
    actor: Usuario = Depends(requiere_permiso("finanzas.aprobar")),
    db: Session = Depends(obtener_db),
) -> Json:
    return _ACCIONES_PARTIDA[accion](db, actor, codigo, partida, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.post(
    "/admin/finanzas/conciliacion/{codigo}/cierre", tags=["Panel · Finanzas"], summary="Conciliar la rifa (A7)"
)
def conciliar(
    codigo: str, actor: Usuario = Depends(requiere_permiso("finanzas.aprobar")), db: Session = Depends(obtener_db)
) -> Json:
    return conciliacion.conciliar(db, actor, codigo)


@router.get("/admin/finanzas/devoluciones", tags=["Panel · Finanzas"], summary="Devoluciones (A7)")
def listar_devoluciones(
    estado: str | None = Query(
        default="abiertas",
        description="abiertas | todas | por_aprobar | aprobacion_1 | en_pago | devuelta | fallida | anulada | retenida",
    ),
    q: str | None = None,
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = devoluciones.listar(db, pag, estado, q)
    return pag.armar(salida["filas"], salida["total"]).model_dump()


@router.post(
    "/admin/finanzas/devoluciones", tags=["Panel · Finanzas"], status_code=201, summary="Pedir una devolución (A7)"
)
def pedir_devolucion(
    cuerpo: PedidoDevolucion,
    actor: Usuario = Depends(requiere_permiso("finanzas.devolver")),
    db: Session = Depends(obtener_db),
) -> Json:
    return devoluciones.pedir(db, actor, cuerpo.model_dump(mode="json"))


@router.get(
    "/admin/finanzas/devoluciones/{codigo}", tags=["Panel · Finanzas"], summary="Detalle de una devolución (A7)"
)
def detalle_devolucion(codigo: str, lector: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)) -> Json:
    return devoluciones.detalle(db, codigo, lector)


@router.post(
    "/admin/finanzas/devoluciones/{codigo}/aprobacion",
    tags=["Panel · Finanzas"],
    summary="Aprobar la devolución: 1 de 2 o 2 de 2 (A7)",
)
def aprobar_devolucion(
    codigo: str,
    cuerpo: AprobacionDinero,
    actor: Usuario = Depends(requiere_permiso("finanzas.devolver")),
    db: Session = Depends(obtener_db),
) -> Json:
    return devoluciones.aprobar(db, actor, codigo, cuerpo.nota)


@router.post(
    "/admin/finanzas/devoluciones/{codigo}/retencion", tags=["Panel · Finanzas"], summary="Retener una devolución (A7)"
)
def retener_devolucion(
    codigo: str,
    cuerpo: Motivo,
    actor: Usuario = Depends(requiere_permiso("finanzas.devolver")),
    db: Session = Depends(obtener_db),
) -> Json:
    return devoluciones.retener(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.delete(
    "/admin/finanzas/devoluciones/{codigo}/retencion", tags=["Panel · Finanzas"], summary="Liberar una devolución (A7)"
)
def liberar_devolucion(
    codigo: str, actor: Usuario = Depends(requiere_permiso("finanzas.devolver")), db: Session = Depends(obtener_db)
) -> Json:
    return devoluciones.liberar(db, actor, codigo)


@router.post(
    "/admin/finanzas/devoluciones/{codigo}/reintento",
    tags=["Panel · Finanzas"],
    summary="Reintentar una devolución que falló (A7)",
)
def reintentar_devolucion(
    codigo: str, actor: Usuario = Depends(requiere_permiso("finanzas.devolver")), db: Session = Depends(obtener_db)
) -> Json:
    return devoluciones.reintentar(db, actor, codigo)


@router.get(
    "/admin/finanzas/pagos-por-revisar",
    tags=["Panel · Finanzas"],
    summary="Pagos que la pasarela no confirmó y debe mirar una persona",
)
def pagos_por_revisar(
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = finanzas.pagos_por_revisar(db, pag)
    return pag.armar(salida["filas"], salida["total"]).model_dump()


@router.get(
    "/admin/finanzas/deudas-rifadores",
    tags=["Panel · Finanzas"],
    summary="Saldos a cargo de rifadores, que se descuentan de su próximo pago",
)
def listar_deudas(
    pendientes: bool = Query(default=False, description="Solo las que tienen saldo"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = deudas.listar(db, pag, pendientes)
    return pag.armar(salida["filas"], salida["total"]).model_dump()


@router.get("/admin/finanzas/contracargos", tags=["Panel · Finanzas"], summary="Contracargos (A7)")
def listar_contracargos(
    estado: str | None = Query(
        default="abiertos",
        description="abiertos | por_revisar | todos | por_responder | respondido | aceptado | ganado | perdido",
    ),
    q: Buscar = None,
    loteria: DeLoteria = None,
    rifador: DeRifador = None,
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(ver_finanzas),
    db: Session = Depends(obtener_db),
) -> Json:
    salida = contracargos.listar(db, pag, estado, q, loteria, rifador)
    return pag.armar(salida["filas"], salida["total"]).model_dump()


@router.get(
    "/admin/finanzas/contracargos/{codigo}", tags=["Panel · Finanzas"], summary="Detalle de un contracargo (A7)"
)
def detalle_contracargo(
    codigo: str, lector: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)
) -> Json:
    return contracargos.detalle(db, codigo, lector)


@router.post(
    "/admin/finanzas/contracargos/{codigo}/respuesta", tags=["Panel · Finanzas"], summary="Responder con evidencia (A7)"
)
def responder_contracargo(
    codigo: str,
    cuerpo: RespuestaContracargo,
    actor: Usuario = Depends(requiere_permiso("finanzas.aprobar")),
    db: Session = Depends(obtener_db),
) -> Json:
    return contracargos.responder(db, actor, codigo, cuerpo.evidencias)


@router.post(
    "/admin/finanzas/contracargos/{codigo}/aceptacion",
    tags=["Panel · Finanzas"],
    summary="Aceptar el contracargo y anular el boleto (A7)",
)
def aceptar_contracargo(
    codigo: str,
    cuerpo: Motivo,
    actor: Usuario = Depends(requiere_permiso("finanzas.aprobar")),
    db: Session = Depends(obtener_db),
) -> Json:
    return contracargos.aceptar(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


class NotaRevision(BaseModel):
    nota: str = Field(min_length=5, max_length=500)


@router.post(
    "/admin/finanzas/contracargos/{codigo}/revision",
    tags=["Panel · Finanzas"],
    summary="Dejar constancia de que una persona revisó lo marcado",
)
def revisar_contracargo(
    codigo: str,
    cuerpo: NotaRevision,
    actor: Usuario = Depends(requiere_permiso("finanzas.aprobar")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return contracargos.revisar(db, actor, codigo, cuerpo.nota)


@router.get("/admin/finanzas/libro", tags=["Panel · Finanzas"], summary="Saldos del libro y si cuadra (A7, A12)")
def ver_libro(rifa: str | None = None, _: Usuario = Depends(ver_finanzas), db: Session = Depends(obtener_db)) -> Json:
    rifa_id = ciclo.obtener(db, rifa).id if rifa else None
    return {"rifa": rifa, "saldos": libro.saldos(db, rifa_id), **libro.cuadra(db, rifa_id)}


# ---- Avisos firmados ------------------------------------------------------------------------------


@router.post(
    "/dinero/avisos/banco",
    tags=["Avisos"],
    summary="Aviso firmado del banco: resultado de una transferencia (idempotente)",
)
def aviso_banco(
    peticion: Request,
    cuerpo: bytes = Depends(cuerpo_crudo),
    x_firma: str | None = Header(default=None),
    db: Session = Depends(obtener_db),
) -> Json:
    return avisos.procesar(db, "banco", cuerpo, peticion.headers)


@router.post(
    "/dinero/avisos/pasarela",
    tags=["Avisos"],
    summary="Aviso firmado de la pasarela: devoluciones y contracargos (idempotente)",
)
def aviso_pasarela(
    peticion: Request,
    cuerpo: bytes = Depends(cuerpo_crudo),
    x_firma: str | None = Header(default=None),
    db: Session = Depends(obtener_db),
) -> Json:
    return avisos.procesar(db, "pasarela", cuerpo, peticion.headers)


# ---- Ensayo -----------------------------------------------------------------------------------------


def _solo_ensayo() -> None:
    if not obtener_settings().permite_herramientas_de_ensayo:
        raise NoEncontrado()


class ResultadoBanco(BaseModel):
    resultado: Literal["pagada", "devuelta"] = "pagada"
    motivo: str | None = None
    evento_id: str | None = None


class ResultadoDevolucion(BaseModel):
    resultado: Literal["hecha", "fallida"] = "hecha"
    motivo: str | None = None


class ContracargoSimulado(BaseModel):
    pago_referencia: str
    monto: int | None = None
    numero: int | None = None
    motivo: str = "El titular no reconoce la compra."
    referencia_contracargo: str | None = None


class ResolucionContracargo(BaseModel):
    resultado: Literal["ganado", "perdido"]


class CorteSimulado(BaseModel):
    fecha: date | None = None
    duplicados: list[str] = Field(
        default_factory=list, description="Referencias de pago que la pasarela cobró dos veces"
    )


@router.post(
    "/ensayo/banco/{codigo}/resultado",
    tags=["Ensayo"],
    summary="Banco simulado: resultado de la transferencia de un desembolso",
)
def banco_simulado(
    codigo: str, cuerpo: ResultadoBanco, _: Usuario = Depends(simular_dinero), db: Session = Depends(obtener_db)
) -> Json:
    _solo_ensayo()
    d = db.scalar(select(Desembolso).where(Desembolso.codigo == codigo.upper()))
    if d is None or d.referencia_banco is None:
        raise NoEncontrado("Ese desembolso no tiene una transferencia en curso.", "TRANSFERENCIA_NO_ENCONTRADA")
    cuerpo_b, firma = aviso_firmado(
        {
            "tipo": "transferencia",
            "referencia": d.referencia_banco,
            "resultado": cuerpo.resultado,
            "valor": d.valor,
            "motivo": cuerpo.motivo,
        },
        cuerpo.evento_id,
    )
    return avisos.procesar(db, "banco", cuerpo_b, firma)


@router.post(
    "/ensayo/pasarela/devoluciones/{codigo}/resultado",
    tags=["Ensayo"],
    summary="Pasarela simulada: resultado de cada pago de una devolución",
)
def devolucion_simulada(
    codigo: str, cuerpo: ResultadoDevolucion, _: Usuario = Depends(simular_dinero), db: Session = Depends(obtener_db)
) -> Json:
    _solo_ensayo()
    dev = db.scalar(select(Devolucion).where(Devolucion.codigo == codigo.upper()))
    if dev is None:
        raise NoEncontrado("No encontramos esa devolución.", "DEVOLUCION_NO_ENCONTRADA")
    refs = list(
        db.scalars(
            select(DestinatarioDevolucion.referencia_pasarela).where(
                DestinatarioDevolucion.devolucion_id == dev.id, DestinatarioDevolucion.estado == "en_pago"
            )
        )
    )
    resultados = []
    for ref in refs:
        c, f = aviso_firmado(
            {"tipo": "devolucion", "referencia": ref, "resultado": cuerpo.resultado, "motivo": cuerpo.motivo}
        )
        resultados.append(avisos.procesar(db, "pasarela", c, f))
    return {"devolucion": dev.codigo, "avisos": resultados}


@router.post("/ensayo/pasarela/contracargos", tags=["Ensayo"], summary="Pasarela simulada: llega un contracargo")
def contracargo_simulado(
    cuerpo: ContracargoSimulado, _: Usuario = Depends(simular_dinero), db: Session = Depends(obtener_db)
) -> Json:
    _solo_ensayo()
    datos = {"tipo": "contracargo", **cuerpo.model_dump()}
    datos["referencia_contracargo"] = cuerpo.referencia_contracargo or f"CB-SIM-{uuid.uuid4().hex[:10].upper()}"
    c, f = aviso_firmado(datos)
    return avisos.procesar(db, "pasarela", c, f)


@router.post(
    "/ensayo/pasarela/contracargos/{codigo}/resultado",
    tags=["Ensayo"],
    summary="Pasarela simulada: el banco decide el contracargo",
)
def contracargo_resuelto(
    codigo: str, cuerpo: ResolucionContracargo, _: Usuario = Depends(simular_dinero), db: Session = Depends(obtener_db)
) -> Json:
    _solo_ensayo()
    from app.modulos.dinero_entrega.modelos import Contracargo

    cc = db.scalar(select(Contracargo).where(Contracargo.codigo == codigo.upper()))
    if cc is None:
        raise NoEncontrado("No encontramos ese contracargo.", "CONTRACARGO_NO_ENCONTRADO")
    c, f = aviso_firmado(
        {
            "tipo": "contracargo_resuelto",
            "referencia_contracargo": cc.referencia_contracargo,
            "resultado": cuerpo.resultado,
        }
    )
    return avisos.procesar(db, "pasarela", c, f)


@router.post(
    "/ensayo/pasarela/corte",
    tags=["Ensayo"],
    summary="Pasarela simulada: arma el corte del día (con cobros duplicados si se piden)",
)
def corte_simulado(
    cuerpo: CorteSimulado, actor: Usuario = Depends(simular_dinero), db: Session = Depends(obtener_db)
) -> Json:
    _solo_ensayo()
    corte = conciliacion.leer_corte(db, actor, cuerpo.fecha, cuerpo.duplicados)
    db.commit()
    return {"fecha": corte.fecha.isoformat(), "corte": corte.corte_en.isoformat(), "duplicados": cuerpo.duplicados}
