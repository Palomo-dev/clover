"""Rutas del módulo `transparencia`, por mesa del diseño aprobado (`diseno/sorteo/`).

Ninguna ruta recibe un número de sorteo: el número lo pide el sistema y lo trae el generador.
"""

import uuid
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.cuerpo import cuerpo_crudo
from app.core.db import obtener_db
from app.core.errores import ErrorClover
from app.core.limites import contar, direccion, limitar
from app.core.paginacion import Paginacion
from app.documentos import archivos
from app.documentos.archivos import Campo
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual, usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto
from app.modulos.boletos.numeros import codigo_publico
from app.modulos.documentos.armar import numero as numero_boleto
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import (
    adaptadores,
    autoridad,
    comun,
    presencia,
    publico,
    sellado,
    senales,
    sorteo,
    transmision,
    verificador,
)
from app.modulos.transparencia.modelos import Ancla, Huella, IntentoLote, Lote, TipoHuella

Objeto = dict[str, Any]
MAX_PDF = 5 * 1024 * 1024
CAMPOS_SELLOS = [Campo(c, c) for c in ("numero", "codigo", "huella", "lote", "estado", "bloque", "sellado_en")]

publicas = APIRouter(tags=["Transparencia · público"])
comprador = APIRouter(tags=["Transparencia · comprador"])
rifador = APIRouter(tags=["Transparencia · rifador"])
panel = APIRouter(prefix="/admin/transparencia", tags=["Transparencia · panel"])

VER = requiere_permiso("transparencia.ver", lectura=True)
SORTEO = requiere_permiso("transparencia.sorteo")
TRANSMISION = requiere_permiso("transparencia.transmision")
SELLOS = requiere_permiso("transparencia.sellos")


def _archivo(datos: bytes, nombre: str, tipo: str) -> Response:
    return Response(content=datos, media_type=tipo, headers={"Content-Disposition": f'attachment; filename="{nombre}"'})


# ============================================================== público: verificador (TC2) y sorteo (TC3–TC5)


@publicas.get(
    "/verificador/{codigo}/sello",
    summary="Verificar un boleto por código o QR, con su sello público (TC2a, TC2b)",
    description="Sin cuenta. Con `huella` (la que trae el QR) compara también esa huella con la sellada.",
    dependencies=[Depends(limitar("verificador"))],
)
def verificar_codigo(
    codigo: str, huella: str | None = Query(None, max_length=80), db: Session = Depends(obtener_db)
) -> Objeto:
    return verificador.verificar_codigo(db, codigo, huella)


@publicas.post(
    "/verificador/pdf",
    summary="Verificar un boleto subiendo su PDF (TC2c, TC2d)",
    description="`application/pdf` en el cuerpo, o multipart con el campo `archivo`. Se lee en memoria y no se guarda.",
    dependencies=[Depends(limitar("verificador"))],
)
async def verificar_pdf(request: Request, db: Session = Depends(obtener_db)) -> Objeto:
    tipo = request.headers.get("content-type", "").lower()
    nombre = None
    if tipo.startswith("multipart/form-data"):
        formulario = await request.form(max_files=1)
        archivo = formulario.get("archivo")
        if archivo is None or isinstance(archivo, str):
            raise ErrorClover("ARCHIVO_REQUERIDO", "Adjunta el PDF en el campo «archivo».", 422)
        nombre = archivo.filename
        datos = await archivo.read(MAX_PDF + 1)
    else:
        datos = await request.body()
        nombre = request.headers.get("x-nombre-archivo")
    if len(datos) > MAX_PDF:
        raise ErrorClover("ARCHIVO_MUY_GRANDE", "El PDF de un boleto pesa menos de 5 MB.", 413)
    return await run_in_threadpool(verificador.verificar_pdf, db, datos, nombre)


class CuerpoReporte(BaseModel):
    codigo: str = Field(..., max_length=40)
    hash_archivo: str = Field(..., min_length=64, max_length=64)
    diferencias: list[dict[str, Any]] = Field(default_factory=list, max_length=20)
    nota: str | None = Field(None, max_length=500)


@publicas.post(
    "/verificador/reportes",
    status_code=201,
    summary="Reportar un archivo que no coincide (TC2c)",
    dependencies=[Depends(limitar("verificador"))],
)
def reportar(
    cuerpo: CuerpoReporte, usuario: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)
) -> Objeto:
    return verificador.reportar_archivo(
        db, cuerpo.codigo, cuerpo.hash_archivo, cuerpo.diferencias, cuerpo.nota, usuario
    )


@publicas.get("/verificador/{codigo}/datos.json", summary="Datos exactos con que se calculó la huella (TC2d)")
def datos_boleto(codigo: str, db: Session = Depends(obtener_db)) -> Response:
    datos, nombre = verificador.datos_publicos(db, codigo)
    return _archivo(datos, nombre, "application/json")


@publicas.get("/verificador/{codigo}/prueba.ots", summary="Prueba OpenTimestamps del boleto (TC1c, TC2d)")
def ots_boleto(codigo: str, db: Session = Depends(obtener_db)) -> Response:
    datos, nombre = verificador.ots_publico(db, codigo)
    return _archivo(datos, nombre, "application/vnd.opentimestamps.ots")


@publicas.get(
    "/rifas/{codigo}/sorteo-en-vivo",
    summary="Página pública del sorteo: antes, en vivo y resultado (TC3a, TC4a–f, TC5a)",
    description="Enlace único de la rifa (§3.3.3.1 p. 35). Con sesión, incluye los boletos de quien mira.",
)
def pagina_sorteo(
    codigo: str, usuario: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)
) -> Objeto:
    return publico.pagina_sorteo(db, codigo, usuario)


class CuerpoPresencia(BaseModel):
    sesion: uuid.UUID = Field(description="Al azar, nuevo cada vez que se abre el reproductor. No identifica a nadie.")
    destino: Literal["pagina", "app"]
    dispositivo: Literal["android", "iphone", "computador", "otros"]


def _limite_presencia(request: Request) -> None:
    # Muchos celulares salen a internet por la misma dirección de su operador: el tope es amplio.
    contar(f"presencia:{direccion(request)}", 600)


@publicas.post(
    "/rifas/{codigo}/sorteo-en-vivo/presencia",
    status_code=204,
    summary="El reproductor avisa que sigue abierto (cada 30 segundos mientras está en vivo)",
    dependencies=[Depends(_limite_presencia)],
)
def presente(
    codigo: str,
    cuerpo: CuerpoPresencia,
    pais: str = Header("", alias="CloudFront-Viewer-Country", include_in_schema=False),
    departamento: str = Header("", alias="CloudFront-Viewer-Country-Region-Name", include_in_schema=False),
    db: Session = Depends(obtener_db),
) -> None:
    tx = transmision.en_vivo(db, codigo)
    if tx is not None:
        presencia.anotar(db, tx, cuerpo.sesion, cuerpo.destino, cuerpo.dispositivo, pais, departamento)


@publicas.post(
    "/transmisiones/avisos/mux",
    summary="Avisos de las señales de video (los manda Mux, con su firma)",
    openapi_extra={"requestBody": {"content": {"application/json": {"schema": {"type": "object"}}}, "required": True}},
)
def aviso_mux(
    cuerpo: bytes = Depends(cuerpo_crudo),
    firma: str = Header("", alias="Mux-Signature"),
    db: Session = Depends(obtener_db),
) -> dict[str, str]:
    return {"efecto": senales.recibir(db, cuerpo, firma)}


@publicas.get("/rifas/{codigo}/prueba-sorteo", summary="La prueba del sorteo y sus detalles técnicos (TC3b, TC3c)")
def prueba_sorteo(codigo: str, intento: int | None = Query(None, ge=1), db: Session = Depends(obtener_db)) -> Objeto:
    return publico.prueba_sorteo(db, codigo, intento)


@publicas.get("/rifas/{codigo}/lista-vendidos", summary="Lista de vendidos sellada al cierre, sin nombres (TC3c)")
def lista_vendidos(codigo: str, db: Session = Depends(obtener_db)) -> Objeto:
    return publico.lista_vendidos(db, codigo)


@publicas.get("/rifas/{codigo}/lista-vendidos.json", summary="Datos exactos de la lista sellada, para su huella")
def lista_vendidos_json(codigo: str, db: Session = Depends(obtener_db)) -> Response:
    datos, nombre = publico.lista_vendidos_json(db, codigo)
    return _archivo(datos, nombre, "application/json")


# ============================================================== comprador: su boleto (TC1)


@comprador.get("/boletos/{boleto_id}/sello", summary="Sello público de mi boleto (TC1a–TC1d)")
def sello_boleto(
    boleto_id: uuid.UUID, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Objeto:
    boleto = verificador.boleto_del_usuario(db, boleto_id, usuario)
    h = verificador.huella_de_boleto(db, boleto)
    rifa = db.get(Rifa, boleto.rifa_id)
    estado = sellado.estado_sello(db, h)
    url = str(comun.parametro(db, "verificador_url")).format(
        codigo=codigo_publico(boleto.codigo_verificacion), huella=h.huella
    )
    return {
        "boleto_id": str(boleto.id),
        "codigo": codigo_publico(boleto.codigo_verificacion),
        "numero": boleto.numero,
        "rifa": rifa.nombre_premio if rifa else None,
        "sello": estado,
        "qr": url,
        "linea_de_tiempo": [
            {"paso": "Compra", "en": comun.iso(boleto.emitido_en), "hecho": True},
            {"paso": "Huella guardada", "en": estado["huella_guardada_en"], "hecho": True},
            {
                "paso": "Enviada al registro público",
                "en": estado["enviado_en"],
                "hecho": estado["enviado_en"] is not None,
            },
            {"paso": "Sello público", "en": estado["sellado_en"], "hecho": estado["estado"] == "sellado"},
            {"paso": "Cierre de ventas", "en": comun.iso(rifa.cierre_ventas_en) if rifa else None, "hecho": False},
            {"paso": "Sorteo", "en": comun.iso(rifa.fecha_sorteo) if rifa else None, "hecho": False},
        ],
        "que_prueba": [
            "Que tu boleto existía con estos datos en esa fecha.",
            "Que nadie le cambió el número, el titular ni la fecha después.",
            "No muestra tus datos: en el registro público solo queda la huella, no tu nombre ni tu cédula.",
        ],
        "datos_de_la_huella": "Rifa, número, titular (en clave, no en claro), fecha y hora de venta, valor, tipo de "
        "sorteo, lotería, fecha del sorteo, número de autorización, referencia del pago y municipio de la compra.",
        "garantia": "Tu boleto es válido y participa aunque el sello esté en camino o demorado (§7.1.5).",
    }


@comprador.get("/boletos/{boleto_id}/comprobante.pdf", summary="PDF de mi boleto con sus datos de verificación (TC1c)")
def pdf_boleto(
    boleto_id: uuid.UUID, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    boleto = verificador.boleto_del_usuario(db, boleto_id, usuario)
    h = verificador.huella_de_boleto(db, boleto)
    rifa = db.get(Rifa, boleto.rifa_id)
    assert rifa is not None
    datos = sellado.emitir_pdf(db, boleto, rifa, h)
    db.commit()
    return _archivo(
        datos,
        archivos.nombre("boleto", numero_boleto(db, rifa, boleto.numero), rifa.codigo, ext="pdf"),
        "application/pdf",
    )


@comprador.get("/boletos/{boleto_id}/sello/prueba.ots", summary="Prueba .ots de mi boleto (TC1c)")
def ots_mio(
    boleto_id: uuid.UUID, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    boleto = verificador.boleto_del_usuario(db, boleto_id, usuario)
    datos, nombre = verificador.ots_publico(db, boleto.codigo_verificacion)
    return _archivo(datos, nombre, "application/vnd.opentimestamps.ots")


# ============================================================== rifador (TR1, TR2, TR3)


def _rifa_propia(db: Session, codigo: str, u: Usuario) -> Rifa:
    rifa = comun.rifa_por_codigo(db, codigo)
    if rifa.rifador_id != u.id:
        raise ErrorClover("RIFA_NO_ENCONTRADA", "No encontramos esa rifa.", 404)
    return rifa


class CuerpoTipo(BaseModel):
    tipo_sorteo: Literal["loteria", "gna"]


@rifador.get("/rifador/rifas/{codigo}/tipo-sorteo", summary="Cómo se elige al ganador: opciones (TR1a–TR1c)")
def tipo_sorteo(codigo: str, u: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return sorteo.opciones_tipo(db, _rifa_propia(db, codigo, u))


@rifador.put("/rifador/rifas/{codigo}/tipo-sorteo", summary="Elegir lotería o número aleatorio (TR1a, TR1b)")
def fijar_tipo(
    codigo: str, cuerpo: CuerpoTipo, u: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Objeto:
    return sorteo.fijar_tipo(db, _rifa_propia(db, codigo, u), cuerpo.tipo_sorteo, u)


@rifador.get("/rifador/rifas/{codigo}/dia-sorteo", summary="Día del sorteo, en vivo y resultado (TR2a, TR2c–TR2e)")
def dia_sorteo(codigo: str, u: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return sorteo.vista_rifador(db, _rifa_propia(db, codigo, u))


class CuerpoSolicitudReprogramacion(BaseModel):
    fecha_propuesta: datetime | None = Field(None, description="Nueva fecha y hora, dentro de la franja del sorteo")
    motivo: str | None = Field(None, max_length=300)


@rifador.post(
    "/rifador/rifas/{codigo}/reprogramaciones",
    status_code=201,
    summary="Pedir la reprogramación del sorteo (TR2e, §3.3.1.6)",
)
def pedir_reprogramacion(
    codigo: str,
    cuerpo: CuerpoSolicitudReprogramacion,
    u: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Objeto:
    return sorteo.solicitar_reprogramacion(db, _rifa_propia(db, codigo, u), cuerpo.fecha_propuesta, cuerpo.motivo, u)


def _sellos_rifa(db: Session, rifa: Rifa) -> Objeto:
    conteo = sellado.resumen_rifa(db, rifa.id)
    total = sum(conteo.values())
    ultimo = db.scalar(
        select(func.max(Ancla.confirmado_en))
        .join(Huella, Huella.lote_id == Ancla.lote_id)
        .where(Huella.rifa_id == rifa.id)
    )
    demorados = []
    for h, lote in db.execute(
        select(Huella, Lote)
        .join(Lote, Lote.id == Huella.lote_id)
        .where(Huella.rifa_id == rifa.id, Huella.tipo == TipoHuella.BOLETO, Lote.estado.in_(["falla", "revision"]))
        .order_by(Huella.referencia)
    ).all():
        demorados.append(
            {
                "numero": h.contenido.get("numero"),
                "lote": lote.codigo,
                "intento": lote.intentos,
                "intentos_maximos": int(comun.parametro(db, "sello_intentos_maximos")),
                "proximo_intento": comun.iso(lote.proximo_intento_en),
                "en_revision": lote.estado == "revision",
            }
        )
    return {
        "rifa": rifa.codigo,
        "nombre": rifa.nombre_premio,
        "vendidos_con_huella": total,
        **conteo,
        "ultimo_sello": comun.iso(ultimo),
        "ultimo_sello_texto": comun.fecha_hora(ultimo),
        "demorados": demorados,
        "nota": "Cada boleto que vendes queda con un sello público que prueba que no se alteró. Clover lo hace solo; "
        "si en 24 horas un boleto sigue sin sello, lo revisa el equipo y te avisamos. El sorteo no se mueve por esto.",
    }


@rifador.get("/rifador/rifas/{codigo}/sellos", summary="Sello de los boletos de mi rifa (TR3a, TR3b)")
def sellos(codigo: str, u: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return _sellos_rifa(db, _rifa_propia(db, codigo, u))


@rifador.get("/rifador/rifas/{codigo}/sellos.csv", summary="Reporte de sellos de mi rifa en CSV (TR3a)")
def sellos_csv(codigo: str, u: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Response:
    rifa = _rifa_propia(db, codigo, u)
    filas = []
    for h in db.scalars(
        select(Huella).where(Huella.rifa_id == rifa.id, Huella.tipo == TipoHuella.BOLETO).order_by(Huella.referencia)
    ):
        e = sellado.estado_sello(db, h)
        filas.append(
            {"numero": h.contenido.get("numero"), "codigo": codigo_publico(h.referencia), "huella": h.huella}
            | {k: e[k] for k in ("lote", "estado", "bloque", "sellado_en")}
        )
    return _archivo(
        archivos.a_csv(CAMPOS_SELLOS, filas),
        archivos.nombre("sellos", rifa.codigo, reloj.hoy_bogota(), ext="csv"),
        archivos.CSV,
    )


# ============================================================== panel: conducir el sorteo (TA1)


@panel.get("/sorteos", summary="Sorteos con número aleatorio (TA1, TA4a)", dependencies=[Depends(VER)])
def lista_sorteos(db: Session = Depends(obtener_db)) -> list[Objeto]:
    return publico.sorteos_autoridad(db)


@panel.get(
    "/avisos-autoridad",
    summary="Avisos a la autoridad: enviados y pendientes (falta el correo o no han salido)",
    dependencies=[Depends(VER)],
)
def avisos_autoridad(solo_pendientes: bool = False, db: Session = Depends(obtener_db)) -> Objeto:
    return autoridad.resumen(db, solo_pendientes=solo_pendientes)


@panel.get("/sorteos/{codigo}", summary="Conducir el sorteo: revisión, doble control, solicitud, resultado (TA1a–TA1e)")
def ver_sorteo(codigo: str, u: Usuario = Depends(VER), db: Session = Depends(obtener_db)) -> Objeto:
    salida = sorteo.vista_panel(db, comun.rifa_por_codigo(db, codigo), u)
    db.commit()
    return salida


@panel.post("/sorteos/{codigo}/armado", summary="Persona 1: revisar y armar (TA1a). No pide ningún número")
def armar(codigo: str, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)) -> Objeto:
    return sorteo.armar(db, codigo, u)


@panel.post("/sorteos/{codigo}/confirmacion", summary="Persona 2, distinta: confirmar el armado (TA1b)")
def confirmar(codigo: str, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)) -> Objeto:
    return sorteo.confirmar(db, codigo, u)


class CuerpoDecision(BaseModel):
    accion: Literal["detener", "seguir_esperando", "reenviar", "suspender"]
    motivo: str = Field(..., min_length=10, max_length=500)
    hasta: datetime | None = Field(None, description="Solo para «seguir_esperando»")


@panel.post(
    "/sorteos/{codigo}/decisiones",
    status_code=201,
    summary="Proponer detener, seguir esperando, reenviar la misma solicitud o suspender (TA1b, TA1e)",
)
def proponer(
    codigo: str, cuerpo: CuerpoDecision, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)
) -> Objeto:
    return sorteo.proponer(db, codigo, cuerpo.accion, cuerpo.motivo, cuerpo.hasta, u)


@panel.post("/sorteos/{codigo}/decisiones/{decision_id}/aprobacion", summary="Segunda firma de una decisión (TA1e)")
def aprobar_decision(
    codigo: str, decision_id: uuid.UUID, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)
) -> Objeto:
    return sorteo.resolver_decision(db, codigo, decision_id, True, u)


@panel.post("/sorteos/{codigo}/decisiones/{decision_id}/rechazo", summary="Rechazar una decisión propuesta (TA1e)")
def rechazar_decision(
    codigo: str, decision_id: uuid.UUID, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)
) -> Objeto:
    return sorteo.resolver_decision(db, codigo, decision_id, False, u)


class CuerpoFirma(BaseModel):
    nota: str | None = Field(None, max_length=300)


@panel.post("/sorteos/{codigo}/acta/firmas", summary="Firmar el acta del sorteo (TA1d)")
def firmar_acta(
    codigo: str, cuerpo: CuerpoFirma, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)
) -> Objeto:
    return sorteo.firmar_acta(db, codigo, cuerpo.nota, u)


class CuerpoReprogramacion(BaseModel):
    acto: str | None = Field(
        None,
        max_length=80,
        description="Acto de la autoridad que autoriza la nueva fecha. Obligatorio en rifas autorizadas; no va en "
        "las «Verificada por Clover»",
    )
    nueva_fecha: datetime = Field(description="Dentro de la franja horaria del sorteo, hora de Colombia")
    motivo: str | None = Field(
        None, max_length=300, description="Obligatorio en las «Verificada por Clover» (mínimo 10 caracteres)"
    )


@panel.post(
    "/sorteos/{codigo}/reprogramaciones",
    status_code=201,
    summary="Registrar la nueva fecha: con acto y segunda persona si es autorizada; con motivo si es verificada",
)
def registrar_reprogramacion(
    codigo: str, cuerpo: CuerpoReprogramacion, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)
) -> Objeto:
    return sorteo.registrar_reprogramacion(db, codigo, cuerpo.acto, cuerpo.nueva_fecha, cuerpo.motivo, u)


@panel.post(
    "/sorteos/{codigo}/reprogramaciones/{reprogramacion_id}/aprobacion",
    summary="Persona 2: confirmar la reprogramación (crea el intento siguiente)",
)
def aprobar_reprogramacion(
    codigo: str, reprogramacion_id: uuid.UUID, u: Usuario = Depends(SORTEO), db: Session = Depends(obtener_db)
) -> Objeto:
    return sorteo.aprobar_reprogramacion(db, codigo, reprogramacion_id, u)


# ============================================================== panel: transmisión (TA2)


@panel.get(
    "/transmisiones/{codigo}",
    summary="Transmisión: señales, destinos, audiencia (TA2a–TA2c)",
    dependencies=[Depends(VER)],
)
def ver_transmision(codigo: str, db: Session = Depends(obtener_db)) -> Objeto:
    return transmision.vista_panel(db, comun.rifa_por_codigo(db, codigo))


class CuerpoPrueba(BaseModel):
    items: dict[str, bool]
    notas: str | None = Field(None, max_length=500)


@panel.put("/transmisiones/{codigo}/prueba", summary="Guardar la prueba en el canal alterno (TA2c)")
def guardar_prueba(
    codigo: str, cuerpo: CuerpoPrueba, u: Usuario = Depends(TRANSMISION), db: Session = Depends(obtener_db)
) -> Objeto:
    return transmision.guardar_prueba(db, codigo, cuerpo.items, cuerpo.notas, u)


@panel.post("/transmisiones/{codigo}/senales", summary="Crear las señales de video, principal y alterna (TA2c)")
def crear_senales(codigo: str, u: Usuario = Depends(TRANSMISION), db: Session = Depends(obtener_db)) -> Objeto:
    return senales.crear(db, codigo, u)


class ClaveSenal(BaseModel):
    servidor: str
    clave: str


class ClavesSenales(BaseModel):
    principal: ClaveSenal
    alterna: ClaveSenal


@panel.post(
    "/transmisiones/{codigo}/claves",
    response_model=ClavesSenales,
    summary="Ver el servidor y la clave de cada señal, para el programa que transmite. Queda en la bitácora (TA2c)",
)
def ver_claves(
    codigo: str, response: Response, u: Usuario = Depends(TRANSMISION), db: Session = Depends(obtener_db)
) -> Objeto:
    response.headers["Cache-Control"] = "no-store"
    return senales.claves(db, codigo, u)


@panel.post("/transmisiones/{codigo}/inicio", summary="Salir al aire (también sale sola a su hora)")
def iniciar(codigo: str, u: Usuario = Depends(TRANSMISION), db: Session = Depends(obtener_db)) -> Objeto:
    return transmision.iniciar(db, codigo, u)


class CuerpoSenal(BaseModel):
    hacia: Literal["principal", "alterna"]


@panel.post("/transmisiones/{codigo}/senal", summary="Pasar a la señal alterna o volver a la principal (TA2a, TA2b)")
def cambiar_senal(
    codigo: str, cuerpo: CuerpoSenal, u: Usuario = Depends(TRANSMISION), db: Session = Depends(obtener_db)
) -> Objeto:
    return transmision.cambiar_senal(db, codigo, cuerpo.hacia, u)


class CuerpoAviso(BaseModel):
    aviso: str | None = Field(None, description="Clave de la lista fija de avisos (o null para quitarlo)")


@panel.post("/transmisiones/{codigo}/aviso", summary="Mostrar un aviso en pantalla, de una lista fija (TA2a)")
def aviso(
    codigo: str, cuerpo: CuerpoAviso, u: Usuario = Depends(TRANSMISION), db: Session = Depends(obtener_db)
) -> Objeto:
    return transmision.mostrar_aviso(db, codigo, cuerpo.aviso, u)


@panel.post("/transmisiones/{codigo}/fin", summary="Terminar la transmisión y guardar la grabación")
def finalizar(codigo: str, u: Usuario = Depends(TRANSMISION), db: Session = Depends(obtener_db)) -> Objeto:
    return transmision.finalizar(db, codigo, u)


# ============================================================== panel: cola de sellado (TA3)


def _lote_corto(db: Session, lote: Lote) -> Objeto:
    ancla = sellado.ancla_de(db, lote.id)
    return {
        "codigo": lote.codigo,
        "desde": comun.iso(lote.desde),
        "hasta": comun.iso(lote.hasta),
        "cantidad": lote.cantidad,
        "estado": lote.estado,
        "adaptador": lote.adaptador,
        "intentos": lote.intentos,
        "proximo_intento": comun.iso(lote.proximo_intento_en),
        "error": lote.ultimo_error,
        "ancla": {
            "cadena": ancla.cadena,
            "estado": ancla.estado,
            "bloque": ancla.altura_block,
            "id_anchor": ancla.id_anchor,
            "calendarios": ancla.calendarios,
            "proxima_revision": comun.iso(ancla.proxima_revision_en),
        }
        if ancla
        else None,
    }


@panel.get("/lotes", summary="Cola de sellado: lotes, fallas y reintentos (TA3a)", dependencies=[Depends(VER)])
def lotes(
    estado: str | None = Query(None), limite: int = Query(50, ge=1, le=200), db: Session = Depends(obtener_db)
) -> Objeto:
    q = select(Lote).order_by(Lote.id.desc()).limit(limite)
    if estado:
        q = q.where(Lote.estado == estado)
    conteo = dict(db.execute(select(Lote.estado, func.count()).group_by(Lote.estado)).all())
    pendientes = db.scalar(select(func.count()).select_from(Huella).where(Huella.lote_id.is_(None))) or 0
    sellador = adaptadores.sellador()
    return {
        "sellador": {"nombre": sellador.nombre, "cadena": sellador.cadena, "ensayo": not sellador.es_real},
        "lotes_por_estado": conteo,
        "huellas_sin_lote": pendientes,
        "con_falla": conteo.get("falla", 0) + conteo.get("revision", 0),
        "lotes": [_lote_corto(db, lo) for lo in db.scalars(q)],
        "espera_entre_intentos_minutos": comun.parametro(db, "sello_reintentos_minutos"),
        "aviso_horas": comun.parametro(db, "sello_horas_aviso_demora"),
    }


@panel.get(
    "/lotes/{codigo}", summary="Detalle del lote: raíz, intentos y boletos (TA3a, TA3b)", dependencies=[Depends(VER)]
)
def lote(codigo: str, db: Session = Depends(obtener_db)) -> Objeto:
    lo = sellado.lote_por_codigo(db, codigo)
    huellas = list(db.scalars(select(Huella).where(Huella.lote_id == lo.id).order_by(Huella.indice)))
    intentos = list(db.scalars(select(IntentoLote).where(IntentoLote.lote_id == lo.id).order_by(IntentoLote.numero)))
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_({h.rifa_id for h in huellas if h.rifa_id})))}
    return {
        **_lote_corto(db, lo),
        "raiz": lo.raiz,
        "raiz_grupos": comun.en_grupos(lo.raiz),
        "huellas": [
            {
                "tipo": h.tipo,
                "referencia": codigo_publico(h.referencia),
                "rifa": rifas[h.rifa_id].nombre_premio if h.rifa_id in rifas else None,
                "numero": h.contenido.get("numero"),
                "huella": h.huella,
            }
            for h in huellas[:500]
        ],
        "intentos_detalle": [
            {"intento": i.numero, "en": comun.iso(i.en), "resultado": i.resultado, "error": i.error} for i in intentos
        ],
        "boletos_validos": "Son válidos: sus huellas ya están guardadas; solo falta el sello público.",
    }


@panel.post("/lotes/{codigo}/reintento", summary="Reintentar ahora un lote con falla (TA3b)")
def reintentar(codigo: str, u: Usuario = Depends(SELLOS), db: Session = Depends(obtener_db)) -> Objeto:
    return _lote_corto(db, sellado.reintentar(db, codigo, u))


@panel.post("/lotes/{codigo}/revision", summary="Marcar un lote para revisión de una persona (TA3b)")
def revision_lote(codigo: str, u: Usuario = Depends(SELLOS), db: Session = Depends(obtener_db)) -> Objeto:
    return _lote_corto(db, sellado.marcar_revision(db, codigo, u))


# ============================================================== autoridad, solo lectura (TA4)


@panel.get(
    "/autoridad/sorteos/{codigo}/comprobacion",
    summary="Comprobar ahora un sorteo: prueba, ganador y lista (TA4a)",
    dependencies=[Depends(VER)],
)
def comprobar_sorteo(codigo: str, intento: int | None = Query(None, ge=1), db: Session = Depends(obtener_db)) -> Objeto:
    return publico.comprobar_sorteo(db, codigo, intento)


@panel.get(
    "/autoridad/boletos",
    summary="Boletos sellados, por páginas (§7.1.7, TA4b)",
    description="Muestra el sello guardado. Para comprobar uno de verdad: `/autoridad/boletos/{codigo}`.",
    dependencies=[Depends(VER)],
)
def boletos_sellados(
    q: str | None = Query(None, max_length=80, description="Código, número o huella del boleto"),
    rifa: str | None = Query(None, description="RF-…"),
    estado: Literal["pendiente", "sellando", "sellado", "demorado"] | None = None,
    pagina: int = Query(1, ge=1),
    por_pagina: int | None = Query(None, ge=1, le=100, description="Por omisión, 20"),
    limite: int | None = Query(None, ge=1, le=500, description="El de antes: una sola página de este tamaño"),
    db: Session = Depends(obtener_db),
) -> Objeto:
    pag = Paginacion(pagina, por_pagina or limite or 20)
    rifa_id = comun.rifa_por_codigo(db, rifa).id if rifa else None
    return sellado.listar_boletos(db, pag, q=q, rifa_id=rifa_id, estado=estado)


@panel.get(
    "/autoridad/boletos/{codigo}",
    summary="Registro en cadena de bloques de un boleto (§15.2.11) y comprobación en el momento (TA4b)",
    dependencies=[Depends(VER)],
)
def boleto_sellado(codigo: str, db: Session = Depends(obtener_db)) -> Objeto:
    return verificador.comprobar_boleto(db, codigo)


@panel.get(
    "/autoridad/boletos-blockchain.csv",
    summary="Exportar la tabla de §15.2.11 (boletos en blockchain)",
    dependencies=[Depends(requiere_permiso("transparencia.ver", "fiscalizacion.exportar", lectura=True))],
)
def exportar_15_2_11(rifa: str | None = Query(None), db: Session = Depends(obtener_db)) -> Response:
    q = select(Huella).where(Huella.tipo == TipoHuella.BOLETO).order_by(Huella.calculada_en)
    if rifa:
        q = q.where(Huella.rifa_id == comun.rifa_por_codigo(db, rifa).id)
    columnas = [
        "id",
        "id_blockchain",
        "fecha_firma_blockchain",
        "registro_anchor",
        "id_anchor",
        "estado_anchor",
        "ruta_pdf",
        "hash_pdf",
        "altura_block",
        "ruta_ots",
        "hash_ots",
        "firma",
        "created_at",
        "updated_at",
    ]
    filas = [verificador.fila_15_2_11(db, h) for h in db.scalars(q)]
    return _archivo(
        archivos.a_csv([Campo(c, c) for c in columnas], filas),
        archivos.nombre("boletos-sellados", rifa, reloj.hoy_bogota(), ext="csv"),
        archivos.CSV,
    )


@panel.get("/autoridad/transmisiones", summary="Transmisiones (TA4c)", dependencies=[Depends(VER)])
def transmisiones(db: Session = Depends(obtener_db)) -> list[Objeto]:
    return publico.transmisiones_autoridad(db)


@panel.get(
    "/autoridad/transmisiones/{codigo}",
    summary="Reporte de una transmisión: grabación, audiencia, fallas (TA4c)",
    dependencies=[Depends(VER)],
)
def reporte_transmision(
    codigo: str, intento: int | None = Query(None, ge=1), db: Session = Depends(obtener_db)
) -> Objeto:
    return publico.reporte_transmision(db, codigo, intento)


# ============================================================== ensayo


class CuerpoSimular(BaseModel):
    pieza: Literal["sello", "gna", "senal"]
    falla: Literal["sin_respuesta", "caida", "vuelve"] = "sin_respuesta"
    veces: int = Field(1, ge=1, le=10, description="Sello: cuántos envíos fallan")
    rifa: str | None = Field(None, description="Señal: rifa del sorteo")
    senal: Literal["principal", "alterna"] = "principal"


@panel.post(
    "/ensayo/simular",
    summary="Solo ensayo: provocar fallas de los simulados (TA1e, TA2b, TA3b, TC1d, TC4d, TR3b)",
)
def simular(
    cuerpo: CuerpoSimular,
    u: Usuario = Depends(requiere_permiso("ensayo.herramientas")),
    db: Session = Depends(obtener_db),
) -> Objeto:
    if obtener_settings().es_produccion:
        raise ErrorClover("SOLO_ENSAYO", "Esto solo existe en ensayo.", 403)
    if cuerpo.pieza == "sello":
        s = adaptadores.sellador()
        if not hasattr(s, "fallar"):
            raise ErrorClover("SOLO_SIMULADO", "El sellador real no se puede hacer fallar.", 409)
        s.fallar(cuerpo.veces)
        return {"ok": True, "detalle": f"Los próximos {cuerpo.veces} envíos de lotes fallarán."}
    if cuerpo.pieza == "gna":
        g = adaptadores.generador()
        if not hasattr(g, "silenciar_proxima"):
            raise ErrorClover("SOLO_SIMULADO", "El generador real no se puede hacer fallar.", 409)
        g.silenciar_proxima()
        return {"ok": True, "detalle": "La próxima solicitud de número no tendrá respuesta hasta que se reenvíe."}
    if not cuerpo.rifa:
        raise ErrorClover("RIFA_REQUERIDA", "Indica la rifa del sorteo.", 422)
    rifa_, _s, tx = transmision._exigir(db, cuerpo.rifa)
    transmision.reportar_senal(db, tx, cuerpo.senal, "ok" if cuerpo.falla == "vuelve" else "caida", u)
    db.commit()
    return {"ok": True, "detalle": f"Señal {cuerpo.senal}: {cuerpo.falla}.", "rifa": rifa_.codigo}


def boleto_por_id(db: Session, boleto_id: uuid.UUID) -> Boleto | None:
    return db.get(Boleto, boleto_id)
