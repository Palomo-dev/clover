"""Sorteos y cuentas: reporte previo al cierre, sorteo por lotería con resultado en dos fuentes,
y liquidación."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid
from app.modulos.rifas.modelos import TipoSorteo


class EstadoSorteo(StrEnum):
    PROGRAMADO = "programado"
    CONFIRMADO = "confirmado"


MAQUINA_SORTEO = MaquinaEstados[EstadoSorteo](
    "el sorteo",
    {EstadoSorteo.PROGRAMADO: [EstadoSorteo.CONFIRMADO], EstadoSorteo.CONFIRMADO: []},
)


class ResultadoSorteo(StrEnum):
    GANADOR_VENDIDO = "ganador_vendido"
    GANADOR_NO_VENDIDO = "ganador_no_vendido"


class ReporteVentas(Base):
    """Reporte previo al sorteo: emitidos, vendidos, no vendidos y anulados al cerrar ventas."""

    __tablename__ = "reportes_ventas"

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), unique=True, nullable=False)
    emitidos: Mapped[int] = mapped_column(nullable=False)
    vendidos: Mapped[int] = mapped_column(nullable=False)
    no_vendidos: Mapped[int] = mapped_column(nullable=False)
    anulados: Mapped[int] = mapped_column(nullable=False)
    recaudo: Mapped[int] = mapped_column(nullable=False)
    radicado_operador: Mapped[str | None] = mapped_column(String(40))
    generado_en: Mapped[datetime] = mapped_column(nullable=False)
    generado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class Sorteo(Base):
    """Un intento de sorteo de una rifa. Si el ganador no se vendió, se crea el intento siguiente."""

    __tablename__ = "sorteos"
    __table_args__ = (
        check_enum("estado", EstadoSorteo),
        check_enum("resultado", ResultadoSorteo),
        check_enum("tipo", TipoSorteo),
        CheckConstraint("(tipo = 'loteria') = (loteria_codigo IS NOT NULL)", name="loteria_segun_tipo"),
        UniqueConstraint("rifa_id", "intento", name="uq_sorteos_rifa_intento"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, index=True)
    intento: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False, default=TipoSorteo.LOTERIA, server_default="loteria")
    loteria_codigo: Mapped[str | None] = mapped_column(ForeignKey("loterias.codigo"))  # vacía con número aleatorio
    fecha_sorteo: Mapped[datetime] = mapped_column(nullable=False)
    cifras: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    # Regla del tamaño con la que se arma el ganador (copiada al crear el sorteo).
    regla: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoSorteo.PROGRAMADO)
    numero_premio_mayor: Mapped[str | None] = mapped_column(String(8))
    serie: Mapped[str | None] = mapped_column(String(8))
    numero_ganador: Mapped[int | None]
    # Con número aleatorio: la transacción que trajo el número (§15.2.8 y §15.2.12).
    transaccion: Mapped[str | None] = mapped_column(String(130))
    resultado: Mapped[str | None] = mapped_column(String(24))
    boleto_ganador_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("boletos.id"))
    confirmado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    confirmado_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class CapturaResultado(Base):
    """Resultado oficial copiado de una fuente. Hacen falta dos fuentes que coincidan, capturadas por
    personas distintas, y una tercera persona que confirma."""

    __tablename__ = "capturas_resultado"
    __table_args__ = (
        UniqueConstraint("sorteo_id", "fuente", name="uq_capturas_sorteo_fuente"),
        CheckConstraint("fuente IN (1, 2)", name="fuente_valida"),
        CheckConstraint("numero_premio_mayor ~ '^[0-9]{4}$'", name="numero_cuatro_cifras"),
        CheckConstraint("serie ~ '^[0-9]{3}$'", name="serie_tres_cifras"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    sorteo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sorteos.id"), nullable=False, index=True)
    fuente: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    nombre_fuente: Mapped[str] = mapped_column(String(120), nullable=False)
    numero_premio_mayor: Mapped[str] = mapped_column(String(4), nullable=False)
    serie: Mapped[str] = mapped_column(String(3), nullable=False)
    evidencia_ref: Mapped[str] = mapped_column(String(200), nullable=False)
    # Segunda ronda (A6): número y fecha del sorteo según la lotería, y si se pidió capturar de nuevo.
    numero_sorteo_loteria: Mapped[str | None] = mapped_column(String(12))
    fecha_sorteo_loteria: Mapped[date | None]
    nueva_captura_pedida_en: Mapped[datetime | None]
    nueva_captura_pedida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    nueva_captura_nota: Mapped[str | None] = mapped_column(Text)
    capturado_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    capturado_en: Mapped[datetime] = mapped_column(nullable=False)


class EstadoDesembolso(StrEnum):
    ESPERA_ENTREGA = "espera_entrega"  # se desembolsa solo con la entrega del premio registrada
    PENDIENTE_APROBACION = "pendiente_aprobacion"
    TRANSFERIDO = "transferido"


class Liquidacion(Base):
    __tablename__ = "liquidaciones"
    __table_args__ = (
        check_enum("estado_desembolso", EstadoDesembolso),
        CheckConstraint("desembolso >= 0", name="desembolso_no_negativo"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), unique=True, nullable=False)
    boletos_vendidos: Mapped[int] = mapped_column(nullable=False)
    ventas: Mapped[int] = mapped_column(nullable=False)
    costo_pasarela: Mapped[int] = mapped_column(nullable=False)
    derechos_pagados: Mapped[int] = mapped_column(nullable=False)
    derechos_causados: Mapped[int] = mapped_column(nullable=False)
    devolucion_derechos: Mapped[int] = mapped_column(nullable=False)
    comision_pagada: Mapped[int] = mapped_column(nullable=False)
    comision_causada: Mapped[int] = mapped_column(nullable=False)
    devolucion_comision: Mapped[int] = mapped_column(nullable=False)
    # Comisión que se descuenta al liquidar («Verificada por Clover» no la paga por adelantado).
    comision_descontada: Mapped[int] = mapped_column(nullable=False, default=0, server_default=text("0"))
    poliza_pagada: Mapped[int] = mapped_column(nullable=False)
    desembolso: Mapped[int] = mapped_column(nullable=False)
    pagado_por_adelantado: Mapped[int] = mapped_column(nullable=False)
    neto_despues_de_costos: Mapped[int] = mapped_column(nullable=False)
    parametros: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    estado_desembolso: Mapped[str] = mapped_column(String(24), nullable=False)
    nota: Mapped[str | None] = mapped_column(Text)
    calculada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    calculada_en: Mapped[datetime] = mapped_column(nullable=False)
    creada_en: Mapped[datetime] = creado_en()
