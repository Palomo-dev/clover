"""Rutas de los regalos. Delgadas: validan la entrada y llaman al servicio."""

import uuid
from datetime import date, datetime, timedelta
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.db import obtener_db, soltar
from app.core.errores import ErrorClover, NoEncontrado
from app.core.limites import limitar
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.archivos import servicio as archivos
from app.modulos.regalos import comun, entrega, panel, servicio, vistas
from app.modulos.rifas import ciclo

publicas = APIRouter(prefix="/regalos/{codigo}", tags=["Regalos"])
comprador = APIRouter(tags=["Regalos"])
rifador = APIRouter(prefix="/rifador", tags=["Rifador"])
administracion = APIRouter(prefix="/admin/regalos", tags=["Panel · Regalos"])
Json = dict[str, Any]
Db = Annotated[Session, Depends(obtener_db)]
Persona = Annotated[Usuario, Depends(usuario_actual)]
Rifador = Annotated[Usuario, Depends(solo_rifador)]
Ver = Annotated[Usuario, Depends(requiere_permiso(comun.VER, lectura=True))]
Gestionar = Annotated[Usuario, Depends(requiere_permiso(comun.GESTIONAR))]


class RegaloNuevo(BaseModel):
    tipo: Literal["bono", "producto", "dinero"] = Field(
        description="Si «dinero» se apaga en el panel: 409 REGALO_DINERO_APAGADO"
    )
    nombre: str | None = Field(default=None, max_length=80, examples=["Regalo del viernes"])
    descripcion: str | None = Field(default=None, max_length=160, description="La tienda del bono, o el producto")
    valor: int = Field(gt=0, le=100_000_000, description="Pesos enteros para cada persona")
    cantidad: int = Field(gt=0, description="Ganadores, hasta 20")
    foto_ref: str | None = Field(default=None, max_length=40, description="Foto (propósito «foto_regalo»)")
    vence_bono: date | None = Field(default=None, description="Hasta cuándo sirve el bono")
    ahora_mismo: bool = Field(default=False, description="Elegir al confirmar; entonces sobra `elegir_en`")
    elegir_en: datetime | None = Field(default=None, description="Antes del cierre de ventas, hora de Colombia")
    acepta: bool = Field(description="«Me comprometo a entregarlo en 3 días y a subir la prueba»")
    clave_cliente: str | None = Field(
        default=None, max_length=64, description="Una por intento: repetir el envío no crea dos regalos"
    )


class Fecha(BaseModel):
    elegir_en: datetime


class ArchivoDePrueba(BaseModel):
    archivo_ref: str = Field(max_length=40, description="Foto, video o comprobante (propósito «prueba_regalo»)")
    mostrar_en_canal: bool = Field(
        default=False, description="Al recibirse, Clover lo cuenta en el canal: alias y qué fue, sin el comprobante"
    )


class Explicacion(BaseModel):
    texto: str = Field(max_length=500)


class DatosDeEntrega(BaseModel):
    """Bono: correo. Producto: dirección, ciudad y talla si aplica. Dinero: medio, titular y número, llave o cuenta.
    Con cuenta de banco también va el documento del titular: el banco lo pide para la transferencia."""

    autoriza: bool = Field(description="«Le doy estos datos al rifador solo para recibir el regalo»")
    correo: str | None = Field(default=None, max_length=254)
    direccion: str | None = Field(default=None, max_length=200)
    ciudad: str | None = Field(default=None, max_length=80)
    talla: str | None = Field(default=None, max_length=20)
    medio: Literal["nequi", "daviplata", "llave", "cuenta"] | None = None
    numero: str | None = Field(default=None, max_length=30)
    llave: str | None = Field(default=None, max_length=60)
    banco: str | None = Field(default=None, max_length=80)
    tipo_cuenta: Literal["ahorros", "corriente"] | None = None
    titular: str | None = Field(default=None, max_length=120)
    documento: str | None = Field(default=None, max_length=20, description="Del titular; solo con cuenta de banco")


class Confirmacion(BaseModel):
    mensaje: str | None = Field(default=None, max_length=200)
    mostrar: bool = Field(default=False, description="Mostrar el mensaje en el perfil del rifador, sin el valor")


class NoLlego(BaseModel):
    motivo: Literal["no_veo", "llego_menos", "datos_mal", "otra"]
    detalle: str | None = Field(default=None, max_length=200)
    archivo_ref: str | None = Field(default=None, max_length=40, description="Pantallazo (propósito «reclamo_regalo»)")


class MasInformacion(BaseModel):
    """Texto, foto o los dos."""

    texto: str | None = Field(default=None, max_length=500)
    archivo_ref: str | None = Field(default=None, max_length=40, description="Pantallazo (propósito «reclamo_regalo»)")


class ConMotivo(BaseModel):
    motivo_codigo: str
    motivo_detalle: str | None = Field(default=None, max_length=1000)


class Plazo(BaseModel):
    hasta: datetime
    que_dijo: str = Field(max_length=500, description="Qué te dijo el rifador")


class Mensaje(BaseModel):
    mensaje: str = Field(max_length=1000)


class Resolucion(BaseModel):
    respuesta: Literal["entregar_otra_vez", "si_se_entrego", "bono_mismo_valor"]
    explicacion: str = Field(max_length=1000, description="La ven los dos")


class Sancion(ConMotivo):
    tipo: Literal["advertencia", "suspension"] = Field(description="La suspensión es de 7 días")


# ---- Público: cualquiera repite la cuenta ----------------------------------------


@publicas.get(
    "/prueba", summary="Cómo se eligió un regalo, explicado paso a paso", dependencies=[Depends(limitar("verificador"))]
)
def ver_prueba(codigo: str, db: Db) -> Json:
    return vistas.prueba_publica(db, codigo)


@publicas.get(
    "/lista.json",
    summary="La lista sellada: su SHA-256 es la huella publicada",
    dependencies=[Depends(limitar("verificador"))],
    response_class=Response,
    responses={200: {"content": {"application/json": {}}, "description": "Los bytes exactos de la lista"}},
)
def bajar_lista(codigo: str, db: Db) -> Response:
    nombre = f"clover-{codigo.upper()}-lista.json"
    return Response(
        vistas.lista_sellada(db, codigo),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )


# ---- Quien compró ----------------------------------------


@comprador.get("/regalos", summary="Los regalos de las rifas donde tengo boleto")
def mis_regalos(persona: Persona, db: Db) -> Json:
    return {"regalos": vistas.mis_regalos(db, persona)}


@comprador.get("/rifas/{codigo}/regalos", summary="Los regalos de una rifa (solo para quien ya compró)")
def regalos_de_rifa(codigo: str, persona: Persona, db: Db) -> Json:
    return {"regalos": vistas.de_rifa_para_comprador(db, persona, ciclo.obtener(db, codigo))}


@comprador.get("/regalos/{codigo}", summary="Un regalo: si participo, si me salió y cómo va")
def ver_regalo(codigo: str, persona: Persona, db: Db) -> Json:
    return vistas.para_comprador(db, persona, servicio.por_codigo(db, codigo))


@comprador.put("/regalos/{codigo}/datos", summary="Dejar o cambiar mis datos para recibirlo (7 días)")
def dejar_datos(codigo: str, cuerpo: DatosDeEntrega, persona: Persona, db: Db) -> Json:
    entrega.dejar_datos(db, persona, codigo, cuerpo.model_dump(exclude_none=True))
    return vistas.para_comprador(db, persona, servicio.por_codigo(db, codigo))


@comprador.post("/regalos/{codigo}/confirmacion", summary="Sí, lo recibí completo")
def confirmar(codigo: str, cuerpo: Confirmacion, persona: Persona, db: Db) -> Json:
    entrega.confirmar(db, persona, codigo, cuerpo.mensaje, cuerpo.mostrar)
    return vistas.para_comprador(db, persona, servicio.por_codigo(db, codigo))


@comprador.post("/regalos/{codigo}/no-llego", summary="No me ha llegado: el rifador tiene 2 días para arreglarlo")
def no_llego(codigo: str, cuerpo: NoLlego, persona: Persona, db: Db) -> Json:
    entrega.no_llego(db, persona, codigo, cuerpo.motivo, cuerpo.detalle, cuerpo.archivo_ref)
    return vistas.para_comprador(db, persona, servicio.por_codigo(db, codigo))


@comprador.post(
    "/regalos/{codigo}/informacion", summary="Agregar información a un regalo que está en revisión (hasta 3 veces)"
)
def agregar_informacion(codigo: str, cuerpo: MasInformacion, persona: Persona, db: Db) -> Json:
    entrega.agregar_informacion(db, persona, codigo, cuerpo.texto, cuerpo.archivo_ref)
    return vistas.para_comprador(db, persona, servicio.por_codigo(db, codigo))


@comprador.put("/regalos/{codigo}/aviso", summary="Avísame cuando elijan (idempotente)")
def pedir_aviso(codigo: str, persona: Persona, db: Db) -> Json:
    return vistas.para_comprador(db, persona, vistas.pedir_aviso(db, persona, codigo))


@comprador.delete("/regalos/{codigo}/aviso", summary="Ya no me avises cuando elijan (idempotente)")
def quitar_aviso(codigo: str, persona: Persona, db: Db) -> Json:
    return vistas.para_comprador(db, persona, vistas.quitar_aviso(db, persona, codigo))


@comprador.get(
    "/regalos/{codigo}/ganadores/{ganador_id}/archivo",
    summary="La prueba o el pantallazo del reclamo: solo quien ganó y el rifador",
    response_class=StreamingResponse,
)
def ver_archivo(
    codigo: str,
    ganador_id: uuid.UUID,
    persona: Persona,
    db: Db,
    que: Literal["prueba", "reclamo"] = "prueba",
    informacion: Annotated[
        uuid.UUID | None, Query(description="Con «reclamo»: el archivo de `reclamo.informacion[].id`")
    ] = None,
) -> StreamingResponse:
    referencia = vistas.archivo(db, persona, codigo, ganador_id, que, informacion)
    propositos = {entrega.PROPOSITO_PRUEBA if que == "prueba" else entrega.PROPOSITO_RECLAMO}
    archivo, flujo = archivos.abrir_publico(db, referencia, propositos)
    soltar(db)
    return StreamingResponse(flujo, media_type=archivo.tipo_contenido, headers={"Cache-Control": "private, no-store"})


# ---- Rifador ----------------------------------------


@rifador.get("/rifas/{codigo}/regalos", summary="Mis regalos de una rifa: rondas, quiénes participan y si puedo crear")
def regalos_del_rifador(codigo: str, persona: Rifador, db: Db) -> Json:
    return vistas.del_rifador(db, persona, codigo)


@rifador.post("/rifas/{codigo}/regalos", status_code=201, summary="Programar un regalo, o elegir ahora mismo")
def programar(codigo: str, cuerpo: RegaloNuevo, persona: Rifador, db: Db) -> Json:
    return vistas.ronda_rifador(db, servicio.programar(db, persona, codigo, cuerpo.model_dump()))


@rifador.get("/regalos/{codigo}", summary="Cómo va un regalo mío (veo alias, no nombres)")
def ver_ronda(codigo: str, persona: Rifador, db: Db) -> Json:
    return vistas.ronda_rifador(db, servicio.propia(db, persona, codigo))


@rifador.put("/regalos/{codigo}/fecha", summary="Cambiar cuándo se elige")
def cambiar_fecha(codigo: str, cuerpo: Fecha, persona: Rifador, db: Db) -> Json:
    return vistas.ronda_rifador(db, servicio.cambiar_fecha(db, persona, codigo, cuerpo.elegir_en))


@rifador.post("/regalos/{codigo}/eleccion", summary="Elegir ahora: no se puede repetir ni cambiar")
def elegir_ahora(codigo: str, persona: Rifador, db: Db) -> Json:
    return vistas.ronda_rifador(db, servicio.elegir_ahora(db, persona, codigo))


@rifador.post("/regalos/{codigo}/cancelacion", summary="Cancelar un regalo antes de que se cierre la lista")
def cancelar(codigo: str, persona: Rifador, db: Db) -> Json:
    return vistas.ronda_rifador(db, servicio.cancelar_propia(db, persona, codigo))


GANADOR = "/regalos/{codigo}/ganadores/{ganador_id}"


@rifador.get(GANADOR + "/datos", summary="Los datos para entregarle (queda en la bitácora que los abrí)")
def ver_datos(codigo: str, ganador_id: uuid.UUID, persona: Rifador, db: Db) -> Json:
    return entrega.ver_datos(db, persona, codigo, ganador_id)


@rifador.post(
    GANADOR + "/lectura",
    summary="Qué lee el sistema en la prueba, antes de guardarla",
    dependencies=[Depends(limitar("prueba_regalo", 60))],
)
def leer_prueba(codigo: str, ganador_id: uuid.UUID, cuerpo: ArchivoDePrueba, persona: Rifador, db: Db) -> Json:
    return entrega.leer_prueba(db, persona, codigo, ganador_id, cuerpo.archivo_ref)


@rifador.post(
    GANADOR + "/prueba",
    status_code=201,
    summary="Guardar la prueba de entrega",
    dependencies=[Depends(limitar("prueba_regalo", 60))],
)
def subir_prueba(codigo: str, ganador_id: uuid.UUID, cuerpo: ArchivoDePrueba, persona: Rifador, db: Db) -> Json:
    entrega.subir_prueba(db, persona, codigo, ganador_id, cuerpo.archivo_ref, cuerpo.mostrar_en_canal)
    return vistas.ronda_rifador(db, servicio.por_codigo(db, codigo))


@rifador.post(GANADOR + "/respuesta", summary="Contar qué pasó cuando dice que no le llegó")
def responder(codigo: str, ganador_id: uuid.UUID, cuerpo: Explicacion, persona: Rifador, db: Db) -> Json:
    entrega.responder(db, persona, codigo, ganador_id, cuerpo.texto)
    return vistas.ronda_rifador(db, servicio.por_codigo(db, codigo))


# ---- Panel ----------------------------------------


@administracion.get("", summary="Regalos: por resolver, en curso, cumplidos y todos")
def lista(
    _: Ver,
    db: Db,
    segmento: Literal["por_resolver", "en_curso", "cumplidos", "todos"] = "por_resolver",
    q: str | None = Query(None, max_length=80, description="Regalo, rifa, rifador o persona"),
    tipo: Literal["bono", "producto", "dinero"] | None = None,
    elegidos_desde: date | None = None,
    pag: Paginacion = Depends(paginacion),
) -> Json:
    desde = None
    if elegidos_desde:
        desde = datetime.combine(elegidos_desde, datetime.min.time(), tzinfo=reloj.ZONA_NEGOCIO)
    return panel.lista(db, pag, segmento, q, tipo, desde)


@administracion.get("/metricas", summary="Regalos entregados, a tiempo y sin intervención")
def metricas(_: Ver, db: Db, desde: date | None = None, hasta: date | None = None) -> Json:
    hoy = reloj.hoy_bogota()
    inicio, fin = desde or hoy.replace(day=1), hasta or hoy
    if fin < inicio:
        raise ErrorClover("FECHAS_INVALIDAS", "La fecha final va después de la inicial.", 422)
    cero = datetime.min.time()
    return panel.metricas(
        db,
        datetime.combine(inicio, cero, tzinfo=reloj.ZONA_NEGOCIO),
        datetime.combine(fin + timedelta(days=1), cero, tzinfo=reloj.ZONA_NEGOCIO),
    )


@administracion.get("/{codigo}", summary="Un regalo con sus ganadores, pruebas y reclamos")
def ver(codigo: str, _: Ver, db: Db) -> Json:
    return panel.detalle_de(db, codigo)


@administracion.get("/{codigo}/comprobacion", summary="Volver a hacer la cuenta de cómo se eligió")
def comprobar(codigo: str, _: Ver, db: Db) -> Json:
    return vistas.prueba_publica(db, codigo)


@administracion.post("/{codigo}/detencion", summary="Detener un regalo que no se ha elegido")
def detener(codigo: str, cuerpo: ConMotivo, actor: Gestionar, db: Db) -> Json:
    return panel.detener(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


EN_PANEL = "/{codigo}/ganadores/{ganador_id}"


@administracion.post(EN_PANEL + "/resolucion", summary="Resolver un reclamo: se les avisa a los dos")
def resolver(codigo: str, ganador_id: uuid.UUID, cuerpo: Resolucion, actor: Gestionar, db: Db) -> Json:
    return panel.resolver(db, actor, codigo, ganador_id, cuerpo.respuesta, cuerpo.explicacion)


@administracion.post(EN_PANEL + "/prueba/aceptacion", summary="Aceptar una prueba que no coincide, con motivo")
def aceptar_prueba(codigo: str, ganador_id: uuid.UUID, cuerpo: ConMotivo, actor: Gestionar, db: Db) -> Json:
    return panel.aceptar_prueba(db, actor, codigo, ganador_id, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@administracion.post(EN_PANEL + "/prueba/pedido", summary="Pedir otra prueba")
def pedir_prueba(codigo: str, ganador_id: uuid.UUID, cuerpo: Mensaje, actor: Gestionar, db: Db) -> Json:
    return panel.pedir_prueba(db, actor, codigo, ganador_id, cuerpo.mensaje)


@administracion.post(EN_PANEL + "/ultimo-plazo", summary="Dar un último plazo: el rifador sigue frenado")
def ultimo_plazo(codigo: str, ganador_id: uuid.UUID, cuerpo: Plazo, actor: Gestionar, db: Db) -> Json:
    return panel.ultimo_plazo(db, actor, codigo, ganador_id, cuerpo.hasta, cuerpo.que_dijo)


@administracion.post(EN_PANEL + "/mensaje", summary="Escribirle al rifador")
def escribir(codigo: str, ganador_id: uuid.UUID, cuerpo: Mensaje, actor: Gestionar, db: Db) -> Json:
    return panel.escribir(db, actor, codigo, ganador_id, cuerpo.mensaje)


@administracion.post(EN_PANEL + "/freno/levantamiento", summary="Quitar el freno: vuelve a crear regalos y rifas")
def levantar_freno(codigo: str, ganador_id: uuid.UUID, cuerpo: ConMotivo, actor: Gestionar, db: Db) -> Json:
    return panel.levantar_freno(db, actor, codigo, ganador_id, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@administracion.post(EN_PANEL + "/sancion", status_code=201, summary="Proponer una sanción: la revisa otra persona")
def sancionar(codigo: str, ganador_id: uuid.UUID, cuerpo: Sancion, actor: Gestionar, db: Db) -> Json:
    if not any(g.id == ganador_id for g in vistas.ganadores(db, servicio.por_codigo(db, codigo))):
        raise NoEncontrado("No encontramos a esa persona en este regalo.", "GANADOR_NO_ENCONTRADO")
    ap = aprobaciones.pedir(
        db,
        actor,
        panel.ACCION_SANCIONAR,
        str(ganador_id),
        cuerpo.motivo_codigo,
        cuerpo.motivo_detalle,
        {"tipo": cuerpo.tipo},
    )
    return aprobaciones.salida(db, ap, actor)
