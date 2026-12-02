"""Rutas públicas del catálogo para compradores (C1 a C3), sin sesión.

Se movieron aquí desde `rifas/rutas.py` en la segunda ronda (mismas rutas, mismos campos y más campos
aditivos). Los esquemas de salida extienden los de `rifas/esquemas.py` con los mismos nombres, para que el
contrato (OpenAPI) y los tipos generados de las apps no cambien de nombre.
"""

from datetime import date, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.rifas import catalogo_publico
from app.modulos.rifas import esquemas as base
from app.modulos.rifas.esquemas import GarantiasSalida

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


class CatalogoSalida(Pagina[TarjetaRifa]):
    """Página uniforme de tarjetas, más el texto de la fila de resultados."""

    texto: str = Field(description="«3 rifas en venta»")


class RifadorFicha(base.RifadorFicha):
    id: str | None = Field(default=None, description="Código público y estable del rifador («US-100214»)")


class FichaSalida(base.FichaSalida):
    """C2 · Ficha de la rifa."""

    rifador: RifadorFicha
    rifador_id: str | None = Field(default=None, description="Código público del rifador («US-100214»)")
    ancho_numero: int | None = Field(default=None, description="Cifras con que se muestra un número: 0427 → 4")
    usa_serie: bool = Field(default=False, description="La regla del tamaño usa la serie del premio mayor")
    cifras_ganadoras: int | None = Field(default=None, description="Cifras del resultado que cuentan para ganar")
    preguntas: int = Field(default=0, description="Preguntas visibles de la rifa (C20; 0 sin la capa social)")
    categoria_codigo: str | None = None
    grupo: str | None = None


# ---- Rutas --------------------------------------------------------------------------------------------


def _lista(valor: str | None) -> list[str]:
    return [v.strip() for v in (valor or "").split(",") if v.strip()]


@router.get("/rifas", response_model=CatalogoSalida, summary="Rifas en venta, con filtros (C1)")
def catalogo(
    categoria: str | None = Query(None, max_length=60, description="Nombre exacto de UNA categoría"),
    categorias: str | None = Query(
        None, max_length=600, description="Varias categorías (códigos o nombres) separadas por comas"
    ),
    grupo: str | None = Query(None, max_length=60, description="Código de grupo de /categorias/catalogo"),
    precio_min: int | None = Query(None, ge=0),
    precio_max: int | None = Query(None, ge=0),
    sorteo_desde: date | None = None,
    sorteo_hasta: date | None = None,
    cantidad: int | None = Query(None, ge=1, description="Cantidad exacta de boletos"),
    cantidad_min: int | None = Query(None, ge=1, description="Tramo: desde esta cantidad de boletos"),
    cantidad_max: int | None = Query(None, ge=1, description="Tramo: hasta esta cantidad de boletos"),
    loteria: str | None = Query(None, max_length=32),
    q: str | None = Query(None, max_length=80, description="Busca un premio o un rifador"),
    orden: Literal["sorteo_cercano", "precio", "recientes", "mas_vendidas", "recomendadas"] = Query(
        "sorteo_cercano",
        description="recomendadas: primero tus intereses (con sesión), luego el sorteo más cercano",
    ),
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return catalogo_publico.listar(
        db,
        categoria=categoria,
        precio_min=precio_min,
        precio_max=precio_max,
        sorteo_desde=sorteo_desde,
        sorteo_hasta=sorteo_hasta,
        cantidad=cantidad,
        loteria=loteria,
        q=q,
        orden=orden,
        pag=pag,
        categorias=_lista(categorias),
        grupo=grupo,
        cantidad_min=cantidad_min,
        cantidad_max=cantidad_max,
        usuario=usuario,
    )


@router.get("/rifas/{codigo}", response_model=FichaSalida, summary="Ficha de la rifa (C2)")
def ficha(codigo: str, db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return catalogo_publico.ficha(db, codigo)


@router.get(
    "/rifas/{codigo}/garantias",
    response_model=GarantiasSalida,
    summary="Garantías de la rifa con su comprobante (C3)",
)
def garantias(codigo: str, db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return catalogo_publico.garantias(db, codigo)
