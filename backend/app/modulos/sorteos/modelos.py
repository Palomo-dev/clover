"""Sorteos y cuentas: reporte previo al cierre, sorteo por lotería con resultado en dos fuentes,
y liquidación."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    LargeBinary,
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


class Duda(StrEnum):
    """Por qué Clover no confirmó solo y espera a una persona."""

    NO_COINCIDEN = "no_coinciden"  # las dos fuentes no dicen lo mismo
    UNA_FUENTE = "una_fuente"  # solo respondió una
    SIN_LECTURA = "sin_lectura"  # no respondió ninguna: una persona escribe el resultado y otra lo confirma
    OTRO_DIA = "otro_dia"  # la lotería jugó un día distinto al de la rifa
    POR_CONFIRMAR = "por_confirmar"  # una persona lo escribió y falta que otra lo confirme


class ConfirmadoComo(StrEnum):
    CLOVER = "clover"  # las dos fuentes, leídas por Clover, dicen lo mismo
    UNA_PERSONA = "una_persona"  # una persona resolvió la duda con lo que leyó Clover
    PERSONAS = "personas"  # lo escribieron personas y lo confirmó otra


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
        check_enum("duda", Duda, "duda_valida"),
        check_enum("confirmado_como", ConfirmadoComo),
        Index(
            "ix_sorteos_por_jugar",
            "loteria_codigo",
            "fecha_sorteo",
            postgresql_where=text("estado = 'programado' AND tipo = 'loteria'"),
        ),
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
    # Con lotería: qué duda espera a una persona y desde cuándo. Las pone y las quita `lectura.revisar`.
    duda: Mapped[str | None] = mapped_column(String(20))
    duda_desde: Mapped[datetime | None]
    confirmado_como: Mapped[str | None] = mapped_column(String(16))
    # Lecturas de otro día que una persona dijo que no son de este sorteo.
    lecturas_descartadas: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'")
    )
    creado_en: Mapped[datetime] = creado_en()


class LecturaResultado(Base):
    """Lo que Clover leyó en la página de una lotería, con la copia de la página tal como estaba. Sirve para todas las
    rifas de ese sorteo. No se edita: si la página cambia el número, es otra lectura."""

    __tablename__ = "lecturas_resultado"
    __table_args__ = (
        CheckConstraint("fuente IN (1, 2)", name="fuente_valida"),
        Index("ix_lecturas_resultado_loteria_fecha", "loteria_codigo", "fecha_sorteo", "fuente", "leida_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    loteria_codigo: Mapped[str] = mapped_column(ForeignKey("loterias.codigo"), nullable=False)
    fuente: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    nombre_fuente: Mapped[str] = mapped_column(String(120), nullable=False)
    url: Mapped[str] = mapped_column(String(300), nullable=False)
    fecha_sorteo: Mapped[date] = mapped_column(nullable=False)  # el día que jugó, según la página
    numero_premio_mayor: Mapped[str] = mapped_column(String(4), nullable=False)
    serie: Mapped[str] = mapped_column(String(3), nullable=False)
    numero_sorteo: Mapped[str | None] = mapped_column(String(12))
    texto: Mapped[str] = mapped_column(Text, nullable=False)  # el pedazo de la página con el resultado
    copia: Mapped[bytes] = mapped_column(LargeBinary, nullable=False, deferred=True)  # la página entera, en gzip
    copia_sha256: Mapped[str] = mapped_column(String(64), nullable=False)  # de la página sin comprimir
    leida_en: Mapped[datetime] = mapped_column(nullable=False)


class OrigenCaptura(StrEnum):
    PERSONA = "persona"
    CLOVER = "clover"


class CapturaResultado(Base):
    """Resultado oficial de una fuente. Si las dos las leyó Clover y dicen lo mismo, Clover confirma solo. Si las
    escribieron personas, son dos personas distintas y confirma una tercera. La fuente 3 es el número que escribe una
    persona cuando ninguna de las dos sirve: lo confirma otra."""

    __tablename__ = "capturas_resultado"
    __table_args__ = (
        UniqueConstraint("sorteo_id", "fuente", name="uq_capturas_sorteo_fuente"),
        CheckConstraint("fuente IN (1, 2, 3)", name="fuente_valida"),
        CheckConstraint(
            "(origen = 'persona' AND capturado_por IS NOT NULL) OR (origen = 'clover' AND lectura_id IS NOT NULL)",
            name="origen_valido",
        ),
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
    origen: Mapped[str] = mapped_column(
        String(8), nullable=False, default=OrigenCaptura.PERSONA, server_default="persona"
    )
    lectura_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("lecturas_resultado.id"))
    capturado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))  # vacía si la leyó Clover
    capturado_en: Mapped[datetime] = mapped_column(nullable=False)


class EstadoCambioFecha(StrEnum):
    APLICADO = "aplicado"
    DESCARTADO = "descartado"  # Clover propuso otra fecha y una persona dijo que la de la rifa está bien


class CambioFechaSorteo(Base):
    """El sorteo de una rifa con lotería pasó para otro día. `rifas.fecha_sorteo` queda con la nueva; aquí, la de
    antes. Con autorización lo pide una persona y lo firma otra (`aprobaciones`, «sorteo.cambiar_fecha»)."""

    __tablename__ = "cambios_fecha_sorteo"
    __table_args__ = (
        check_enum("estado", EstadoCambioFecha),
        CheckConstraint(
            "estado <> 'aplicado' OR (despues IS NOT NULL AND motivo IS NOT NULL)", name="aplicado_completo"
        ),
        Index("ix_cambios_fecha_sorteo_rifa", "rifa_id", "hecho_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    antes: Mapped[datetime] = mapped_column(nullable=False)
    despues: Mapped[datetime | None]
    intento: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1, server_default=text("1"))
    motivo: Mapped[str | None] = mapped_column(Text)  # lo leen los compradores
    enlace: Mapped[str | None] = mapped_column(String(300))  # el aviso de la lotería
    acto: Mapped[str | None] = mapped_column(String(80))
    aprobacion: Mapped[str | None] = mapped_column(String(20))
    pedido_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    hecho_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    hecho_en: Mapped[datetime] = mapped_column(nullable=False)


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
