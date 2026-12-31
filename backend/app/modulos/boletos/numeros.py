"""Contrato público de los números de una rifa (lo usan rifas, boletos y sorteos).

    inicializar_numeros(db, rifa)                       # al publicar: una fila «disponible» por número
    conteos(db, rifa_id) -> Conteos                      # disponibles, reservados, vendidos (vence reservas antes)
    liberar_reservas_vencidas(db, rifa_id=None) -> int   # reservas activas cuyo plazo pasó → vencida
    cerrar_reservas_activas(db, rifa_id, motivo) -> int  # al cerrar ventas: toda reserva activa → vencida
    ventas(db, rifa_ids, desde=None) -> dict[rifa_id, (boletos, recaudo)]
    formato_numero(n, cantidad_boletos=None) -> «0427», «05427» (ceros según el tamaño, mínimo 4)
    codigo_publico(codigo) -> «CLV-0427-7KQ2»: así lo ve cualquier persona, también en modo de prueba

Ninguna de estas funciones hace commit, salvo `liberar_reservas_vencidas` cuando se llama como trabajo.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import (
    MAQUINA_RESERVA,
    Boleto,
    EstadoBoleto,
    EstadoNumero,
    EstadoReserva,
    NumeroRifa,
    Reserva,
)


def formato_numero(n: int, cantidad_boletos: int | None = None, ancho_minimo: int = 4) -> str:
    """Ceros a la izquierda según las cifras del tamaño (100.000 → 5 cifras), nunca menos de `ancho_minimo`
    (parámetro `ancho_minimo_numero`; las pantallas muestran 0427 en todas las rifas)."""
    cifras = len(str(cantidad_boletos - 1)) if cantidad_boletos and cantidad_boletos > 1 else 0
    return str(n).rjust(max(cifras, ancho_minimo), "0")


def inicializar_numeros(db: Session, rifa) -> None:  # type: ignore[no-untyped-def]
    db.execute(
        text(
            "INSERT INTO numeros_rifa (rifa_id, numero, estado) "
            "SELECT :r, g, 'disponible' FROM generate_series(0, :n - 1) g ON CONFLICT DO NOTHING"
        ),
        {"r": rifa.id, "n": rifa.cantidad_boletos},
    )


# Marca interna de los códigos que nacen fuera de producción. Vive en la base; no sale en nada que vea una persona.
PREFIJO_ENSAYO = "ENSAYO-"


def codigo_publico(codigo: str) -> str:
    return codigo.removeprefix(PREFIJO_ENSAYO)


@dataclass(frozen=True)
class Conteos:
    emitidos: int
    disponibles: int
    reservados: int
    vendidos: int

    @property
    def porcentaje_vendido(self) -> int:
        return (self.vendidos * 100) // self.emitidos if self.emitidos else 0


def _vencer(db: Session, reservas: list[Reserva], estado: EstadoReserva, motivo: str) -> int:
    ahora = reloj.ahora()
    for r in reservas:
        MAQUINA_RESERVA.validar(r.estado, estado)
        r.estado = estado
        r.resuelta_en = ahora
        db.execute(
            update(NumeroRifa)
            .where(NumeroRifa.reserva_id == r.id, NumeroRifa.estado == EstadoNumero.RESERVADO)
            .values(estado=EstadoNumero.DISPONIBLE, reserva_id=None)
        )
        auditoria.registrar(
            db,
            f"reserva.{estado}",
            "reserva",
            r.id,
            None,
            {"rifa_id": str(r.rifa_id), "numeros": r.numeros, "motivo": motivo},
        )
    db.flush()
    return len(reservas)


def liberar_reservas_vencidas(db: Session, rifa_id: uuid.UUID | None = None) -> int:
    """Marca vencidas las reservas activas cuyo plazo pasó y libera sus números.

    `SKIP LOCKED`: si un pago está aplicando esa reserva en este momento, no se toca (lo decide el pago).
    """
    q = (
        select(Reserva)
        .where(Reserva.estado == EstadoReserva.ACTIVA, Reserva.expira_en <= reloj.ahora())
        .with_for_update(skip_locked=True)
    )
    if rifa_id is not None:
        q = q.where(Reserva.rifa_id == rifa_id)
    return _vencer(db, list(db.scalars(q)), EstadoReserva.VENCIDA, "plazo_vencido")


def trabajo_liberar_reservas(db: Session) -> int:
    n = liberar_reservas_vencidas(db)
    db.commit()
    return n


def cerrar_reservas_activas(db: Session, rifa_id: uuid.UUID, motivo: str = "cierre_de_ventas") -> int:
    """Quien llama ya tiene bloqueada la rifa: el orden es siempre rifa → reservas (por id)."""
    q = (
        select(Reserva)
        .where(Reserva.rifa_id == rifa_id, Reserva.estado == EstadoReserva.ACTIVA)
        .order_by(Reserva.id)
        .with_for_update()
    )
    return _vencer(db, list(db.scalars(q)), EstadoReserva.VENCIDA, motivo)


def conteos(db: Session, rifa_id: uuid.UUID, cantidad_boletos: int, vencer: bool = True) -> Conteos:
    if vencer:
        liberar_reservas_vencidas(db, rifa_id)
    filas = dict(
        db.execute(
            select(NumeroRifa.estado, func.count()).where(NumeroRifa.rifa_id == rifa_id).group_by(NumeroRifa.estado)
        ).all()
    )
    if not filas:  # rifa aún no publicada: todo disponible
        return Conteos(cantidad_boletos, cantidad_boletos, 0, 0)
    # El número de un boleto devuelto no se vuelve a vender, pero tampoco cuenta como vendido.
    vendidos = ventas(db, [rifa_id]).get(rifa_id, (0, 0))[0]
    return Conteos(
        emitidos=cantidad_boletos,
        disponibles=filas.get(EstadoNumero.DISPONIBLE, 0),
        reservados=filas.get(EstadoNumero.RESERVADO, 0),
        vendidos=vendidos,
    )


def ventas(
    db: Session, rifa_ids: list[uuid.UUID], desde: datetime | None = None, hasta: datetime | None = None
) -> dict[uuid.UUID, tuple[int, int]]:
    """Boletos no anulados y recaudo por rifa (opcionalmente entre dos instantes: «ventas de hoy»)."""
    if not rifa_ids:
        return {}
    q = (
        select(Boleto.rifa_id, func.count(), func.coalesce(func.sum(Boleto.precio_pagado), 0))
        .where(Boleto.rifa_id.in_(rifa_ids), Boleto.estado != EstadoBoleto.ANULADO)
        .group_by(Boleto.rifa_id)
    )
    if desde is not None:
        q = q.where(Boleto.emitido_en >= desde)
    if hasta is not None:
        q = q.where(Boleto.emitido_en <= hasta)
    return {rid: (int(n), int(total)) for rid, n, total in db.execute(q)}
