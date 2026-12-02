"""Rifas: la rifa (premio, números, sorteo, póliza, pagos previos, autorización), sus evidencias y su
historial de estados."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, Index, Sequence, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid


class EstadoRifa(StrEnum):
    BORRADOR = "borrador"
    EN_REVISION = "en_revision"
    DEVUELTA = "devuelta"  # «Con observaciones» para el rifador
    RECHAZADA = "rechazada"
    APROBADA = "aprobada"  # aprobación interna; el rifador la ve como «En revisión»
    RADICADA = "radicada"
    AUTORIZADA = "autorizada"
    EN_VENTA = "en_venta"
    VENTAS_CERRADAS = "ventas_cerradas"
    GANADOR_NO_VENDIDO = "ganador_no_vendido"
    SORTEADA = "sorteada"
    PREMIO_ENTREGADO = "premio_entregado"  # flujo de entrega: fuera del alcance de esta entrega
    LIQUIDADA = "liquidada"
    CANCELADA = "cancelada"


E = EstadoRifa
MAQUINA_RIFA = MaquinaEstados[EstadoRifa](
    "la rifa",
    {
        E.BORRADOR: [E.EN_REVISION, E.CANCELADA],
        E.EN_REVISION: [E.APROBADA, E.DEVUELTA, E.RECHAZADA],
        E.DEVUELTA: [E.EN_REVISION, E.CANCELADA],
        # Segunda ronda: desistir del trámite (A5) devuelve la rifa al rifador; el operador puede pedir observaciones.
        E.APROBADA: [E.RADICADA, E.DEVUELTA],
        E.RADICADA: [E.AUTORIZADA, E.RECHAZADA, E.DEVUELTA],
        E.AUTORIZADA: [E.EN_VENTA],
        # P3: una rifa en venta, cerrada o con ganador no vendido se puede cancelar con devolución a compradores
        # (la devolución la abre dinero_entrega al oír «rifa.estado_cambiado»).
        E.EN_VENTA: [E.VENTAS_CERRADAS, E.CANCELADA],
        E.VENTAS_CERRADAS: [E.SORTEADA, E.GANADOR_NO_VENDIDO, E.CANCELADA],
        # Regla configurable «se sortea de nuevo»: puede volver a salir un número no vendido.
        E.GANADOR_NO_VENDIDO: [E.SORTEADA, E.GANADOR_NO_VENDIDO, E.CANCELADA],
        # Corrección del resultado con doble aprobación (A6): puede resultar que el número no se vendió.
        E.SORTEADA: [E.PREMIO_ENTREGADO, E.GANADOR_NO_VENDIDO],
        E.PREMIO_ENTREGADO: [E.LIQUIDADA],
        # Reapertura con doble aprobación (A4): vuelve a revisión.
        E.RECHAZADA: [E.EN_REVISION],
        E.LIQUIDADA: [],
        E.CANCELADA: [],
    },
)

# Estado que ve el rifador (pantalla R13 y «Mis rifas»), según rifa/COMUN.md.
ESTADO_VISIBLE_RIFADOR: dict[str, str] = {
    E.BORRADOR: "Borrador",
    E.EN_REVISION: "En revisión",
    E.DEVUELTA: "Con observaciones",
    E.RECHAZADA: "Rechazada",
    E.APROBADA: "En revisión",
    E.RADICADA: "Radicada",
    E.AUTORIZADA: "Autorizada",
    E.EN_VENTA: "En venta",
    E.VENTAS_CERRADAS: "Ventas cerradas",
    E.GANADOR_NO_VENDIDO: "Ventas cerradas",
    E.SORTEADA: "Sorteada",
    E.PREMIO_ENTREGADO: "Premio entregado",
    E.LIQUIDADA: "Liquidada",
    E.CANCELADA: "Cancelada",
}


class ModoPoliza(StrEnum):
    ALIADA = "aliada"  # se cotiza y paga con la aseguradora aliada, junto con los derechos
    PROPIA = "propia"  # el rifador sube una póliza que ya tiene


class TipoEvidencia(StrEnum):
    FACTURA = "factura"
    SERIAL = "serial"
    PROPIEDAD = "propiedad"
    FOTO = "foto"
    VIDEO = "video"


CODIGO_RIFA_SEQ = Sequence("rifa_codigo_seq", start=200)


class Rifa(Base):
    __tablename__ = "rifas"
    __table_args__ = (
        check_enum("estado", EstadoRifa),
        check_enum("poliza_modo", ModoPoliza),
        CheckConstraint("valor_premio IS NULL OR valor_premio > 0", name="valor_premio_positivo"),
        CheckConstraint("precio_boleto IS NULL OR precio_boleto > 0", name="precio_positivo"),
        CheckConstraint("modo_operador IN ('simulado', 'aliado', 'propio')", name="modo_operador_valido"),
        Index("ix_rifas_rifador_estado", "rifador_id", "estado"),
        Index("ix_rifas_estado_sorteo", "estado", "fecha_sorteo"),
        Index("ix_rifas_envio", "rifador_id", "enviada_en", postgresql_where=text("enviada_en IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(12),
        unique=True,
        nullable=False,
        server_default=text("'RF-' || lpad(nextval('rifa_codigo_seq')::text, 5, '0')"),
    )
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("perfiles_rifador.usuario_id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(24), nullable=False, default=EstadoRifa.BORRADOR)
    # El modo del operador queda grabado al crearla: una rifa que nació con un modo termina con él.
    modo_operador: Mapped[str] = mapped_column(String(16), nullable=False)

    # R7 · Premio
    nombre_premio: Mapped[str | None] = mapped_column(String(60))
    categoria: Mapped[str | None] = mapped_column(String(60))
    descripcion: Mapped[str | None] = mapped_column(String(600))
    valor_premio: Mapped[int | None]

    # R8 · Números y precio
    # Tamaño del catálogo configurable `tamanos_rifa` (100, 1.000, 10.000, 100.000…).
    cantidad_boletos: Mapped[int | None] = mapped_column(ForeignKey("tamanos_rifa.cantidad"))
    precio_boleto: Mapped[int | None]

    # R9 · Sorteo
    loteria_codigo: Mapped[str | None] = mapped_column(ForeignKey("loterias.codigo"))
    fecha_sorteo: Mapped[datetime | None]
    cierre_ventas_en: Mapped[datetime | None]

    # R11 · Póliza
    poliza_modo: Mapped[str | None] = mapped_column(String(16))
    poliza_aseguradora: Mapped[str | None] = mapped_column(String(120))
    poliza_numero: Mapped[str | None] = mapped_column(String(40))
    poliza_valor_asegurado: Mapped[int | None]
    poliza_vigente_hasta: Mapped[date | None]
    poliza_documento_ref: Mapped[str | None] = mapped_column(String(120))

    # R12 · Pagos previos (valores congelados al pagar)
    derechos_pagados: Mapped[int | None]
    comision_pagada: Mapped[int | None]
    poliza_pagada: Mapped[int | None]
    comprobante_derechos: Mapped[str | None] = mapped_column(String(40))
    pago_previo_referencia: Mapped[str | None] = mapped_column(String(40))
    # Parámetros vigentes al pagar (porcentajes, regla de no vendido...). La liquidación usa estos.
    parametros_congelados: Mapped[dict[str, Any] | None] = mapped_column(JSONB)

    # R13 · Revisión y autorización
    observaciones: Mapped[str | None] = mapped_column(Text)
    radicado: Mapped[str | None] = mapped_column(String(40))
    numero_autorizacion: Mapped[str | None] = mapped_column(String(60))
    autorizada_en: Mapped[datetime | None]

    # Fechas del ciclo
    enviada_en: Mapped[datetime | None]  # primer envío a revisión: cuenta para el cupo mensual
    publicada_en: Mapped[datetime | None]
    ventas_cerradas_en: Mapped[datetime | None]
    creada_en: Mapped[datetime] = creado_en()
    actualizada_en: Mapped[datetime] = creado_en()

    @property
    def total_emitido(self) -> int | None:
        if self.cantidad_boletos is None or self.precio_boleto is None:
            return None
        return self.cantidad_boletos * self.precio_boleto


class EvidenciaRifa(Base):
    __tablename__ = "evidencias_rifa"
    __table_args__ = (check_enum("tipo", TipoEvidencia),)

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), index=True)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    # Referencia opaca al archivo (en ensayo, un nombre simulado: no se suben archivos reales aún).
    archivo_ref: Mapped[str] = mapped_column(String(160), nullable=False)
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)  # VIN, serial, factura...
    orden: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    creada_en: Mapped[datetime] = creado_en()


class HistorialEstadoRifa(Base):
    __tablename__ = "historial_estados_rifa"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), index=True)
    desde: Mapped[str | None] = mapped_column(String(24))
    hacia: Mapped[str] = mapped_column(String(24), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    motivo: Mapped[str | None] = mapped_column(Text)
    ocurrido_en: Mapped[datetime] = mapped_column(nullable=False)
