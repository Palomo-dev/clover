"""Cuántas rifas hizo y cuántos premios entregó un rifador: una sola cuenta para la ficha, el perfil y la revisión.

Solo cuentan las rifas hechas en Clover, que son las que se pueden abrir con su resultado y su acta. Lo que el rifador
haya hecho antes (`perfil.rifas_realizadas`, `perfil.premios_entregados`) no se publica: nadie lo comprobó y la cifra
no coincidiría con la lista."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import EstadoRifa, Rifa

_ENTREGADAS = (EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA)
_REALIZADAS = (EstadoRifa.SORTEADA, *_ENTREGADAS)


def _contar(db: Session, rifador_id: uuid.UUID, estados: tuple[EstadoRifa, ...]) -> int:
    return (
        db.scalar(select(func.count()).select_from(Rifa).where(Rifa.rifador_id == rifador_id, Rifa.estado.in_(estados)))
        or 0
    )


def realizadas(db: Session, perfil: PerfilRifador) -> int:
    return _contar(db, perfil.usuario_id, _REALIZADAS)


def entregados(db: Session, perfil: PerfilRifador) -> int:
    return _contar(db, perfil.usuario_id, _ENTREGADAS)
