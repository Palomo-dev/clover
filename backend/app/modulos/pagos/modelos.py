"""Pagos: cobros por la pasarela, notificaciones recibidas (idempotencia) y libro contable de doble partida.

El backend NUNCA recibe ni guarda datos de tarjeta o de cuenta del pagador: el formulario es de la
pasarela. Aquí solo queda el medio elegido, el monto y las referencias.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Identity,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class TipoPago(StrEnum):
    COMPRA_BOLETOS = "compra_boletos"
    PAGO_PREVIO_RIFA = "pago_previo_rifa"  # derechos + comisión + póliza (R12)


class MedioPago(StrEnum):
    PSE = "pse"
    TARJETA = "tarjeta"
    NEQUI = "nequi"
    DAVIPLATA = "daviplata"
    BRE_B = "bre_b"  # transferencia a la llave de Clover: la confirma el correo del banco (módulo `breb`)
    BANCOLOMBIA = "bancolombia"  # se aprueba en la página del banco


class EstadoPago(StrEnum):
    PENDIENTE = "pendiente"
    APROBADO = "aprobado"
    RECHAZADO = "rechazado"
    # Aprobado por la pasarela pero no se pudo aplicar (p. ej. la reserva ya había vencido): se devuelve.
    POR_DEVOLVER = "por_devolver"
    DEVUELTO = "devuelto"


MAQUINA_PAGO = MaquinaEstados[EstadoPago](
    "el pago",
    {
        EstadoPago.PENDIENTE: [EstadoPago.APROBADO, EstadoPago.RECHAZADO, EstadoPago.POR_DEVOLVER],
        EstadoPago.APROBADO: [EstadoPago.POR_DEVOLVER],
        # Segunda ronda: si la rifa rechazada se reabre (doble aprobación) y la devolución aún no salió,
        # la devolución se anula y el pago vuelve a aprobado.
        EstadoPago.POR_DEVOLVER: [EstadoPago.DEVUELTO, EstadoPago.APROBADO],
        # La pasarela lo rechazó y después sí lo cobró: no se emite nada, se devuelve.
        EstadoPago.RECHAZADO: [EstadoPago.POR_DEVOLVER],
        EstadoPago.DEVUELTO: [],
    },
)


class Pago(Base):
    __tablename__ = "pagos"
    __table_args__ = (
        check_enum("tipo", TipoPago),
        check_enum("medio", MedioPago),
        check_enum("estado", EstadoPago),
        CheckConstraint("monto > 0", name="monto_positivo"),
        CheckConstraint("aporte = 0 OR (medio = 'bre_b' AND aporte BETWEEN 1 AND 99)", name="aporte_valido"),
        Index("ix_pagos_reserva", "reserva_id"),
        Index("ix_pagos_rifa", "rifa_id"),
        # Cada pasarela numera a su manera: la misma referencia puede existir en dos.
        UniqueConstraint("pasarela", "referencia_pasarela", name="uq_pagos_pasarela_referencia"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    referencia: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)  # PG-XXXXXXXXXX
    tipo: Mapped[str] = mapped_column(String(24), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoPago.PENDIENTE)
    monto: Mapped[int] = mapped_column(BigInteger, nullable=False)  # lo que paga la persona
    # Lo que pone Clover para completar el precio: con llave Bre-B se cobran de 1 a 99 pesos menos.
    aporte: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))
    medio: Mapped[str] = mapped_column(String(16), nullable=False)
    pagador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"))
    reserva_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("reservas.id"))
    pasarela: Mapped[str] = mapped_column(String(24), nullable=False)
    referencia_pasarela: Mapped[str | None] = mapped_column(String(64))
    motivo: Mapped[str | None] = mapped_column(Text)
    detalle: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    creado_en: Mapped[datetime] = creado_en()
    resuelto_en: Mapped[datetime | None]


class NotificacionPasarela(Base):
    """Cada aviso de la pasarela, una sola vez: `evento_id` es único. Repetir el aviso no repite efectos."""

    __tablename__ = "notificaciones_pasarela"

    id: Mapped[uuid.UUID] = id_uuid()
    evento_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    pago_referencia: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    resultado: Mapped[str] = mapped_column(String(16), nullable=False)
    cuerpo: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    recibida_en: Mapped[datetime] = creado_en()
    efecto: Mapped[str | None] = mapped_column(String(48))


class MovimientoContable(Base):
    """Libro de doble partida: cada transacción suma lo mismo en débitos y en créditos."""

    __tablename__ = "movimientos_contables"
    __table_args__ = (
        CheckConstraint("debito >= 0 AND credito >= 0", name="no_negativos"),
        CheckConstraint("(debito = 0) <> (credito = 0)", name="un_solo_lado"),
        Index("ix_movimientos_transaccion", "transaccion_id"),
        Index("ix_movimientos_rifa_cuenta", "rifa_id", "cuenta"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    transaccion_id: Mapped[uuid.UUID] = mapped_column(nullable=False)
    cuenta: Mapped[str] = mapped_column(String(48), nullable=False)
    debito: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    credito: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"))
    pago_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("pagos.id"))
    descripcion: Mapped[str] = mapped_column(String(160), nullable=False)
    creado_en: Mapped[datetime] = creado_en()
