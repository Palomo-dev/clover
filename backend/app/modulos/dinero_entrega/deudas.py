"""Saldos a cargo de un rifador: lo que Clover devolvió por él cuando ya se le había pagado, o lo que su pago no
alcanzó a cubrir.

    anotar(db, rifa, clave, valor, concepto)    nace el saldo (una vez por `clave`)
    aplicar(db, d)                              lo descuenta de un pago que está por salir, hasta donde alcance

Nace moviendo el faltante de «rifador por pagar» de su rifa a `deudas_de_rifadores`; se salda con el pago siguiente, que
pone esa parte. Un pago retenido porque falta entregar el premio no se toca: ese dinero responde primero por su rifa.
Los contracargos que llegan después de pagar siguen siendo pérdida de Clover (ver `contracargos`).
"""

import uuid
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.paginacion import Paginacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.dinero_entrega import comun, libro
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import Desembolso, DeudaRifador, EstadoDesembolso
from app.modulos.rifas.modelos import Rifa

D = EstadoDesembolso
SE_PUEDE_DESCONTAR = {D.POR_PEDIR, D.POR_APROBAR, D.APROBACION_1}


def _turno(db: Session, rifador_id: uuid.UUID) -> None:
    """Una sola transacción a la vez mueve los saldos de un rifador."""
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:c, 0))"), {"c": f"deudas:{rifador_id}"})


def existe(db: Session, clave: str) -> bool:
    return db.scalar(select(DeudaRifador.id).where(DeudaRifador.clave == clave)) is not None


def anotar(db: Session, rifa: Rifa, clave: str, valor: int, concepto: str) -> None:
    _turno(db, rifa.rifador_id)
    if valor <= 0 or existe(db, clave):
        return
    libro.asentar_una_vez(
        db,
        f"deuda:{clave}",
        f"{concepto}: queda a cargo del rifador de {rifa.codigo}",
        [(libro.DEUDAS_RIFADORES, valor, 0), (libro.RIFADOR_POR_PAGAR, 0, valor)],
        rifa_id=rifa.id,
    )
    deuda = DeudaRifador(
        id=uuid.uuid4(),
        rifador_id=rifa.rifador_id,
        rifa_id=rifa.id,
        clave=clave,
        concepto=concepto[:200],
        valor=valor,
        saldo=valor,
        creada_en=reloj.ahora(),
    )
    db.add(deuda)
    db.flush()
    db.refresh(deuda)
    auditoria.registrar(
        db, "deuda_rifador.creada", "deuda_rifador", deuda.codigo, None, {"rifa": rifa.codigo, "valor": valor}
    )
    # Si ya tiene otro pago por salir, sale de ese. El que otra persona esté moviendo ahora la tomará por su cuenta.
    for d in db.scalars(
        select(Desembolso)
        .join(Rifa, Rifa.id == Desembolso.rifa_id)
        .where(Rifa.rifador_id == rifa.rifador_id, Desembolso.estado.in_(SE_PUEDE_DESCONTAR))
        .order_by(Desembolso.creado_en)
        .with_for_update(of=Desembolso, skip_locked=True)
        .execution_options(populate_existing=True)
    ).all():
        aplicar(db, d)


def aplicar(db: Session, d: Desembolso) -> int:
    """Descuenta de `d` los saldos pendientes del rifador, del más viejo al más nuevo. No hace commit."""
    if d.estado not in SE_PUEDE_DESCONTAR or d.valor <= 0:
        return 0
    rifa = db.get(Rifa, d.rifa_id)
    assert rifa is not None
    _turno(db, rifa.rifador_id)
    descontado = 0
    for deuda in db.scalars(
        select(DeudaRifador)
        .where(DeudaRifador.rifador_id == rifa.rifador_id, DeudaRifador.saldo > 0)
        .order_by(DeudaRifador.creada_en, DeudaRifador.codigo)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).all():
        parte = min(deuda.saldo, d.valor)
        if parte == 0:
            break
        origen = db.get(Rifa, deuda.rifa_id)
        assert origen is not None
        clave = f"deuda:{deuda.codigo}:{len(d.ajustes or [])}"
        libro.asentar_una_vez(
            db,
            f"{clave}:{d.codigo}",
            f"Saldo {deuda.codigo} de {origen.codigo}, descontado del desembolso {d.codigo}",
            [(libro.RIFADOR_POR_PAGAR, parte, 0), (libro.DEUDAS_RIFADORES, 0, parte)],
            rifa_id=rifa.id,
        )
        d.ajustes = [
            *(d.ajustes or []),
            {
                "clave": clave,
                "valor": parte,
                "concepto": f"{deuda.concepto}, de la rifa {origen.codigo}",
                "cuando": iso(reloj.ahora()),
            },
        ]
        d.valor -= parte
        deuda.saldo -= parte
        if deuda.saldo == 0:
            deuda.saldada_en = reloj.ahora()
        descontado += parte
        auditoria.registrar(
            db,
            "deuda_rifador.descontada",
            "deuda_rifador",
            deuda.codigo,
            None,
            {"desembolso": d.codigo, "rifa": rifa.codigo, "descuento": parte, "saldo": deuda.saldo},
        )
    db.flush()
    return descontado


# ---- Lo que ve Finanzas -----------------------------------------------------------------------------------------


def resumen(db: Session) -> dict[str, int]:
    cantidad, saldo = db.execute(
        select(func.count(), func.coalesce(func.sum(DeudaRifador.saldo), 0)).where(DeudaRifador.saldo > 0)
    ).one()
    return {"cantidad": cantidad, "saldo": int(saldo)}


def listar(db: Session, pag: Paginacion, solo_pendientes: bool = False) -> dict[str, Any]:
    condiciones = [DeudaRifador.saldo > 0] if solo_pendientes else []
    filas = db.execute(
        select(DeudaRifador, Rifa.codigo)
        .join(Rifa, Rifa.id == DeudaRifador.rifa_id)
        .where(*condiciones)
        .order_by((DeudaRifador.saldo > 0).desc(), DeudaRifador.creada_en.desc())
        .offset(pag.desde)
        .limit(pag.por_pagina)
    ).all()
    return {
        "filas": [
            {
                "id": x.codigo,
                "rifador": comun.usuario_breve(db, x.rifador_id),
                "rifa": codigo,
                "concepto": x.concepto,
                "valor": x.valor,
                "saldo": x.saldo,
                "desde": iso(x.creada_en),
                "saldada_en": iso(x.saldada_en),
            }
            for x, codigo in filas
        ],
        "total": db.scalar(select(func.count()).select_from(DeudaRifador).where(*condiciones)) or 0,
    }
