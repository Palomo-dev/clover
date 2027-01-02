"""Rutas de la llave Bre-B. Delgadas: validan la entrada y llaman al servicio.

Lo que se aprueba o se niega (unir, devolver, un correo, la llave) va por `/admin/aprobaciones`, como todo lo demás."""

from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import ErrorClover, NoEncontrado
from app.core.limites import limitar
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.boletos.esquemas import Transferencia
from app.modulos.breb import ajustes, cobros, comun, correos, extracto, transferencias, vistas
from app.modulos.pagos.modelos import Pago

comprador = APIRouter(prefix="/pagos/{referencia}/transferencia", tags=["Pagos"])
panel = APIRouter(prefix="/admin/finanzas/breb", tags=["Panel · Llave Bre-B"])
Json = dict[str, Any]
Db = Annotated[Session, Depends(obtener_db)]
Persona = Annotated[Usuario, Depends(usuario_actual)]
Ver = Annotated[Usuario, Depends(requiere_permiso(comun.VER, lectura=True))]
Pedir = Annotated[Usuario, Depends(requiere_permiso(comun.PEDIR))]
Aprobar = Annotated[Usuario, Depends(requiere_permiso(comun.APROBAR))]
Pag = Annotated[Paginacion, Depends(paginacion)]


# ---- quien paga --------------------------------------------------------------------------------------------------


class LlaveDeLaPersona(BaseModel):
    llave: str | None = Field(
        None,
        max_length=100,
        description="A qué llave suya se le devuelve: celular, correo, documento o la que empieza por @",
        examples=["3001234567"],
    )


def _suya(db: Session, usuario: Usuario, referencia: str) -> Any:
    from sqlalchemy import select

    pago = db.scalar(select(Pago).where(Pago.referencia == referencia.upper(), Pago.pagador_id == usuario.id))
    bloque = cobros.bloque(db, pago) if pago is not None else None
    if bloque is None:
        raise NoEncontrado("No encontramos ese pago.", "PAGO_NO_ENCONTRADO")
    return bloque


@comprador.get("", response_model=Transferencia, summary="Cómo va la transferencia a la llave de Clover")
def ver_transferencia(referencia: str, usuario: Persona, db: Db) -> Any:
    return _suya(db, usuario, referencia)


@comprador.post(
    "/aviso",
    response_model=Transferencia,
    summary="«Ya transferí»: se guardan los números un rato más",
    dependencies=[Depends(limitar("transferencia", 30))],
)
def ya_transferi(referencia: str, usuario: Persona, db: Db) -> Any:
    cobros.ya_transferi(db, usuario, referencia.upper())
    return _suya(db, usuario, referencia)


@comprador.post(
    "/devolucion",
    response_model=Transferencia,
    summary="Pedir la devolución, o decir a qué llave se hace",
    dependencies=[Depends(limitar("transferencia", 30))],
)
def pedir_devolucion(referencia: str, datos: LlaveDeLaPersona, usuario: Persona, db: Db) -> Any:
    cobros.pedir_devolucion(db, usuario, referencia.upper(), datos.llave)
    return _suya(db, usuario, referencia)


# ---- Finanzas: lo que llegó --------------------------------------------------------------------------------------


class BusquedaTransferencias(BaseModel):
    pestana: Literal["recibidas", "por_identificar", "valor_distinto", "sospechosas"] = "recibidas"
    texto: str | None = Field(None, max_length=80, description="Valor, nombre, comprobante o referencia del pago")
    desde: date | None = None
    hasta: date | None = None


class MotivoDePago(BaseModel):
    motivo_codigo: str | None = Field(None, max_length=48)
    motivo_detalle: str | None = Field(None, max_length=500)


class UnirConPago(MotivoDePago):
    referencia: str = Field(max_length=32, description="El pago, `PG-…`")


class NotaDelCaso(BaseModel):
    nota: str | None = Field(None, max_length=500)


@panel.get("/resumen", summary="Conteos de las pestañas y lo de hoy")
def ver_resumen(_: Ver, db: Db) -> Json:
    return vistas.resumen(db)


@panel.post(
    "/transferencias/buscar",
    summary="Lo que llegó, por pestaña",
    description="Es POST para que el nombre o el valor que se busca no quede en la dirección ni en los registros.",
)
def buscar(datos: BusquedaTransferencias, _: Ver, db: Db, pag: Pag) -> Any:
    return vistas.buscar(db, datos.pestana, datos.texto, datos.desde, datos.hasta, pag)


@panel.get("/transferencias/{transferencia_id}", summary="Una transferencia: revisiones, pago y candidatos")
def ver_una(transferencia_id: str, actor: Ver, db: Db) -> Json:
    return vistas.detalle(db, transferencia_id, actor)


@panel.post("/transferencias/{transferencia_id}/unir", status_code=201, summary="Pedir unirla a un pago")
def unir(transferencia_id: str, datos: UnirConPago, actor: Pedir, db: Db) -> Json:
    t = transferencias.obtener(db, transferencia_id)
    ap = aprobaciones.pedir(
        db,
        actor,
        transferencias.ACCION_UNIR,
        str(t.id),
        datos.motivo_codigo,
        datos.motivo_detalle,
        {"referencia": datos.referencia.strip().upper()},
    )
    return aprobaciones.salida(db, ap, actor)


@panel.post("/transferencias/{transferencia_id}/devolver", status_code=201, summary="Pedir devolverla")
def devolver(transferencia_id: str, datos: MotivoDePago, actor: Pedir, db: Db) -> Json:
    t = transferencias.obtener(db, transferencia_id)
    ap = aprobaciones.pedir(
        db, actor, transferencias.ACCION_DEVOLVER, str(t.id), datos.motivo_codigo, datos.motivo_detalle
    )
    return aprobaciones.salida(db, ap, actor)


@panel.post("/transferencias/{transferencia_id}/descartar", summary="Descartar una sospechosa")
def descartar(transferencia_id: str, datos: MotivoDePago, actor: Pedir, db: Db) -> Json:
    transferencias.descartar(db, actor, transferencia_id, datos.motivo_codigo, datos.motivo_detalle)
    return vistas.detalle(db, transferencia_id, actor)


@panel.post("/transferencias/{transferencia_id}/caso", status_code=201, summary="Abrir un caso")
def abrir_caso(transferencia_id: str, datos: NotaDelCaso, actor: Pedir, db: Db) -> Json:
    return {"caso": transferencias.abrir_caso(db, actor, transferencia_id, datos.nota)}


@panel.post("/transferencias/{transferencia_id}/encontrada", summary="«Ya la encontré»: aclarar una diferencia")
def ya_la_encontre(transferencia_id: str, datos: MotivoDePago, actor: Aprobar, db: Db) -> Json:
    extracto.encontrada(db, actor, transferencia_id, datos.motivo_codigo, datos.motivo_detalle)
    return vistas.detalle(db, transferencia_id, actor)


@panel.get("/por-aprobar", summary="Lo que espera el sí de otra persona")
def ver_por_aprobar(actor: Ver, db: Db) -> list[Json]:
    return vistas.por_aprobar(db, actor)


@panel.get("/por-transferir", summary="Devoluciones que se hacen desde el banco")
def ver_por_transferir(_: Ver, db: Db, pag: Pag) -> Any:
    return vistas.por_transferir(db, pag)


# ---- Finanzas: el extracto ---------------------------------------------------------------------------------------


@panel.get("/extracto", summary="La comparación, día por día")
def ver_noches(
    _: Ver,
    db: Db,
    pag: Pag,
    desde: Annotated[date | None, Query()] = None,
    hasta: Annotated[date | None, Query()] = None,
) -> Any:
    return vistas.noches(db, desde, hasta, pag)


@panel.get("/extracto/{dia}", summary="La comparación de un día")
def ver_noche(dia: date, _: Ver, db: Db) -> Json:
    return vistas.noche(db, dia)


def _leer(archivo: UploadFile, tope: int) -> bytes:
    contenido = archivo.file.read(tope + 1)
    if len(contenido) > tope:
        mensaje = f"El archivo pesa más de {tope // (1024 * 1024)} MB."
        raise ErrorClover("ARCHIVO_MUY_GRANDE", mensaje, 413, detalles={"campo": "archivo"})
    return contenido


@panel.post("/extracto", status_code=201, summary="Subir el extracto del banco (CSV o Excel)")
def subir_extracto(
    actor: Pedir,
    db: Db,
    archivo: Annotated[UploadFile, File(description="Como lo entrega el banco. No se guarda")],
    desde: Annotated[date, Form(description="Primer día que trae")],
    hasta: Annotated[date, Form(description="Último día completo que trae")],
) -> Json:
    return extracto.subir(db, actor, _leer(archivo, extracto.TOPE), desde, hasta)


# ---- Finanzas: los correos del banco -----------------------------------------------------------------------------


class CorreoNuevo(BaseModel):
    correo: str = Field(max_length=254)
    proveedor: Literal["gmail", "outlook"]
    dueno: str | None = Field(None, max_length=120, description="De quién es ese correo")
    banco: str = Field(max_length=32, description="`clave` de uno de `bancos`")
    destino_tipo: Literal["llave", "cuenta"]
    destino: str = Field(max_length=64, description="La llave, o los últimos 4 números de la cuenta")


@panel.get("/correos", summary="Los correos conectados, y cuántos avisos llegaron hoy")
def ver_correos(actor: Ver, db: Db, desconectados: bool = False) -> Json:
    return correos.listar(db, actor, desconectados)


@panel.post("/correos", status_code=201, summary="Conectar un correo")
def conectar_correo(datos: CorreoNuevo, actor: Pedir, db: Db) -> Json:
    return correos.salida(db, correos.conectar(db, actor, datos.model_dump()), actor)


@panel.get("/correos/{correo_id}", summary="Un correo: la regla, el código de Gmail y la prueba")
def ver_correo(correo_id: str, actor: Ver, db: Db) -> Json:
    return correos.salida(db, correos.obtener(db, correo_id), actor)


@panel.post("/correos/{correo_id}/aprobacion", status_code=201, summary="Pedir que otra persona lo apruebe")
def aprobar_correo(correo_id: str, datos: MotivoDePago, actor: Pedir, db: Db) -> Json:
    correos.pedir_aprobacion(db, actor, correo_id, datos.motivo_codigo, datos.motivo_detalle)
    return correos.salida(db, correos.obtener(db, correo_id), actor)


@panel.post("/correos/{correo_id}/desconectar", summary="Desconectar un correo, con motivo")
def desconectar_correo(correo_id: str, datos: MotivoDePago, actor: Pedir, db: Db) -> Json:
    c = correos.desconectar(db, actor, correo_id, datos.motivo_codigo, datos.motivo_detalle)
    return correos.salida(db, c, actor)


# ---- Finanzas: ajustes -------------------------------------------------------------------------------------------


class AjustesPagos(BaseModel):
    """Solo lo que cambia."""

    reparto: dict[str, dict[str, int] | None] | None = Field(
        None,
        description="Por medio, cuántos de cada 100 a cada pasarela. `null` en un medio: vuelve a la configuración",
        examples=[{"pse": {"mercadopago": 75, "wompi": 25}}],
    )
    llave_activa: bool | None = None
    bancolombia_activo: bool | None = None
    espera_minutos: int | None = None
    gracia_minutos: int | None = None


class LlaveNueva(MotivoDePago):
    llave: str = Field(max_length=64, examples=["@CLOVERPAGOS"])
    titular: str = Field(max_length=120)
    banco: str = Field(max_length=32)
    cuenta_final: str | None = Field(
        None, max_length=4, description="Últimos 4 de la cuenta, si el banco avisa con ella"
    )
    qr: str | None = Field(None, max_length=1000, description="Lo que trae el QR del banco, tal cual")


@panel.get("/ajustes", summary="Quién cobra cada medio, la llave y los tiempos")
def ver_ajustes(actor: Ver, db: Db) -> Json:
    return ajustes.ver(db, actor)


@panel.put("/ajustes", summary="Guardar los cambios. Valen para los pagos nuevos")
def guardar_ajustes(datos: AjustesPagos, actor: Aprobar, db: Db) -> Json:
    ajustes.guardar(db, actor, datos.model_dump(exclude_unset=True))
    return ajustes.ver(db, actor)


@panel.post("/llave/qr", summary="Leer la imagen del QR que da el banco")
def leer_qr(_: Pedir, archivo: Annotated[UploadFile, File(description="JPG o PNG")]) -> Json:
    return {"qr": ajustes.leer_qr(_leer(archivo, 5 * 1024 * 1024))}


@panel.post("/llave", status_code=201, summary="Pedir el cambio de la llave de destino")
def cambiar_llave(datos: LlaveNueva, actor: Pedir, db: Db) -> Json:
    partes = datos.model_dump(exclude={"motivo_codigo", "motivo_detalle"})
    ap = ajustes.pedir_llave(db, actor, partes, datos.motivo_codigo, datos.motivo_detalle)
    return aprobaciones.salida(db, ap, actor)
