"""Los pesos que pone Clover para completar el precio de lo que se paga con la llave Bre-B (`pagos.aporte`).

Al rifador le llega el precio completo; a la persona se le devuelve solo lo que puso. `dinero_entrega` pregunta aquí.
"""

import uuid
from collections.abc import Collection, Sequence

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.pagos.modelos import Pago


def pagado_por(db: Session, boletos: Sequence[Boleto]) -> dict[uuid.UUID, int]:
    """Lo que puso la persona por cada boleto. El aporte se descuenta del primer boleto de ese pago."""
    valores = {b.id: b.precio_pagado for b in boletos}
    con_aporte = select(Pago.id, Pago.aporte).where(Pago.id.in_({b.pago_id for b in boletos}), Pago.aporte > 0)
    aportes = dict(db.execute(con_aporte).tuples().all())
    if aportes:
        primeros = select(func.min(Boleto.numero), Boleto.pago_id).where(Boleto.pago_id.in_(aportes))
        primero = {pago: numero for numero, pago in db.execute(primeros.group_by(Boleto.pago_id))}
        for b in boletos:
            if b.pago_id in aportes and b.numero == primero[b.pago_id]:
                valores[b.id] -= aportes[b.pago_id]
    return valores


def de_la_devolucion(db: Session, devolucion_id: uuid.UUID) -> int:
    """Lo que Clover había puesto en los boletos de esa devolución, y vuelve a ser suyo."""
    from app.modulos.dinero_entrega.modelos import DestinatarioDevolucion as Dest

    suyos = select(Boleto).join(Dest, Dest.boleto_id == Boleto.id).where(Dest.devolucion_id == devolucion_id)
    boletos = db.scalars(suyos).all()
    return sum(b.precio_pagado for b in boletos) - sum(pagado_por(db, boletos).values())


def por_rifa(db: Session, rifa_ids: Collection[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Lo que puso en los boletos vigentes de cada rifa: esa plata nunca entró al banco."""
    con_boleto = exists().where(Boleto.pago_id == Pago.id, Boleto.estado != EstadoBoleto.ANULADO)
    q = select(Pago.rifa_id, func.sum(Pago.aporte)).where(Pago.rifa_id.in_(rifa_ids), Pago.aporte > 0, con_boleto)
    return {rifa_id: int(valor) for rifa_id, valor in db.execute(q.group_by(Pago.rifa_id)) if rifa_id is not None}
