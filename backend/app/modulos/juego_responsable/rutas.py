"""Rutas de «Tu control» y del panel de juego responsable. Delgadas: validan la entrada y llaman al servicio."""

import uuid
from datetime import timedelta
from typing import Annotated, Any, Literal

import structlog
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import ErrorClover
from app.core.limites import limitar
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.juego_responsable import comun, panel, servicio, vistas

log = structlog.get_logger("clover.juego_responsable")
comprador = APIRouter(prefix="/cuenta/control", tags=["Tu control"])
administracion = APIRouter(prefix="/admin/juego", tags=["Panel · Juego responsable"])

Json = dict[str, Any]
Db = Annotated[Session, Depends(obtener_db)]
Persona = Annotated[Usuario, Depends(usuario_actual)]
Ver = Annotated[Usuario, Depends(requiere_permiso(comun.VER, lectura=True))]
Gestionar = Annotated[Usuario, Depends(requiere_permiso(comun.GESTIONAR))]
PeriodoRuta = Literal["dia", "semana", "mes"]
PlazoCuerpo = Literal["6_meses", "1_ano", "sin_fecha"]
Desde = Literal["app", "web", "asistente"]


# ---- lo que manda la app -----------------------------------------------------------------------------------------


class ValorLimite(BaseModel):
    valor: int = Field(gt=0, description="Pesos enteros", examples=[500_000])


class PausaNueva(BaseModel):
    horas: int = Field(gt=0, description="Una de `opciones.pausas`. Si ya está en pausa, se suman", examples=[168])
    origen: Desde = "app"


class PlazoElegido(BaseModel):
    plazo: PlazoCuerpo


class AutoexclusionNueva(PlazoElegido):
    codigo: str = Field(min_length=4, max_length=8, description="El que llegó al correo")
    origen: Desde = "app"


class Regreso(BaseModel):
    periodo: PeriodoRuta = "mes"
    limite: int = Field(gt=0, description="Con qué límite vuelve: es obligatorio los primeros meses")
    codigo: str = Field(min_length=4, max_length=8)


# ---- lo que ve la persona ----------------------------------------------------------------------------------------


class CambioSalida(BaseModel):
    quitar: bool
    valor: int | None
    pedido_en: str
    confirmar_desde: str
    confirmar_hasta: str
    se_puede_confirmar: bool


class LimiteSalida(BaseModel):
    periodo: PeriodoRuta
    moneda: str
    valor: int
    lleva: int = Field(description="Pagado más lo que está en reserva")
    en_reserva: int
    queda: int
    porcentaje: int
    renueva_en: str
    renueva_texto: str = Field(examples=["Se renueva el lunes 28 de diciembre"])
    desde: str
    obligatorio_hasta: str | None = Field(description="Hasta entonces se puede bajar, pero no subir ni quitar")
    cambio: CambioSalida | None = Field(description="Subirlo o quitarlo, en espera")


class PausaSalida(BaseModel):
    desde: str
    hasta: str
    texto: str = Field(examples=["miércoles 30 de diciembre a las 18:20"])


class RegresoSalida(BaseModel):
    pedido_en: str
    confirmar_desde: str
    confirmar_hasta: str
    se_puede_confirmar: bool
    periodo: PeriodoRuta
    limite: int
    moneda: str


class AutoexclusionSalida(BaseModel):
    codigo: str = Field(examples=["CLV-AE-00031"])
    plazo: PlazoCuerpo
    plazo_texto: str
    desde: str
    hasta: str | None = Field(description="Vacío: sin fecha")
    hasta_texto: str | None
    dias_restantes: int | None
    cumplida: bool = Field(description="Se cumplió el plazo. Sigue activa hasta que la persona pida volver")
    puede_pedir_volver: bool
    volver_desde: str
    regreso: RegresoSalida | None
    constancia: str


class OpcionPausa(BaseModel):
    horas: int
    nombre: str
    hasta: str
    texto: str


class OpcionPlazo(BaseModel):
    plazo: PlazoCuerpo
    nombre: str
    hasta: str | None
    minimo_hasta: str
    texto: str


class BotonesSalida(BaseModel):
    dia: list[int]
    semana: list[int]
    mes: list[int]


class OpcionesSalida(BaseModel):
    botones: BotonesSalida
    botones_volver: list[int]
    pausas: list[OpcionPausa]
    autoexclusion: list[OpcionPlazo]
    espera_subir_dias: int
    confirmar_dias: int
    espera_volver_dias: int
    limite_volver_meses: int


class GastadoSalida(BaseModel):
    dia: int
    semana: int
    mes: int


class MesSalida(BaseModel):
    boletos: int
    rifas: int


class PreguntaSalida(BaseModel):
    gastado: int


class ControlSalida(BaseModel):
    estado: Literal["libre", "pausa", "autoexclusion"]
    moneda: str = Field(description="La del país de la cuenta. Los límites, el gasto y los valores rápidos van en ella")
    gastado: GastadoSalida
    ultimo_mes: int = Field(description="Lo de los últimos 30 días, para elegir un límite sabiendo cuánto gasta")
    en_reserva: int
    mes: MesSalida
    limites: list[LimiteSalida] = Field(description="Vacío: no tiene. Toda cuenta empieza sin límites")
    falta_en_esta_moneda: bool = Field(
        description="Cambió de país y su límite está en otra moneda: para comprar debe poner uno en esta"
    )
    pausa: PausaSalida | None
    autoexclusion: AutoexclusionSalida | None
    opciones: OpcionesSalida
    preguntar_limite: PreguntaSalida | None = Field(description="Gasta más de cierta cifra y no tiene límite")
    linea_ayuda: str = Field(examples=["106"])
    por_sortear: int = Field(description="Boletos que siguen en juego")


class LimitePuesto(ControlSalida):
    resultado: Literal["puesto", "bajado", "en_espera"]
    tambien_bajaron: list[PeriodoRuta] = Field(description="Los más cortos que quedaban por encima y bajaron con él")


class MesGastado(BaseModel):
    mes: str = Field(examples=["2026-12"])
    gastado: int


class CompraSalida(BaseModel):
    rifa_codigo: str
    rifa: str
    comprada_en: str
    numeros: list[str]
    boleto_id: str
    valor: int
    devuelto: int


class SiempreSalida(BaseModel):
    gastado: int
    devuelto: int
    premios: int
    boletos: int


class ActividadSalida(BaseModel):
    mes: str
    moneda: str
    gastado: int
    meses: list[MesGastado]
    compras: list[CompraSalida]
    siempre: SiempreSalida


class CodigoDeControl(BaseModel):
    canal: str
    destino: str = Field(description="Tapado: la***@ejemplo.com")
    otros_canales: list[str]
    cifras: int
    vence_en: Any
    reenviar_en_segundos: int


@comprador.get("", response_model=ControlSalida, summary="Tu control: gasto, límites, pausa y autoexclusión")
def ver_control(persona: Persona, db: Db) -> Json:
    return vistas.control(db, persona)


@comprador.get("/actividad", response_model=ActividadSalida, summary="En qué has gastado, mes por mes")
def actividad(persona: Persona, db: Db, mes: str | None = Query(None, pattern=r"^20\d\d-(0[1-9]|1[0-2])$")) -> Json:
    ano, numero = (int(x) for x in mes.split("-")) if mes else (None, None)
    return vistas.actividad(db, persona, ano, numero)


@comprador.put(
    "/limites/{periodo}",
    response_model=LimitePuesto,
    summary="Poner o cambiar un límite: bajar rige ya, subir espera",
)
def poner_limite(periodo: PeriodoRuta, cuerpo: ValorLimite, persona: Persona, db: Db) -> Json:
    hecho = servicio.poner_limite(db, persona, periodo, cuerpo.valor)
    return {**vistas.control(db, persona), **hecho}


@comprador.delete("/limites/{periodo}", response_model=ControlSalida, summary="Pedir quitar un límite: espera")
def quitar_limite(periodo: PeriodoRuta, persona: Persona, db: Db) -> Json:
    servicio.pedir_quitar(db, persona, periodo)
    return vistas.control(db, persona)


@comprador.post(
    "/limites/{periodo}/cambio/confirmacion", response_model=ControlSalida, summary="Sí, todavía quiero ese cambio"
)
def confirmar_cambio(periodo: PeriodoRuta, persona: Persona, db: Db) -> Json:
    servicio.confirmar_cambio(db, persona, periodo)
    return vistas.control(db, persona)


@comprador.delete("/limites/{periodo}/cambio", response_model=ControlSalida, summary="Dejar el límite como está")
def cancelar_cambio(periodo: PeriodoRuta, persona: Persona, db: Db) -> Json:
    servicio.cancelar_cambio(db, persona, periodo)
    return vistas.control(db, persona)


@comprador.post("/pregunta/vista", response_model=ControlSalida, summary="«Ahora no»: no preguntar más este mes")
def pregunta_vista(persona: Persona, db: Db) -> Json:
    servicio.pregunta_vista(db, persona)
    return vistas.control(db, persona)


@comprador.post("/pausa", response_model=ControlSalida, summary="Tomar o alargar una pausa. No se acorta")
def pausar(cuerpo: PausaNueva, persona: Persona, db: Db) -> Json:
    servicio.tomar_pausa(db, persona, cuerpo.horas, cuerpo.origen)
    return vistas.control(db, persona)


@comprador.post(
    "/autoexclusion/codigo",
    response_model=CodigoDeControl,
    summary="Mandar el código para activar la autoexclusión",
    dependencies=[Depends(limitar("verificador"))],
)
def codigo_autoexclusion(cuerpo: PlazoElegido, persona: Persona, db: Db) -> Json:
    return servicio.enviar_codigo(db, persona, cuerpo.plazo)


@comprador.post("/autoexclusion", response_model=ControlSalida, summary="Activar o alargar la autoexclusión")
def autoexcluirse(cuerpo: AutoexclusionNueva, persona: Persona, db: Db) -> Json:
    """Si algo nuestro falla (503 AUTOEXCLUSION_FALLO), la cuenta queda al menos en pausa por 24 horas."""
    try:
        servicio.activar(db, persona, cuerpo.plazo, cuerpo.codigo, cuerpo.origen)
    except SQLAlchemyError as e:
        log.exception("autoexclusion_fallo")
        db.rollback()
        servicio.pausa_mientras_se_comprueba(db, persona, "sistema", timedelta(hours=24))
        db.commit()
        raise ErrorClover(
            "AUTOEXCLUSION_FALLO",
            "No pudimos activarla. Mientras lo arreglamos, tu cuenta queda en pausa por 24 horas. Intenta otra vez.",
            503,
        ) from e
    return vistas.control(db, persona)


@comprador.post(
    "/regreso/codigo",
    response_model=CodigoDeControl,
    summary="Mandar el código para pedir volver",
    dependencies=[Depends(limitar("verificador"))],
)
def codigo_regreso(persona: Persona, db: Db) -> Json:
    return servicio.codigo_para_volver(db, persona)


@comprador.post("/regreso", response_model=ControlSalida, summary="Pedir volver: empieza la espera")
def pedir_regreso(cuerpo: Regreso, persona: Persona, db: Db) -> Json:
    servicio.pedir_volver(db, persona, cuerpo.periodo, cuerpo.limite, cuerpo.codigo)
    return vistas.control(db, persona)


@comprador.delete("/regreso", response_model=ControlSalida, summary="Seguir sin comprar")
def seguir_sin_comprar(persona: Persona, db: Db) -> Json:
    servicio.seguir_sin_comprar(db, persona)
    return vistas.control(db, persona)


@comprador.post("/regreso/confirmacion", response_model=ControlSalida, summary="Sí, quiero volver, con límite")
def confirmar_regreso(persona: Persona, db: Db) -> Json:
    servicio.confirmar_regreso(db, persona)
    return vistas.control(db, persona)


# ---- panel -------------------------------------------------------------------------------------------------------


class MotivoParaVer(BaseModel):
    motivo_codigo: str = Field(max_length=48)
    motivo_detalle: str = Field(max_length=500, description="Qué va a hacer con los datos: mínimo 20 caracteres")


class PedidoNuevo(BaseModel):
    usuario: str = Field(max_length=40, description="Código del usuario (US-100214), correo, celular o cédula")
    canal: Literal["correo", "telefono", "chat", "otro"]
    mensaje: str = Field(min_length=5, max_length=1000, description="Lo que dijo la persona, con sus palabras")
    desde_la_cuenta: bool = Field(description="Escribió o llamó desde el correo o el celular de la cuenta")


class PedidoAplicar(PlazoElegido):
    codigo: str = Field(min_length=4, max_length=8, description="El que la persona le dicta a quien la atiende")
    explicacion: str = Field(min_length=20, max_length=500)
    es_la_persona: bool = Field(description="«Comprobé que lo pidió la propia persona»")


class NotaDeControl(BaseModel):
    nota: str = Field(min_length=20, max_length=500)


class DecisionIntento(NotaDeControl):
    decision: Literal["otra_persona", "misma_persona"]


@administracion.get("/resumen", summary="Totales del mes y lo que espera a una persona")
def resumen(_: Ver, db: Db) -> Json:
    return panel.resumen(db)


@administracion.get("/autoexclusiones", summary="Autoexclusiones activas, sin nombres ni cédulas")
def autoexclusiones(
    _: Ver,
    db: Db,
    q: str | None = Query(None, max_length=40, description="Código de usuario o de constancia, o cédula completa"),
    segmento: Literal["activas", "regresos", "terminadas"] = "activas",
    pag: Paginacion = Depends(paginacion),
) -> Json:
    return panel.lista(db, pag, segmento, q)


@administracion.get("/autoexclusiones/{codigo}", summary="Una autoexclusión: qué hizo el sistema y su historia")
def autoexclusion(codigo: str, _: Ver, db: Db) -> Json:
    return panel.detalle(db, codigo)


@administracion.post("/autoexclusiones/{codigo}/datos", summary="Ver los datos de la persona, con motivo")
def ver_datos(codigo: str, cuerpo: MotivoParaVer, actor: Gestionar, db: Db) -> Json:
    return panel.ver_datos(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@administracion.get("/pedidos", summary="Pedidos de autoexclusión por correo o teléfono")
def pedidos(_: Ver, db: Db, abiertos: bool = True, pag: Paginacion = Depends(paginacion)) -> Json:
    return panel.pedidos(db, pag, abiertos)


@administracion.post("/pedidos", status_code=201, summary="Anotar un pedido: la cuenta queda en pausa mientras tanto")
def anotar_pedido(cuerpo: PedidoNuevo, actor: Gestionar, db: Db) -> Json:
    return panel.anotar_pedido(db, actor, cuerpo.usuario, cuerpo.canal, cuerpo.mensaje, cuerpo.desde_la_cuenta)


@administracion.post(
    "/pedidos/{pedido_id}/codigo", summary="Mandarle el código a la persona para comprobar que es ella"
)
def codigo_pedido(pedido_id: uuid.UUID, cuerpo: PlazoElegido, actor: Gestionar, db: Db) -> Json:
    return panel.codigo_pedido(db, actor, pedido_id, cuerpo.plazo)


@administracion.post("/pedidos/{pedido_id}/aplicacion", summary="Aplicar la autoexclusión que pidió la persona")
def aplicar_pedido(pedido_id: uuid.UUID, cuerpo: PedidoAplicar, actor: Gestionar, db: Db) -> Json:
    if not cuerpo.es_la_persona:
        raise ErrorClover(
            "FALTA_COMPROBAR", "Confirma que lo pidió la propia persona.", 422, {"campo": "es_la_persona"}
        )
    return panel.aplicar_pedido(db, actor, pedido_id, cuerpo.plazo, cuerpo.codigo, cuerpo.explicacion)


@administracion.post("/pedidos/{pedido_id}/descarte", summary="Cerrar un pedido que no era de la persona")
def descartar_pedido(pedido_id: uuid.UUID, cuerpo: NotaDeControl, actor: Gestionar, db: Db) -> Json:
    return panel.descartar_pedido(db, actor, pedido_id, cuerpo.nota)


@administracion.get("/devoluciones", summary="Cobros que llegaron después de una autoexclusión")
def devoluciones(_: Ver, db: Db, pag: Paginacion = Depends(paginacion)) -> Json:
    return panel.devoluciones(db, pag)


@administracion.get("/intentos", summary="Otras cuentas que coinciden con una autoexclusión")
def intentos(_: Ver, db: Db, pag: Paginacion = Depends(paginacion)) -> Json:
    return panel.intentos(db, pag)


@administracion.get("/intentos/{intento_id}", summary="Las dos cuentas, una al lado de la otra")
def intento(intento_id: uuid.UUID, _: Ver, db: Db) -> Json:
    return panel.intento(db, intento_id)


@administracion.post("/intentos/{intento_id}/verificacion", summary="Pedirle a la cuenta nueva que confirme quién es")
def pedir_verificacion(intento_id: uuid.UUID, actor: Gestionar, db: Db) -> Json:
    return panel.pedir_verificacion(db, actor, intento_id)


@administracion.post("/intentos/{intento_id}/decision", summary="Decidir si es otra persona o la misma")
def decidir_intento(intento_id: uuid.UUID, cuerpo: DecisionIntento, actor: Gestionar, db: Db) -> Json:
    return panel.decidir_intento(db, actor, intento_id, cuerpo.decision, cuerpo.nota)
