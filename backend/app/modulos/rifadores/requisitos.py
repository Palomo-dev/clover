"""Contrato público: qué le falta a un rifador para enviar una rifa a revisión.

requisitos_para_enviar(db, rifador_id) -> list[Faltante]   # vacío = puede enviar
perfil(db, rifador_id) -> PerfilRifador | None
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import proveedores
from app.modulos.rifadores.modelos import CuentaBancaria, EstadoVerificacion, PerfilRifador


@dataclass(frozen=True)
class Faltante:
    codigo: str
    mensaje: str


def perfil(db: Session, rifador_id: uuid.UUID) -> PerfilRifador | None:
    return db.get(PerfilRifador, rifador_id)


def requisitos_para_enviar(db: Session, rifador_id: uuid.UUID) -> list[Faltante]:
    p = perfil(db, rifador_id)
    if p is None:
        return [Faltante("SIN_PERFIL_RIFADOR", "Crea tu cuenta de rifador antes de enviar una rifa.")]
    faltan: list[Faltante] = []
    if p.estado_verificacion != EstadoVerificacion.APROBADA:
        faltan.append(
            Faltante("VERIFICACION_PENDIENTE", "Para enviar una rifa a revisión necesitas la verificación aprobada.")
        )
    cuenta = db.scalar(
        select(CuentaBancaria).where(CuentaBancaria.rifador_id == rifador_id, CuentaBancaria.activa.is_(True)).limit(1)
    )
    if cuenta is None:
        faltan.append(
            Faltante("SIN_CUENTA_BANCARIA", "Registra tu cuenta bancaria antes de enviar la rifa a revisión.")
        )
    elif cuenta.devuelta_en is not None:
        faltan.append(
            Faltante("CUENTA_BANCARIA_DEVUELTA", "Corrige tu cuenta bancaria antes de enviar la rifa a revisión.")
        )
    faltan += [Faltante(f["codigo"], f["mensaje"]) for f in proveedores.frenos(db, rifador_id)]
    return faltan
