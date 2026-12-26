"""Tarjeta de rifa en el chat (C25, C26, C28, R23, R24): lectura de tablas del núcleo, sin escribir nada.

`tarjetas(db, rifa_ids, lector_id)` arma todas en pocas consultas (sin N+1): rifa, lotería, vendidos y los
boletos del lector («Tu boleto: 0427»).
"""

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo.modelos import Loteria
from app.modulos.rifas import azar, premios
from app.modulos.rifas.modelos import EstadoRifa, Rifa

# Estados en que una rifa es pública (se puede compartir y tiene canal).
ESTADOS_PUBLICOS = {
    EstadoRifa.EN_VENTA,
    EstadoRifa.VENTAS_CERRADAS,
    EstadoRifa.GANADOR_NO_VENDIDO,
    EstadoRifa.SORTEADA,
    EstadoRifa.PREMIO_ENTREGADO,
    EstadoRifa.LIQUIDADA,
}
ESTADOS_CANAL_CERRADO = {EstadoRifa.LIQUIDADA, EstadoRifa.CANCELADA}


def rifa_por_codigo(db: Session, codigo: str) -> Rifa | None:
    return db.scalar(select(Rifa).where(Rifa.codigo == (codigo or "").strip().upper()))


def boletos_de(db: Session, rifa_ids: list[uuid.UUID], usuario_id: uuid.UUID) -> dict[uuid.UUID, list[int]]:
    salida: dict[uuid.UUID, list[int]] = {}
    if not rifa_ids:
        return salida
    for rifa_id, numero in db.execute(
        select(Boleto.rifa_id, Boleto.numero)
        .where(Boleto.rifa_id.in_(rifa_ids), Boleto.titular_id == usuario_id, Boleto.estado != EstadoBoleto.ANULADO)
        .order_by(Boleto.numero)
    ):
        salida.setdefault(rifa_id, []).append(numero)
    return salida


def es_comprador(db: Session, rifa_id: uuid.UUID, usuario_id: uuid.UUID) -> bool:
    return (
        db.scalar(
            select(Boleto.id)
            .where(Boleto.rifa_id == rifa_id, Boleto.titular_id == usuario_id, Boleto.estado != EstadoBoleto.ANULADO)
            .limit(1)
        )
        is not None
    )


def rifas_compradas(db: Session, usuario_id: uuid.UUID) -> list[uuid.UUID]:
    return list(
        db.scalars(
            select(Boleto.rifa_id)
            .where(Boleto.titular_id == usuario_id, Boleto.estado != EstadoBoleto.ANULADO)
            .distinct()
        )
    )


def rifas_compradas_a(db: Session, rifador_id: uuid.UUID, compradores: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    """En cuántas rifas de ese rifador tiene boleto cada persona."""
    if not compradores:
        return {}
    filas = db.execute(
        select(Boleto.titular_id, func.count(func.distinct(Boleto.rifa_id)))
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(Rifa.rifador_id == rifador_id, Boleto.titular_id.in_(compradores), Boleto.estado != EstadoBoleto.ANULADO)
        .group_by(Boleto.titular_id)
    ).all()
    return {uid: int(n) for uid, n in filas}


def compradores_distintos(db: Session, rifa_id: uuid.UUID) -> int:
    return int(
        db.scalar(
            select(func.count(func.distinct(Boleto.titular_id))).where(
                Boleto.rifa_id == rifa_id, Boleto.estado != EstadoBoleto.ANULADO
            )
        )
        or 0
    )


def tarjetas(
    db: Session, rifa_ids: set[uuid.UUID | None], lector_id: uuid.UUID | None
) -> dict[uuid.UUID, dict[str, Any]]:
    ids = [i for i in rifa_ids if i is not None]
    if not ids:
        return {}
    rifas = list(db.scalars(select(Rifa).where(Rifa.id.in_(ids))))
    loterias = {lo.codigo: lo.nombre for lo in db.scalars(select(Loteria))}
    vendidos = numeros.ventas(db, ids)
    mios = boletos_de(db, ids, lector_id) if lector_id else {}
    salida: dict[uuid.UUID, dict[str, Any]] = {}
    for r in rifas:
        cantidad = r.cantidad_boletos or 0
        vend = vendidos.get(r.id, (0, 0))[0]
        salida[r.id] = {
            "codigo": r.codigo,
            "titulo": r.nombre_premio,
            "estado": r.estado,
            "valor_premio": r.valor_premio,
            "es_combo": r.es_combo,
            "premios": premios.breves_de(db, r),
            "precio_boleto": r.precio_boleto,
            "cantidad_boletos": cantidad,
            "vendidos": vend,
            "porcentaje_vendido": (vend * 100 // cantidad) if cantidad else 0,
            "fecha_sorteo": r.fecha_sorteo,
            "loteria": azar.nombre_sorteo(r, loterias.get(r.loteria_codigo or "", r.loteria_codigo)),
            "numero_autorizacion": r.numero_autorizacion,
            "ventas_abiertas": r.estado == EstadoRifa.EN_VENTA,
            "rifador_id": str(r.rifador_id),
            "mis_boletos": [numeros.formato_numero(n, cantidad) for n in mios.get(r.id, [])],
        }
    return salida
