"""Boletos: números de cada rifa, reservas con vencimiento y boletos nominativos.

Garantía de «un número no se vende dos veces», en dos capas de la base:
1. `numeros_rifa` tiene una fila por (rifa, número). Reservar es un UPDATE condicional
   `... WHERE estado = 'disponible'`: dos transacciones no pueden tomar la misma fila.
2. `boletos` tiene un índice único parcial (rifa_id, numero) para los boletos no anulados.
"""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, Text, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class EstadoNumero(StrEnum):
    DISPONIBLE = "disponible"
    RESERVADO = "reservado"
    VENDIDO = "vendido"


class EstadoReserva(StrEnum):
    ACTIVA = "activa"
    PAGADA = "pagada"
    VENCIDA = "vencida"
    CANCELADA = "cancelada"


MAQUINA_RESERVA = MaquinaEstados[EstadoReserva](
    "la reserva",
    {
        EstadoReserva.ACTIVA: [EstadoReserva.PAGADA, EstadoReserva.VENCIDA, EstadoReserva.CANCELADA],
        EstadoReserva.PAGADA: [],
        # Una transferencia que llegó tarde, con todos sus números todavía libres (`servicio._retomar`).
        EstadoReserva.VENCIDA: [EstadoReserva.ACTIVA],
        EstadoReserva.CANCELADA: [],
    },
)


class EstadoBoleto(StrEnum):
    VIGENTE = "vigente"  # participa en el sorteo
    GANADOR = "ganador"
    NO_GANADOR = "no_ganador"
    ANULADO = "anulado"


MAQUINA_BOLETO = MaquinaEstados[EstadoBoleto](
    "el boleto",
    {
        EstadoBoleto.VIGENTE: [EstadoBoleto.GANADOR, EstadoBoleto.NO_GANADOR, EstadoBoleto.ANULADO],
        # Solo la corrección del resultado (doble aprobación, A6) devuelve un boleto a vigente para resolverlo de nuevo.
        # Contracargo aceptado o devolución pagada (dinero_entrega) también anulan un boleto ya resuelto.
        EstadoBoleto.GANADOR: [EstadoBoleto.VIGENTE, EstadoBoleto.ANULADO],
        EstadoBoleto.NO_GANADOR: [EstadoBoleto.VIGENTE, EstadoBoleto.ANULADO],
        EstadoBoleto.ANULADO: [],
    },
)


class NumeroRifa(Base):
    __tablename__ = "numeros_rifa"
    __table_args__ = (
        check_enum("estado", EstadoNumero),
        CheckConstraint(
            "estado = 'vendido' OR ((estado = 'disponible') = (reserva_id IS NULL))",
            name="reserva_coherente",
        ),
        Index("ix_numeros_rifa_reserva", "reserva_id"),
        Index("ix_numeros_rifa_estado", "rifa_id", "estado"),
    )

    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True)
    numero: Mapped[int] = mapped_column(Integer, primary_key=True)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoNumero.DISPONIBLE)
    reserva_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("reservas.id"))


class Reserva(Base):
    __tablename__ = "reservas"
    __table_args__ = (
        check_enum("estado", EstadoReserva),
        CheckConstraint("monto_total > 0", name="monto_positivo"),
        CheckConstraint("cardinality(numeros) > 0", name="con_numeros"),
        Index("ix_reservas_vencimiento", "expira_en", postgresql_where=text("estado = 'activa'")),
        Index("ix_reservas_rifa", "rifa_id"),
        Index(
            "ix_reservas_apartados",
            "rifa_id",
            "usuario_id",
            "direccion_huella",
            postgresql_where=text("estado = 'activa'"),
        ),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"), index=True)
    # Reserva sin sesión (C4 → C5): se reclama luego con este token; solo se guarda su huella.
    token_huella: Mapped[str | None] = mapped_column(String(64))
    # De dónde se apartó sin sesión: solo una huella con secreto, para el tope por dirección. Nunca la dirección.
    direccion_huella: Mapped[str | None] = mapped_column(String(64))
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoReserva.ACTIVA)
    numeros: Mapped[list[int]] = mapped_column(ARRAY(Integer), nullable=False)
    precio_unitario: Mapped[int] = mapped_column(nullable=False)
    monto_total: Mapped[int] = mapped_column(nullable=False)
    expira_en: Mapped[datetime] = mapped_column(nullable=False)
    creada_en: Mapped[datetime] = creado_en()
    resuelta_en: Mapped[datetime | None]


class Boleto(Base):
    __tablename__ = "boletos"
    __table_args__ = (
        check_enum("estado", EstadoBoleto),
        # Un número de una rifa no se vende dos veces (los anulados liberan el número).
        Index(
            "uq_boletos_rifa_numero_vigente",
            "rifa_id",
            "numero",
            unique=True,
            postgresql_where=text("estado <> 'anulado'"),
        ),
        # Idempotencia: un pago emite cada número una sola vez.
        Index("uq_boletos_pago_numero", "pago_id", "numero", unique=True),
        Index("ix_boletos_titular", "titular_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    numero: Mapped[int] = mapped_column(Integer, nullable=False)
    titular_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    # Copia del nombre al emitir: el boleto es nominativo y no cambia si el usuario edita su perfil.
    titular_nombre: Mapped[str] = mapped_column(String(170), nullable=False)
    titular_nombre_publico: Mapped[str] = mapped_column(String(90), nullable=False)
    pago_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("pagos.id"))
    reserva_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("reservas.id"))
    precio_pagado: Mapped[int] = mapped_column(nullable=False)
    codigo_verificacion: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoBoleto.VIGENTE)
    emitido_en: Mapped[datetime] = mapped_column(nullable=False)
    anulado_en: Mapped[datetime | None]
    motivo_anulacion: Mapped[str | None] = mapped_column(Text)
    # No juega hasta aclararse: el correo del banco confirmó el pago y en el extracto esa plata no está.
    frenado_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()
