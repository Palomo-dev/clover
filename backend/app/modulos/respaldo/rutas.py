"""Rutas del respaldo de entrega. Delgadas: validan la entrada y llaman al servicio."""

import uuid
from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.respaldo import casos, comun, fondo, servicio

publicas = APIRouter(tags=["Respaldo de entrega"])
comprador = APIRouter(tags=["Premios"])
rifador = APIRouter(prefix="/rifador/rifas/{codigo}/respaldo", tags=["Rifador"])
panel = APIRouter(prefix="/admin/respaldos", tags=["Panel · Respaldos"])
Json = dict[str, Any]
Db = Annotated[Session, Depends(obtener_db)]
Rifador = Annotated[Usuario, Depends(solo_rifador)]
Ver = Annotated[Usuario, Depends(requiere_permiso(comun.VER, lectura=True))]
Gestionar = Annotated[Usuario, Depends(requiere_permiso(comun.GESTIONAR))]
Aprobar = Annotated[Usuario, Depends(requiere_permiso(comun.APROBAR))]
Pagar = Annotated[Usuario, Depends(requiere_permiso(comun.PAGAR))]


def _premio(
    premio: Annotated[uuid.UUID | None, Query(description="En un combo, el premio (obligatorio al escribir)")] = None,
    premio_id: Annotated[uuid.UUID | None, Query(description="Nombre anterior de `premio`", deprecated=True)] = None,
) -> uuid.UUID | None:
    return premio or premio_id


Premio = Annotated[uuid.UUID | None, Depends(_premio)]


class Firma(BaseModel):
    codigo: str = Field(min_length=4, max_length=4, examples=["4821"], description="El código de 4 dígitos")
    acepta: bool = Field(description="«Leí el compromiso y lo acepto»")


class PolizaDeAseguradora(BaseModel):
    aseguradora: str = Field(min_length=3, max_length=120)
    numero: str = Field(min_length=3, max_length=40)
    valor_asegurado: int = Field(gt=0)
    vigente_hasta: date
    documento_ref: str = Field(max_length=120, description="Referencia ARC-… (propósito «poliza»)")


class Pedido(BaseModel):
    motivo: Literal["no_entregado", "otra_cosa", "danado"]
    detalle: str | None = Field(default=None, max_length=500)
    direccion: str = Field(min_length=8, max_length=200, description="Solo la ve el equipo que entrega")


class Respuesta(BaseModel):
    acepta: bool = Field(description="true: acepto el equivalente · false: prefiero esperar el original")


class Llamada(BaseModel):
    resultado: Literal["va_a_entregar", "no_va_a_entregar", "no_contesto"]
    nota: str | None = Field(default=None, max_length=500, description="Qué dijo. Obligatoria si contestó")


class Cotizacion(BaseModel):
    proveedor: str = Field(min_length=3, max_length=120)
    descripcion: str = Field(min_length=3, max_length=200)
    valor: int = Field(gt=0, description="Pesos enteros, hasta el valor declarado del premio")
    mismo_premio: bool = Field(description="false: es un equivalente y quien ganó debe aceptarlo")
    por_que: str | None = Field(default=None, max_length=300)
    valor_comercial: int | None = Field(
        default=None,
        gt=0,
        description="Lo que vale el equivalente en el mercado. Obligatorio si no es el mismo: nunca menos que el "
        "valor declarado, aunque Clover lo consiga más barato",
    )
    archivo_ref: str = Field(max_length=40, description="Cotización (propósito «cotizacion_respaldo»)")


class Compra(BaseModel):
    mismo_o_equivalente: bool = Field(description="«Es el mismo premio o uno equivalente»")
    rifador_no_entrego: bool = Field(description="«Llamamos al rifador y no entregó»")
    motivo_codigo: str | None = None
    motivo_detalle: str | None = Field(default=None, max_length=1000)
    nota: str | None = Field(default=None, max_length=500)


class Motivo(BaseModel):
    motivo: str = Field(max_length=1000)


class Cita(BaseModel):
    fecha: date
    franja: str = Field(examples=["08:00-12:00"])


class ActaDeClover(BaseModel):
    acta_ref: str = Field(max_length=40, description="Acta firmada por los dos (PDF, propósito «acta_entrega»)")
    foto_ref: str = Field(max_length=40, description="Foto del premio entregado (propósito «foto_entrega»)")
    serial: str | None = Field(default=None, max_length=80)
    lugar: str | None = Field(default=None, max_length=200)
    declaracion_ref: str | None = Field(default=None, max_length=40, description="Si quien ganó la firmó en papel")
    factura_ref: str | None = Field(
        default=None, max_length=40, description="Factura (propósito «cotizacion_respaldo»)"
    )


class Cobro(BaseModel):
    valor: int = Field(gt=0)
    referencia: str = Field(
        min_length=4, max_length=40, description="La de la transferencia: repetirla no cobra dos veces"
    )


class Tope(BaseModel):
    tope: int = Field(gt=0)
    motivo_codigo: str
    motivo_detalle: str = Field(max_length=1000)


class PedidoConMotivo(BaseModel):
    motivo_codigo: str
    motivo_detalle: str = Field(max_length=1000)


class RevisionPoliza(BaseModel):
    acepta: bool
    motivo: str | None = Field(default=None, max_length=1000)


class Aporte(BaseModel):
    valor: int = Field(gt=0)
    referencia: str = Field(min_length=4, max_length=40)
    motivo_codigo: str
    motivo_detalle: str = Field(max_length=1000)


# ---- Público ---------------------------------------------------------------------------------------------------


@publicas.get("/respaldos/{codigo}", summary="Verificar un respaldo por su código (goclover.app/rc/00142)")
def verificar(codigo: str, db: Db) -> Json:
    """Acepta `RC-00142` o `00142`. Un código que Clover no emitió responde 404 `RESPALDO_NO_EXISTE`."""
    return servicio.publico(db, codigo)


# ---- Quien ganó ------------------------------------------------------------------------------------------------


@comprador.get("/premios/{boleto_id}/respaldo", summary="¿Puedo pedir que Clover responda? Curso del caso")
def ver_mi_caso(boleto_id: uuid.UUID, db: Db, u: Usuario = Depends(usuario_actual), premio_id: Premio = None) -> Json:
    return casos.vista_ganador(db, u, boleto_id, premio_id)


@comprador.post("/premios/{boleto_id}/respaldo", status_code=201, summary="Pedir que Clover responda")
def pedir_respaldo(
    boleto_id: uuid.UUID, datos: Pedido, db: Db, u: Usuario = Depends(usuario_actual), premio_id: Premio = None
) -> Json:
    return casos.pedir(db, u, boleto_id, premio_id, datos.model_dump())


@comprador.post("/premios/{boleto_id}/respaldo/respuesta", summary="Aceptar el premio equivalente o esperar")
def responder(
    boleto_id: uuid.UUID, datos: Respuesta, db: Db, u: Usuario = Depends(usuario_actual), premio_id: Premio = None
) -> Json:
    return casos.responder_propuesta(db, u, boleto_id, premio_id, datos.acepta)


@comprador.post("/premios/{boleto_id}/respaldo/recibido", summary="«Ya lo recibí»")
def recibido(boleto_id: uuid.UUID, db: Db, u: Usuario = Depends(usuario_actual), premio_id: Premio = None) -> Json:
    return casos.confirmar_recibido(db, u, boleto_id, premio_id)


# ---- Rifador ---------------------------------------------------------------------------------------------------


@rifador.get("", summary="Respaldo de mi rifa: compromiso, tope, estado y casos")
def ver_mi_respaldo(codigo: str, db: Db, u: Rifador) -> Json:
    return servicio.vista_rifador(db, u, codigo)


@rifador.post("/codigo", summary="Recibir el código de 4 dígitos para firmar")
def codigo_de_firma(codigo: str, db: Db, u: Rifador) -> Json:
    return servicio.enviar_codigo(db, u, codigo)


@rifador.post("/firma", summary="Firmar el compromiso de entrega")
def firmar(codigo: str, datos: Firma, db: Db, u: Rifador) -> Json:
    return servicio.firmar(db, u, codigo, datos.codigo, datos.acepta)


@rifador.put("/poliza", summary="Subir la póliza de una aseguradora en vez del respaldo")
def poliza(codigo: str, datos: PolizaDeAseguradora, db: Db, u: Rifador) -> Json:
    return servicio.subir_poliza(db, u, codigo, datos.model_dump())


@rifador.post("/tope", summary="Hablar con Clover: los premios pasan del tope")
def hablar(codigo: str, db: Db, u: Rifador) -> Json:
    return servicio.pedir_tope(db, u, codigo)


# ---- Panel ------------------------------------------------------------------------------------------------------


@panel.get("", summary="Respaldos: por atender, activos y cerrados")
def listar(
    db: Db,
    _: Ver,
    pag: Paginacion = Depends(paginacion),
    segmento: Literal["por_atender", "activos", "cerrados"] = "por_atender",
    q: str | None = Query(default=None, max_length=60),
) -> Json:
    return casos.listar(db, pag, segmento, q)


@panel.get("/fondo", summary="El fondo de respaldo")
def ver_fondo(db: Db, _: Ver) -> Json:
    return fondo.resumen(db)


@panel.post("/fondo/aportes", status_code=201, summary="Pedir un aporte de Clover al fondo (lo aprueba otra persona)")
def aportar(datos: Aporte, db: Db, u: Pagar) -> Json:
    ap = aprobaciones.pedir(
        db,
        u,
        fondo.ACCION_APORTE,
        "fondo",
        datos.motivo_codigo,
        datos.motivo_detalle,
        {"valor": datos.valor, "referencia": datos.referencia},
    )
    return aprobaciones.salida(db, ap, u)


@panel.get("/casos/{caso}", summary="Un caso, con su compra y de dónde sale la plata")
def ver_caso(caso: str, db: Db, u: Ver) -> Json:
    return casos.detalle_caso(db, caso, u)


@panel.post("/casos/{caso}/llamadas", status_code=201, summary="Registrar una llamada al rifador")
def llamar(caso: str, datos: Llamada, db: Db, u: Gestionar) -> Json:
    return casos.llamar(db, u, caso, datos.resultado, datos.nota)


@panel.post("/casos/{caso}/rifador-entrego", summary="El rifador ya entregó: el caso se cancela")
def ya_entrego(caso: str, db: Db, u: Gestionar) -> Json:
    return casos.rifador_entrego(db, u, caso)


@panel.put("/casos/{caso}/cotizacion", summary="Cotizar el premio, el mismo o uno equivalente")
def cotizar(caso: str, datos: Cotizacion, db: Db, u: Gestionar) -> Json:
    return casos.cotizar(db, u, caso, datos.model_dump())


@panel.post("/casos/{caso}/compra", summary="Aprobar la compra (1 de 2 y 2 de 2, personas distintas)")
def comprar(caso: str, datos: Compra, db: Db, u: Aprobar) -> Json:
    return casos.aprobar_compra(db, u, caso, datos.model_dump())


@panel.post("/casos/{caso}/compra/rechazo", summary="Devolver la compra a cotización")
def rechazar(caso: str, datos: Motivo, db: Db, u: Aprobar) -> Json:
    return casos.rechazar_compra(db, u, caso, datos.motivo)


@panel.put("/casos/{caso}/cita", summary="Agendar la entrega con quien ganó")
def agendar(caso: str, datos: Cita, db: Db, u: Gestionar) -> Json:
    return casos.agendar(db, u, caso, datos.fecha, datos.franja)


@panel.post("/casos/{caso}/entrega", summary="Subir el acta y cerrar el caso")
def entregar(caso: str, datos: ActaDeClover, db: Db, u: Gestionar) -> Json:
    return casos.entregar(db, u, caso, datos.model_dump())


@panel.post("/casos/{caso}/cobros", status_code=201, summary="Registrar lo que el rifador devolvió al fondo")
def cobrar(caso: str, datos: Cobro, db: Db, u: Pagar) -> Json:
    return casos.cobrar(db, u, caso, datos.valor, datos.referencia)


@panel.get("/{codigo}", summary="Un respaldo: compromiso, cuentas y casos")
def ver(codigo: str, db: Db, u: Ver) -> Json:
    return casos.detalle(db, codigo, u)


@panel.post("/{codigo}/tope", status_code=201, summary="Pedir un tope mayor para una rifa (lo aprueba otra persona)")
def tope(codigo: str, datos: Tope, db: Db, u: Gestionar) -> Json:
    ident = fondo.exigir_respaldo(db, servicio.normalizar_codigo(codigo) or codigo).codigo
    ap = aprobaciones.pedir(
        db, u, casos.ACCION_TOPE, ident, datos.motivo_codigo, datos.motivo_detalle, {"tope": datos.tope}
    )
    return aprobaciones.salida(db, ap, u)


@panel.post("/{codigo}/tope/rechazo", summary="No publicar por encima del tope")
def sin_tope(codigo: str, datos: Motivo, db: Db, u: Gestionar) -> Json:
    return casos.negar_tope(db, u, codigo, datos.motivo)


@panel.post("/{codigo}/poliza", summary="Aceptar o rechazar la póliza de una aseguradora")
def revisar(codigo: str, datos: RevisionPoliza, db: Db, u: Aprobar) -> Json:
    return casos.revisar_poliza(db, u, codigo, datos.acepta, datos.motivo)


@panel.post(
    "/{codigo}/anulacion", status_code=201, summary="Pedir anular el respaldo: la rifa se cancela y se devuelve"
)
def anular(codigo: str, datos: PedidoConMotivo, db: Db, u: Aprobar) -> Json:
    ident = fondo.exigir_respaldo(db, servicio.normalizar_codigo(codigo) or codigo).codigo
    ap = aprobaciones.pedir(db, u, casos.ACCION_ANULAR, ident, datos.motivo_codigo, datos.motivo_detalle)
    return aprobaciones.salida(db, ap, u)
