"""Libro de asientos del módulo: idempotente y sobre el libro de doble partida de `pagos`.

    asentar_una_vez(db, clave, descripcion, lineas, rifa_id=None, pago_id=None) -> (transaccion_id, nuevo)
        Una clave de negocio («desembolso:MV-004812:transferido») produce UN solo asiento. Si la clave ya existe,
        no asienta nada y devuelve la transacción de antes. El asiento cuadra o lanza ASIENTO_DESCUADRADO.
        Pesos enteros. No hace commit.
    cuadra(db, rifa_id=None) -> dict      # débitos = créditos por transacción y en total
    saldos(db, rifa_id=None) -> dict[str, int]

Cuentas que agrega este módulo (las demás son de pagos, rifas y sorteos):
    banco_clover              dinero ya liquidado por la pasarela, desde donde salen desembolsos y devoluciones
    contracargos_en_disputa   lo que la pasarela retuvo por un contracargo mientras se resuelve
    cobros_por_identificar    cobros de la pasarela sin pago en Clover (cobro duplicado)
    perdidas_contracargos     contracargo perdido cuando ya se le pagó al rifador
    deudas_de_rifadores       lo que un rifador le debe a Clover y se descuenta de su próximo pago
"""

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover
from app.modulos.dinero_entrega.modelos import AsientoIdempotente
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import MovimientoContable

BANCO = "banco_clover"
CONTRACARGOS = "contracargos_en_disputa"
POR_IDENTIFICAR = "cobros_por_identificar"
PERDIDAS_CONTRACARGOS = "perdidas_contracargos"
DEUDAS_RIFADORES = "deudas_de_rifadores"
PASARELA_POR_COBRAR = "pasarela_por_cobrar"
PASARELA_COSTOS = "pasarela_costos"
CUSTODIA = "custodia_compradores"
RIFADOR_POR_PAGAR = "rifador_por_pagar"
DEVOLUCIONES_POR_PAGAR = "devoluciones_por_pagar"


def asentar_una_vez(
    db: Session,
    clave: str,
    descripcion: str,
    lineas: list[tuple[str, int, int]],
    rifa_id: uuid.UUID | None = None,
    pago_id: uuid.UUID | None = None,
) -> tuple[uuid.UUID | None, bool]:
    for _, debito, credito in lineas:
        if not isinstance(debito, int) or not isinstance(credito, int):
            raise ErrorClover("MONTO_INVALIDO", "El dinero se asienta en pesos enteros.", 500)
    previo = db.get(AsientoIdempotente, clave)
    if previo is not None:
        return previo.transaccion_id, False
    valor = sum(d for _, d, _ in lineas)
    if valor == 0:
        return None, False
    punto = db.begin_nested()
    try:
        db.add(AsientoIdempotente(clave=clave, transaccion_id=uuid.uuid4(), valor=valor, rifa_id=rifa_id))
        db.flush()
    except IntegrityError:
        punto.rollback()
        previo = db.get(AsientoIdempotente, clave)
        return (previo.transaccion_id if previo else None), False
    transaccion = pagos.asentar(db, descripcion, lineas, rifa_id=rifa_id, pago_id=pago_id)
    fila = db.get(AsientoIdempotente, clave)
    assert fila is not None
    fila.transaccion_id = transaccion
    punto.commit()
    return transaccion, True


def saldos(db: Session, rifa_id: uuid.UUID | None = None) -> dict[str, int]:
    return pagos.saldos(db, rifa_id)


def cuadra(db: Session, rifa_id: uuid.UUID | None = None) -> dict[str, Any]:
    """Débitos = créditos en cada transacción y en total (de toda la base o de una rifa)."""
    q = select(
        MovimientoContable.transaccion_id,
        func.sum(MovimientoContable.debito),
        func.sum(MovimientoContable.credito),
    ).group_by(MovimientoContable.transaccion_id)
    if rifa_id is not None:
        q = q.where(MovimientoContable.rifa_id == rifa_id)
    filas = db.execute(q).all()
    descuadradas = [str(t) for t, d, c in filas if int(d) != int(c)]
    debitos = sum(int(d) for _, d, _ in filas)
    creditos = sum(int(c) for _, _, c in filas)
    return {
        "cuadra": not descuadradas and debitos == creditos,
        "transacciones": len(filas),
        "debitos": debitos,
        "creditos": creditos,
        "descuadradas": descuadradas,
    }
