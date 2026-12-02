"""Rutas del catálogo: entorno (banda de ensayo), parámetros con su fuente, loterías y herramientas de
ensayo (reloj y buzón simulado)."""

from datetime import date, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.db import obtener_db
from app.core.dinero import formato_pb
from app.core.errores import NoEncontrado
from app.modulos.acceso.dependencias import requiere_permiso
from app.modulos.acceso.modelos import MensajeSimulado, Usuario
from app.modulos.acceso.servicio import normalizar_destino
from app.modulos.catalogo import servicio

router = APIRouter()

TEXTO_BANDA = "Entorno de ensayo · Ninguna compra es real"
VERSION = "0.1.0"


class Banda(BaseModel):
    visible: bool
    texto: str | None


class InfoEntorno(BaseModel):
    entorno: str
    es_ensayo: bool
    banda: Banda
    modo_operador: str
    hora_servidor: datetime
    reloj_desplazado: bool
    version: str
    ingreso_celular: bool = Field(
        default=True, description="false cuando no hay SMS (piloto con correo real): esconder el ingreso por celular"
    )


@router.get("/salud", tags=["Plataforma"], summary="Comprobación de vida")
def salud() -> dict[str, str]:
    return {"estado": "ok"}


@router.get(
    "/entorno",
    response_model=InfoEntorno,
    tags=["Plataforma"],
    summary="Entorno actual: los clientes pintan la banda de ensayo con esto",
)
def entorno() -> InfoEntorno:
    s = obtener_settings()
    visible = not s.es_produccion
    return InfoEntorno(
        entorno=s.entorno.value,
        es_ensayo=visible,
        banda=Banda(visible=visible, texto=TEXTO_BANDA if visible else None),
        modo_operador=s.modo_operador.value,
        hora_servidor=reloj.ahora_bogota(),
        reloj_desplazado=reloj.desplazamiento() != timedelta(0),
        version=VERSION,
        ingreso_celular=s.ingreso_celular,
    )


class ParametroSalida(BaseModel):
    clave: str
    valor: Any
    unidad: str
    texto: str | None = Field(description="El valor como se muestra («14 %»), cuando aplica")
    fuente: str = Field(description="«ley» o «supuesto»")
    referencia: str
    descripcion: str


class TamanoSalida(BaseModel):
    cantidad: int = Field(description="Boletos de la rifa (potencia de 10)")
    cifras: int = Field(description="Cifras del número de boleto y del número ganador")
    ancho_numero: int = Field(description="Ancho con que se muestran los números (ceros a la izquierda)")
    primer_numero: str
    ultimo_numero: str
    regla: dict[str, Any] = Field(description="Partes del resultado que forman el ganador, de la más significativa")
    regla_texto: str
    estado: str = Field(description="«habilitado» o «por_validar»")
    disponible_para_crear: bool = Field(description="Si en este entorno se pueden crear rifas de este tamaño")
    fuente: str
    referencia: str
    descripcion: str


class ParametrosSalida(BaseModel):
    parametros: list[ParametroSalida]
    tamanos_rifa: list[TamanoSalida]


def _tamanos(db: Session) -> list[TamanoSalida]:
    params = servicio.parametros(db)
    disponibles = {t.cantidad for t in servicio.tamanos_disponibles(db)}
    return [
        TamanoSalida(
            cantidad=t.cantidad,
            cifras=t.cifras,
            ancho_numero=max(t.cifras, params.ancho_minimo_numero),
            primer_numero=servicio.formato_numero(params, t.cantidad, 0),
            ultimo_numero=servicio.formato_numero(params, t.cantidad, t.cantidad - 1),
            regla=t.regla,
            regla_texto=servicio.descripcion_regla(t.regla),
            estado=t.estado,
            disponible_para_crear=t.cantidad in disponibles,
            fuente=t.fuente,
            referencia=t.referencia,
            descripcion=t.descripcion,
        )
        for t in servicio.tamanos(db)
    ]


@router.get(
    "/parametros",
    response_model=ParametrosSalida,
    tags=["Plataforma"],
    summary="Porcentajes, límites legales, supuestos y catálogo de tamaños, con su fuente "
    "(para que las pantallas no los repitan)",
)
def parametros(db: Session = Depends(obtener_db)) -> ParametrosSalida:
    return ParametrosSalida(
        parametros=[
            ParametroSalida(
                clave=p.clave,
                valor=p.valor,
                unidad=p.unidad,
                texto=formato_pb(p.valor) if p.unidad == "pb" else None,
                fuente=p.fuente,
                referencia=p.referencia,
                descripcion=p.descripcion,
            )
            for p in servicio.listar_parametros(db)
        ],
        tamanos_rifa=_tamanos(db),
    )


@router.get(
    "/tamanos-rifa",
    response_model=list[TamanoSalida],
    tags=["Catálogo"],
    summary="Catálogo de tamaños de rifa con su regla de sorteo y estado (R8)",
)
def tamanos_rifa(db: Session = Depends(obtener_db)) -> list[TamanoSalida]:
    return _tamanos(db)


class LoteriaSalida(BaseModel):
    codigo: str
    nombre: str
    dia_semana: int
    dia: str
    hora_sorteo: str
    primera_fecha_posible: date


_DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"]


@router.get(
    "/loterias",
    response_model=list[LoteriaSalida],
    tags=["Catálogo"],
    summary="Loterías habilitadas y su primera fecha posible (R9)",
)
def loterias(db: Session = Depends(obtener_db)) -> list[LoteriaSalida]:
    salida = []
    for lot in servicio.listar_loterias(db):
        fechas = servicio.fechas_validas(db, lot.codigo)
        salida.append(
            LoteriaSalida(
                codigo=lot.codigo,
                nombre=lot.nombre,
                dia_semana=lot.dia_semana,
                dia=_DIAS[lot.dia_semana],
                hora_sorteo=lot.hora_sorteo.strftime("%H:%M"),
                primera_fecha_posible=fechas[0].fecha,
            )
        )
    return salida


class FechaSalida(BaseModel):
    fecha: date
    sorteo_en: datetime
    cierre_ventas_en: datetime


@router.get(
    "/loterias/{codigo}/fechas",
    response_model=list[FechaSalida],
    tags=["Catálogo"],
    summary="Fechas válidas de sorteo: solo días de esa lotería y a más de 30 días (calendario de R9)",
)
def fechas(
    codigo: str,
    desde: date | None = None,
    hasta: date | None = None,
    db: Session = Depends(obtener_db),
) -> list[FechaSalida]:
    return [
        FechaSalida(
            fecha=f.fecha,
            sorteo_en=f.sorteo_en.astimezone(reloj.ZONA_NEGOCIO),
            cierre_ventas_en=f.cierre_ventas_en.astimezone(reloj.ZONA_NEGOCIO),
        )
        for f in servicio.fechas_validas(db, codigo, desde, hasta)
    ]


@router.get(
    "/categorias",
    response_model=list[str],
    tags=["Catálogo"],
    summary="Nombres de las categorías usables (forma de la primera ronda; ver /categorias/catalogo)",
)
def categorias(db: Session = Depends(obtener_db)) -> list[str]:
    return [c.nombre for c in servicio.categorias(db)]


class CategoriaSalida(BaseModel):
    codigo: str = Field(description="Código estable («computadores-y-tecnologia»)")
    nombre: str = Field(description="Nombre que elige el rifador en R7")
    grupo: str = Field(description="Código del grupo para los chips de C1 («tecnologia»)")
    grupo_nombre: str = Field(description="Nombre del grupo («Tecnología»)")
    orden: int
    estado: str = Field(description="«habilitada» o «por_validar»")
    disponible_para_crear: bool
    fuente: str
    referencia: str


class GrupoSalida(BaseModel):
    codigo: str
    nombre: str
    categorias: list[str] = Field(description="Códigos de las categorías del grupo")


class CatalogoCategorias(BaseModel):
    categorias: list[CategoriaSalida]
    grupos: list[GrupoSalida]


@router.get(
    "/categorias/catalogo",
    response_model=CatalogoCategorias,
    tags=["Catálogo"],
    summary="Lista única de categorías con su código, su grupo para compradores y su estado (C1, R7, A11)",
)
def catalogo_categorias(db: Session = Depends(obtener_db)) -> CatalogoCategorias:
    usables = {c.codigo for c in servicio.categorias(db)}
    todas = servicio.categorias(db, solo_usables=False)
    grupos: dict[str, GrupoSalida] = {}
    for c in todas:
        g = grupos.setdefault(c.grupo, GrupoSalida(codigo=c.grupo, nombre=c.grupo_nombre, categorias=[]))
        g.categorias.append(c.codigo)
    return CatalogoCategorias(
        categorias=[
            CategoriaSalida(
                codigo=c.codigo,
                nombre=c.nombre,
                grupo=c.grupo,
                grupo_nombre=c.grupo_nombre,
                orden=c.orden,
                estado=c.estado,
                disponible_para_crear=c.codigo in usables,
                fuente=c.fuente,
                referencia=c.referencia,
            )
            for c in todas
        ],
        grupos=list(grupos.values()),
    )


class FestivoSalida(BaseModel):
    fecha: date
    nombre: str


@router.get(
    "/calendario/festivos",
    response_model=list[FestivoSalida],
    tags=["Catálogo"],
    summary="Festivos de Colombia para contar días hábiles (A5, A7, R4)",
)
def festivos(anio: int = Query(..., ge=2020, le=2100), db: Session = Depends(obtener_db)) -> list[FestivoSalida]:
    from app.modulos.catalogo.modelos import Festivo

    filas = db.scalars(
        select(Festivo)
        .where(Festivo.fecha >= date(anio, 1, 1), Festivo.fecha <= date(anio, 12, 31))
        .order_by(Festivo.fecha)
    )
    return [FestivoSalida(fecha=f.fecha, nombre=f.nombre) for f in filas]


# ---- Herramientas de ensayo -----------------------------------------------------------------------


def _solo_ensayo() -> None:
    if not obtener_settings().permite_herramientas_de_ensayo:
        raise NoEncontrado()


class Reloj(BaseModel):
    hora_real: datetime
    hora_sistema: datetime
    desplazamiento_segundos: int


class AjusteReloj(BaseModel):
    adelantar_hasta: datetime | None = Field(default=None, description="Instante al que se lleva el reloj")
    reiniciar: bool = Field(default=False, description="true: vuelve a la hora real")


def _reloj() -> Reloj:
    delta = reloj.desplazamiento()
    return Reloj(
        hora_real=(reloj.ahora() - delta).astimezone(reloj.ZONA_NEGOCIO),
        hora_sistema=reloj.ahora_bogota(),
        desplazamiento_segundos=int(delta.total_seconds()),
    )


@router.get(
    "/ensayo/reloj",
    response_model=Reloj,
    tags=["Ensayo"],
    dependencies=[Depends(_solo_ensayo)],
    summary="Hora del sistema en ensayo",
)
def ver_reloj() -> Reloj:
    return _reloj()


@router.put(
    "/ensayo/reloj",
    response_model=Reloj,
    tags=["Ensayo"],
    dependencies=[Depends(_solo_ensayo)],
    summary="Adelantar el reloj de ensayo (solo administradores)",
)
def ajustar_reloj(
    cuerpo: AjusteReloj, admin: Usuario = Depends(requiere_permiso("ensayo.reloj")), db: Session = Depends(obtener_db)
) -> Reloj:
    if cuerpo.reiniciar or cuerpo.adelantar_hasta is None:
        servicio.fijar_reloj(db, timedelta(0), admin)
    else:
        objetivo = cuerpo.adelantar_hasta
        if objetivo.tzinfo is None:
            objetivo = objetivo.replace(tzinfo=reloj.ZONA_NEGOCIO)
        real = reloj.ahora() - reloj.desplazamiento()
        servicio.fijar_reloj(db, max(objetivo - real, timedelta(0)), admin)
    return _reloj()


class MensajeBuzon(BaseModel):
    canal: str
    destino: str
    asunto: str
    cuerpo: str
    creado_en: datetime


@router.get(
    "/ensayo/buzon",
    response_model=list[MensajeBuzon],
    tags=["Ensayo"],
    dependencies=[Depends(_solo_ensayo)],
    summary="Buzón simulado: aquí llegan los códigos de acceso en local y ensayo",
)
def buzon(
    destino: str = Query(..., description="Correo o celular"),
    canal: str = Query("correo"),
    db: Session = Depends(obtener_db),
) -> list[MensajeBuzon]:
    if obtener_settings().ensayo_en_internet:
        # Con la API en internet el buzón no existe (segunda barrera; la primera es el middleware de main.py).
        raise NoEncontrado()
    destino_n = normalizar_destino(canal, destino)
    filas = db.scalars(
        select(MensajeSimulado)
        .where(MensajeSimulado.destino == destino_n)
        .order_by(MensajeSimulado.creado_en.desc())
        .limit(10)
    )
    return [
        MensajeBuzon(canal=m.canal, destino=m.destino, asunto=m.asunto, cuerpo=m.cuerpo, creado_en=m.creado_en)
        for m in filas
    ]
