"""Rutas públicas del catálogo para compradores (C1 a C3), sin sesión.

Se movieron aquí desde `rifas/rutas.py` en la segunda ronda (mismas rutas, mismos campos y más campos
aditivos). Los esquemas de salida extienden los de `rifas/esquemas.py` con los mismos nombres, para que el
contrato (OpenAPI) y los tipos generados de las apps no cambien de nombre.
"""

from datetime import date, datetime
from functools import lru_cache
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores
from app.core.config import obtener_settings
from app.core.db import obtener_db
from app.core.errores import ErrorClover
from app.core.idiomas import ESPANOL, nombre
from app.core.memoria import Memoria
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import idioma_pedido, usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.jugadores import lugar as lugar_persona
from app.modulos.rifas import buscador, busqueda, catalogo_publico
from app.modulos.rifas import esquemas as base
from app.modulos.rifas.esquemas import GarantiasSalida
from app.modulos.rifas.esquemas_premios import QUIEN_PAGA, PremioBreve, PremioPublico
from app.modulos.rifas.modelos import EstadoRifa, Rifa

router = APIRouter(tags=["Rifas · compradores"])


# ---- Esquemas (extienden los de la primera ronda) ------------------------------------------------------


class RifadorTarjeta(base.RifadorTarjeta):
    id: str | None = Field(default=None, description="Código público y estable del rifador («US-100214»)")


class TarjetaRifa(base.TarjetaRifa):
    """C1 · Tarjeta de rifa (con lo que antes obligaba a pedir la ficha de cada tarjeta)."""

    rifador: RifadorTarjeta
    valor_premio: int | None = None
    cierre_ventas_en: datetime | None = Field(default=None, description="Cierre de ventas (ISO)")
    reservados: int = 0
    estado: str = "en_venta"
    rifador_id: str | None = Field(default=None, description="Código público del rifador («US-100214»)")
    categoria_codigo: str | None = Field(default=None, description="Código de la lista única de categorías")
    grupo: str | None = Field(default=None, description="Grupo de la categoría (chip de C1), p. ej. «tecnologia»")
    grupo_nombre: str | None = None
    compra_minima: int = Field(default=1, description="Boletos por compra como mínimo. 1: sin mínimo")
    pago_minimo: int | None = Field(default=None, description="Lo que cuesta la compra mínima, en pesos")
    lugar: base.LugarSalida
    puede_comprar_aqui: bool | None = Field(
        default=None, description="Si se vende donde está la persona. null: no sabemos dónde está"
    )
    es_combo: bool = Field(default=False, description="Varios premios para la misma persona")
    premios: list[PremioBreve] = Field(default_factory=list, description="Solo en un combo")


class OcultoSalida(base.BaseModel):
    motivo: Literal["pausa", "autoexclusion"]
    hasta: str | None = Field(description="Vacío: sin fecha")
    titulo: str
    texto: str


class CatalogoSalida(Pagina[TarjetaRifa]):
    """Página uniforme de tarjetas, más el texto de la fila de resultados."""

    texto: str = Field(description="«3 rifas en venta»")
    tu_lugar: base.LugarPersonaSalida = Field(description="El lugar con que se armó la lista")
    oculto: OcultoSalida | None = Field(
        default=None, description="La persona está en pausa o con autoexclusión: la lista sale vacía a propósito"
    )
    fuera_de_tu_lugar: int = Field(description="Rifas con estos filtros que no se venden ahí (se ven con todas=true)")


class RifadorHallado(base.BaseModel):
    codigo: str = Field(description="Código público del rifador («US-100214»)")
    nombre: str
    alias: str | None = Field(description="Vacío si no eligió uno")
    ciudad: str | None
    verificado: bool
    foto_url: str | None
    rifas_en_venta: int = Field(description="0: hoy no tiene rifas, pero se le puede seguir")
    lo_sigo: bool


class RifaHallada(base.BaseModel):
    codigo: str
    nombre: str | None
    categoria: str | None
    grupo: str | None = Field(description="Código del grupo: con él se pone el dibujo si no hay foto")
    es_combo: bool
    portada_url: str | None
    rifador: RifadorTarjeta
    precio: int | None
    moneda: str
    fecha_sorteo: datetime | None
    loteria: str | None = Field(description="El nombre de la lotería con que juega")
    lugar: str = Field(description="Dónde se vende")
    puede_comprar_aqui: bool | None
    estado: str = Field(description="Solo al buscar un código sale una que ya no está en venta")
    estado_texto: str


class Parecidas(base.BaseModel):
    son: Literal["parecidas", "otras"] = Field(
        description="otras: nada se parece; van las del sorteo más cercano y no se les dice parecidas"
    )
    rifas: list[RifaHallada]
    rifadores: list[RifadorHallado]


class BusquedaSalida(base.BaseModel):
    """Los totales de las dos listas van siempre, también con `solo`."""

    palabras: list[str] = Field(description="Lo que se resalta en cada resultado, sin tildes y en minúsculas")
    corregido: str | None = Field(description="Lo que de verdad se buscó: «labadora» → «lavadora»")
    rifadores: Pagina[RifadorHallado]
    rifas: Pagina[RifaHallada]
    parecidas: Parecidas | None = Field(description="Solo cuando no hay rifas con lo buscado")
    tu_lugar: base.LugarPersonaSalida
    oculto: OcultoSalida | None


class RifadorFicha(base.RifadorFicha):
    id: str | None = Field(default=None, description="Código público y estable del rifador («US-100214»)")


class GastosPublicos(base.BaseModel):
    """«Gastos e impuestos»: quién los paga y cuánto es el impuesto."""

    quien_paga: QUIEN_PAGA
    texto: str
    impuesto: int


class FichaSalida(base.FichaSalida):
    """C2 · Ficha de la rifa."""

    es_combo: bool = Field(default=False, description="Varios premios para la misma persona")
    premios: list[PremioPublico] = Field(default_factory=list, description="Uno por uno; el primero es la portada")
    suma_texto: str | None = Field(default=None, description="En un combo: «3 premios por $ 220.000.000»")
    quien_gana_texto: str | None = Field(default=None, description="En un combo: «Una persona gana los 3»")
    gastos: GastosPublicos | None = Field(default=None, description="Si la rifa dice quién paga los gastos")
    rifador: RifadorFicha
    rifador_id: str | None = Field(default=None, description="Código público del rifador («US-100214»)")
    ancho_numero: int | None = Field(default=None, description="Cifras con que se muestra un número: 0427 → 4")
    usa_serie: bool = Field(default=False, description="La regla del tamaño usa la serie del premio mayor")
    cifras_ganadoras: int | None = Field(default=None, description="Cifras del resultado que cuentan para ganar")
    preguntas: int = Field(default=0, description="Preguntas visibles de la rifa (C20; 0 sin la capa social)")
    categoria_codigo: str | None = None
    grupo: str | None = None
    compra_minima: int = Field(default=1, description="Boletos por compra como mínimo. 1: sin mínimo")
    compra_minima_vigente: int = Field(
        default=1, description="El mínimo que se exige ahora: 1 si quedan menos boletos que `compra_minima`"
    )
    pago_minimo: int | None = Field(default=None, description="Lo que cuesta la compra mínima, en pesos")
    lugar: base.LugarSalida
    puede_comprar_aqui: bool | None = Field(
        default=None, description="Si se vende donde está la persona. null: no sabemos dónde está"
    )
    tu_lugar: base.LugarPersonaSalida
    oculto: OcultoSalida | None = Field(
        default=None,
        description="En pausa (o con autoexclusión y un boleto de esta rifa) se puede leer, pero no comprar. Con "
        "autoexclusión y sin boleto: 403 RIFAS_OCULTAS",
    )


# ---- Rutas --------------------------------------------------------------------------------------------


MUNICIPIO = Query(
    None, max_length=5, description="Dónde está quien mira: código DANE del municipio (por omisión, el de su registro)"
)
DEPARTAMENTO = Query(None, max_length=2, description="Si no se sabe el municipio: código DANE del departamento")


def _en_idioma(dato: dict[str, Any], idioma: str) -> dict[str, Any]:
    """Los nombres de catálogo de una tarjeta o una ficha y de sus premios. Los códigos no cambian."""
    if idioma == ESPANOL:
        return dato
    salida = {k: nombre(v, idioma) if k in ("categoria", "grupo_nombre") and v else v for k, v in dato.items()}
    if salida.get("premios"):
        salida["premios"] = [_en_idioma(p, idioma) if isinstance(p, dict) else p for p in salida["premios"]]
    return salida


def _lista(valor: str | None) -> list[str]:
    return [v.strip() for v in (valor or "").split(",") if v.strip()]


@lru_cache
def _para_visitantes() -> Memoria[dict[str, Any]]:
    """La misma lista para quienes miran sin cuenta con los mismos filtros, por unos segundos."""
    return Memoria(maximo=300, segundos=obtener_settings().catalogo_segundos)


@router.get("/rifas", response_model=CatalogoSalida, summary="Rifas en venta, con filtros (C1)")
def catalogo(
    categoria: str | None = Query(None, max_length=60, description="Nombre exacto de UNA categoría"),
    categorias: str | None = Query(
        None, max_length=600, description="Varias categorías (códigos o nombres) separadas por comas"
    ),
    grupo: str | None = Query(None, max_length=60, description="Código de grupo de /categorias/catalogo"),
    combos: bool | None = Query(None, description="true: solo combos. false: solo rifas de un premio"),
    sin_compra_minima: bool = Query(False, description="true: solo las que se compran desde 1 boleto"),
    precio_min: int | None = Query(None, ge=0),
    precio_max: int | None = Query(None, ge=0),
    sorteo_desde: date | None = None,
    sorteo_hasta: date | None = None,
    cantidad: int | None = Query(None, ge=1, description="Cantidad exacta de boletos"),
    cantidad_min: int | None = Query(None, ge=1, description="Tramo: desde esta cantidad de boletos"),
    cantidad_max: int | None = Query(None, ge=1, description="Tramo: hasta esta cantidad de boletos"),
    loteria: str | None = Query(None, max_length=32),
    q: str | None = Query(
        None, max_length=80, description="Premio, rifador, ciudad, lotería, categoría o código. Sin tildes también"
    ),
    orden: Literal["sorteo_cercano", "precio", "recientes", "mas_vendidas", "recomendadas", "cercania"] = Query(
        "sorteo_cercano",
        description="recomendadas: primero tus intereses (con sesión), luego el sorteo más cercano. cercania: primero "
        "las de tu municipio, luego las de tu departamento y luego las de todo el país",
    ),
    municipio: str | None = MUNICIPIO,
    departamento: str | None = DEPARTAMENTO,
    todas: bool = Query(
        False, description="Incluye también las que no se venden donde está la persona (puede_comprar_aqui=false)"
    ),
    pais: str | None = Query(
        None,
        pattern="^[A-Za-z]{2}$",
        description="Las rifas de otro país (ISO), cada una en su moneda. Se ven, pero no se compran desde aquí",
    ),
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario | None = Depends(usuario_opcional),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    filtros: dict[str, Any] = {
        "categoria": categoria,
        "precio_min": precio_min,
        "precio_max": precio_max,
        "sorteo_desde": sorteo_desde,
        "sorteo_hasta": sorteo_hasta,
        "cantidad": cantidad,
        "loteria": loteria,
        "q": q,
        "orden": orden,
        "categorias": _lista(categorias),
        "grupo": grupo,
        "combos": combos,
        "sin_compra_minima": sin_compra_minima,
        "cantidad_min": cantidad_min,
        "cantidad_max": cantidad_max,
        "todas": todas,
        "pais": pais,
    }

    def listar() -> dict[str, Any]:
        persona = lugar_persona.de_consulta(db, usuario, municipio, departamento)
        return catalogo_publico.listar(db, **filtros, pag=pag, usuario=usuario, persona=persona)

    if usuario is None and obtener_settings().catalogo_segundos:
        clave = (*(tuple(v) if isinstance(v, list) else v for v in filtros.values()), municipio, departamento)
        salida = _para_visitantes().dar((*clave, pag.pagina, pag.por_pagina), listar)
    else:
        salida = listar()
    return {**salida, "items": [_en_idioma(t, idioma) for t in salida["items"]]}


@router.get("/buscar", response_model=BusquedaSalida, summary="Buscar rifadores y rifas mientras se escribe (C1)")
def buscar(
    q: str = Query(max_length=80, description="Premio, rifador, alias, ciudad, lotería, categoría o código"),
    solo: Literal["rifas", "rifadores"] | None = Query(None, description="Para seguir bajando por una de las dos"),
    exacto: bool = Query(False, description="true: tal como está escrito, sin arreglar una letra mal"),
    municipio: str | None = MUNICIPIO,
    departamento: str | None = DEPARTAMENTO,
    pais: str | None = Query(None, pattern="^[A-Za-z]{2}$"),
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario | None = Depends(usuario_opcional),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    def hacer() -> dict[str, Any]:
        persona = lugar_persona.de_consulta(db, usuario, municipio, departamento)
        return buscador.buscar(db, q, persona, pag, usuario, solo, exacto, pais)

    if usuario is None and obtener_settings().catalogo_segundos:
        clave = ("buscar", busqueda.sencillo(q), solo, exacto, municipio, departamento, pais)
        salida = _para_visitantes().dar((*clave, pag.pagina, pag.por_pagina), hacer)
    else:
        salida = hacer()
    salida = {
        **salida,
        "rifas": {**salida["rifas"], "items": [_en_idioma(r, idioma) for r in salida["rifas"]["items"]]},
    }
    if parecidas := salida["parecidas"]:
        salida["parecidas"] = {**parecidas, "rifas": [_en_idioma(r, idioma) for r in parecidas["rifas"]]}
    return salida


@router.get("/rifas/{codigo}", response_model=FichaSalida, summary="Ficha de la rifa (C2)")
def ficha(
    codigo: str,
    municipio: str | None = MUNICIPIO,
    departamento: str | None = DEPARTAMENTO,
    usuario: Usuario | None = Depends(usuario_opcional),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    persona = lugar_persona.de_consulta(db, usuario, municipio, departamento)
    oculto = proveedores.obtener("juego_responsable").bloqueo(db, usuario) if usuario else None
    if (
        oculto
        and usuario
        and oculto["motivo"] == "autoexclusion"
        and not catalogo_publico.tiene_boleto(db, codigo, usuario)
    ):
        raise ErrorClover("RIFAS_OCULTAS", oculto["texto"], 403, detalles=oculto)
    salida = {**_en_idioma(catalogo_publico.ficha(db, codigo, persona), idioma), "oculto": oculto}
    if usuario is not None:
        rifa_id = db.scalar(select(Rifa.id).where(Rifa.codigo == salida["codigo"], Rifa.estado == EstadoRifa.EN_VENTA))
        if rifa_id is not None:
            eventos.publicar(db, "rifa.abierta", {"usuario_id": str(usuario.id), "rifa_id": str(rifa_id)})
            db.commit()
    return salida


@router.get(
    "/rifas/{codigo}/garantias",
    response_model=GarantiasSalida,
    summary="Garantías de la rifa con su comprobante (C3)",
)
def garantias(codigo: str, db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return catalogo_publico.garantias(db, codigo)
