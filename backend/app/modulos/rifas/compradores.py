"""Quiénes compraron en mi rifa (R14): una fila por persona, con todos sus boletos vigentes.

De cada quien, solo su alias («Comprador» si no tiene) y su foto si la muestra: ni nombre, ni documento, ni contacto.
"""

import hashlib
import uuid
from typing import Any, Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.paginacion import Pagina, Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.rifas.modelos import Rifa

SIN_ALIAS = "Comprador"
Orden = Literal["recientes", "boletos"]


def _clave(rifa_id: uuid.UUID, persona: uuid.UUID) -> str:
    """Distingue a dos personas sin alias, sin dar su identificador ni servir para reconocerlas en otra rifa."""
    return hashlib.sha256(rifa_id.bytes + persona.bytes).hexdigest()[:16]


def listar(db: Session, rifa: Rifa, pag: Paginacion, orden: Orden = "recientes", alias: str = "") -> Pagina[Any]:
    boletos = func.count().label("boletos")
    ultima = func.max(Boleto.emitido_en).label("ultima")
    consulta = (
        select(Boleto.titular_id, Usuario.alias, boletos, ultima, func.min(Boleto.numero).label("numero"))
        .outerjoin(Usuario, Usuario.id == Boleto.titular_id)
        .where(Boleto.rifa_id == rifa.id, Boleto.estado != EstadoBoleto.ANULADO)
        .group_by(Boleto.titular_id, Usuario.alias)
    )
    if buscado := alias.strip().lstrip("@"):
        consulta = consulta.where(Usuario.alias.icontains(buscado, autoescape=True))
    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    primero = (boletos.desc(), ultima.desc()) if orden == "boletos" else (ultima.desc(),)
    filas = db.execute(consulta.order_by(*primero, Boleto.titular_id).offset(pag.desde).limit(pag.por_pagina)).all()
    fichas = proveedores.obtener("relaciones").fichas(db, {f.titular_id for f in filas})
    return pag.armar(
        [
            {
                "clave": _clave(rifa.id, f.titular_id),
                "alias": f.alias or SIN_ALIAS,
                "foto_url": (fichas.get(f.titular_id) or {}).get("foto_url"),
                "boletos": f.boletos,
                "numero": f.numero if f.boletos == 1 else None,
                "ultima_compra": f.ultima.astimezone(reloj.ZONA_NEGOCIO),
            }
            for f in filas
        ],
        total,
    )
