"""Interruptor general de las ventas: el parámetro `ventas_suspendidas`.

suspendidas(db) -> bool
exigir_abiertas(db)          # 409 VENTAS_SUSPENDIDAS: antes de reservar y antes de empezar un pago

Solo frena compras nuevas. Un pago que ya empezó termina y las rifas vendidas siguen hacia su sorteo. Quién lo apaga y
quién lo enciende está en `soporte_control/ventas.py`.
"""

from sqlalchemy.orm import Session

from app.core.errores import Conflicto
from app.modulos.catalogo import servicio as catalogo

CLAVE = "ventas_suspendidas"
TEXTO_PUBLICO = (
    "Las ventas están suspendidas por ahora. Tus boletos y los sorteos siguen igual. Inténtalo de nuevo más tarde."
)


def suspendidas(db: Session) -> bool:
    return catalogo.parametro(db, CLAVE, False) is True


def exigir_abiertas(db: Session) -> None:
    if suspendidas(db):
        raise Conflicto("VENTAS_SUSPENDIDAS", TEXTO_PUBLICO)
