"""Tablas del módulo respaldo (prefijo `res_`): el respaldo de entrega de cada rifa y los casos en que Clover responde.

El respaldo NO es un seguro ni una póliza: es un compromiso de Clover S.A.S. con quien gane. Dinero en pesos enteros; la
plata que se mueve queda en el libro de doble partida de `pagos`, aquí solo está de dónde salió.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Index, Sequence, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid


class EstadoRespaldo(StrEnum):
    PENDIENTE = "pendiente"  # falta que el rifador firme el compromiso
    FIRMADO = "firmado"  # se activa al publicar
    ACTIVO = "activo"
    POR_VENCER = "por_vencer"  # faltan pocos días para el límite de entrega
    EN_USO = "en_uso"  # quien ganó pidió que Clover responda
    COMPRA_APROBADA = "compra_aprobada"  # dos personas: la compra ya no se cancela
    ENTREGADO_POR_CLOVER = "entregado_por_clover"
    CERRADO = "cerrado"  # el rifador cumplió
    ANULADO = "anulado"  # la rifa se canceló


_R = EstadoRespaldo
VIGENTES = {_R.ACTIVO, _R.POR_VENCER, _R.EN_USO, _R.COMPRA_APROBADA}
FINALES = {_R.ENTREGADO_POR_CLOVER, _R.CERRADO, _R.ANULADO}
MAQUINA_RESPALDO = MaquinaEstados[EstadoRespaldo](
    "el respaldo",
    {
        _R.PENDIENTE: [_R.FIRMADO, _R.ANULADO],
        _R.FIRMADO: [_R.PENDIENTE, _R.ACTIVO, _R.ANULADO],  # vuelve a pendiente si cambian los premios
        _R.ACTIVO: [_R.POR_VENCER, _R.EN_USO, _R.CERRADO, _R.ENTREGADO_POR_CLOVER, _R.ANULADO],
        _R.POR_VENCER: [_R.ACTIVO, _R.EN_USO, _R.CERRADO, _R.ENTREGADO_POR_CLOVER, _R.ANULADO],
        # Un combo puede tener más premios por entregar: al resolver uno, el respaldo sigue activo por los demás.
        _R.EN_USO: [
            _R.COMPRA_APROBADA,
            _R.ACTIVO,
            _R.POR_VENCER,
            _R.CERRADO,
            _R.ENTREGADO_POR_CLOVER,
            _R.ANULADO,
        ],
        _R.COMPRA_APROBADA: [_R.ENTREGADO_POR_CLOVER, _R.ACTIVO, _R.POR_VENCER, _R.EN_USO],
        _R.ENTREGADO_POR_CLOVER: [],
        _R.CERRADO: [],
        _R.ANULADO: [],
    },
)


class EstadoPolizaPropia(StrEnum):
    EN_REVISION = "en_revision"
    ACEPTADA = "aceptada"
    RECHAZADA = "rechazada"


class Respaldo(Base):
    """Uno por rifa. Su código es el mismo número de la rifa: RF-00142 → RC-00142."""

    __tablename__ = "res_respaldos"
    __table_args__ = (
        check_enum("estado", EstadoRespaldo),
        check_enum("poliza_estado", EstadoPolizaPropia),
        CheckConstraint("cubre_hasta >= 0", name="cubre_hasta_no_negativo"),
        CheckConstraint("usos >= 0", name="usos_no_negativo"),
        # Nunca vigente sin la firma de quien rifa.
        CheckConstraint(
            "estado NOT IN ('firmado', 'activo', 'por_vencer', 'en_uso', 'compra_aprobada', 'entregado_por_clover') "
            "OR firmado_en IS NOT NULL",
            name="vigente_con_firma",
        ),
        Index("ix_res_respaldos_estado", "estado"),
        Index("ix_res_respaldos_rifador", "rifador_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), unique=True, nullable=False)
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(24), nullable=False, default=EstadoRespaldo.PENDIENTE)
    cubre_hasta: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    dias_entrega: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=30)
    # El compromiso que firmó el rifador: el texto exacto y su huella.
    compromiso_version: Mapped[str | None] = mapped_column(String(16))
    compromiso_texto: Mapped[str | None] = mapped_column(Text)
    compromiso_huella: Mapped[str | None] = mapped_column(String(64))
    firmado_en: Mapped[datetime | None]
    firmado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    firmante_nombre: Mapped[str | None] = mapped_column(String(160))
    # Código de un solo uso para firmar. Solo su huella HMAC.
    codigo_firma_huella: Mapped[str | None] = mapped_column(String(64), info=SENSIBLE)
    codigo_firma_enviado_en: Mapped[datetime | None]
    codigo_firma_vence_en: Mapped[datetime | None]
    codigo_firma_intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    # Por encima del tope: dos personas aprueban un tope mayor, o el rifador trae una póliza de una aseguradora.
    tope_pedido_en: Mapped[datetime | None]
    tope_aprobado: Mapped[int | None] = mapped_column(BigInteger)
    poliza: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    poliza_estado: Mapped[str | None] = mapped_column(String(16))
    poliza_revisada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    activado_en: Mapped[datetime | None]
    cerrado_en: Mapped[datetime | None]
    usos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    motivo_final: Mapped[str | None] = mapped_column(Text)
    creado_en: Mapped[datetime] = creado_en()


class EstadoCaso(StrEnum):
    POR_LLAMAR = "por_llamar"  # se habla primero con el rifador
    POR_COTIZAR = "por_cotizar"
    ESPERA_GANADOR = "espera_ganador"  # se propuso un premio equivalente
    POR_APROBAR = "por_aprobar"
    COMPRA_APROBADA = "compra_aprobada"
    ENTREGADO = "entregado"
    CANCELADO = "cancelado"  # el rifador entregó antes de la compra


_C = EstadoCaso
CASO_ABIERTO = {_C.POR_LLAMAR, _C.POR_COTIZAR, _C.ESPERA_GANADOR, _C.POR_APROBAR, _C.COMPRA_APROBADA}
ANTES_DE_COMPRAR = CASO_ABIERTO - {_C.COMPRA_APROBADA}
MAQUINA_CASO = MaquinaEstados[EstadoCaso](
    "el caso del respaldo",
    {
        _C.POR_LLAMAR: [_C.POR_COTIZAR, _C.CANCELADO],
        _C.POR_COTIZAR: [_C.ESPERA_GANADOR, _C.POR_APROBAR, _C.CANCELADO],
        _C.ESPERA_GANADOR: [_C.POR_APROBAR, _C.POR_COTIZAR, _C.CANCELADO],
        _C.POR_APROBAR: [_C.COMPRA_APROBADA, _C.POR_COTIZAR, _C.CANCELADO],
        _C.COMPRA_APROBADA: [_C.ENTREGADO],
        _C.ENTREGADO: [],
        _C.CANCELADO: [],
    },
)


class MotivoPedido(StrEnum):
    NO_ENTREGADO = "no_entregado"
    OTRA_COSA = "otra_cosa"
    DANADO = "danado"


CASO_SEQ = Sequence("res_caso_seq", start=1)


class CasoRespaldo(Base):
    """Un uso del respaldo: quien ganó pidió que Clover responda por UN premio."""

    __tablename__ = "res_casos"
    __table_args__ = (
        check_enum("estado", EstadoCaso),
        check_enum("motivo", MotivoPedido),
        CheckConstraint("valor_compra IS NULL OR valor_compra > 0", name="valor_compra_positivo"),
        CheckConstraint("de_ventas >= 0 AND de_fondo >= 0", name="partes_no_negativas"),
        CheckConstraint("cobrado >= 0 AND cobrado <= de_fondo", name="cobrado_valido"),
        CheckConstraint(
            "estado NOT IN ('compra_aprobada', 'entregado') OR "
            "(aprobada_en IS NOT NULL AND primera_por IS NOT NULL AND segunda_por IS NOT NULL "
            "AND primera_por <> segunda_por AND de_ventas + de_fondo = valor_compra)",
            name="compra_con_dos_personas",
        ),
        Index(
            "uq_res_casos_entrega_abierto",
            "entrega_id",
            unique=True,
            postgresql_where=text("estado <> 'cancelado'"),
        ),
        Index("ix_res_casos_estado", "estado"),
        Index("ix_res_casos_respaldo", "respaldo_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'CR-' || lpad(nextval('res_caso_seq')::text, 5, '0')"),
    )
    respaldo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("res_respaldos.id"), nullable=False)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    entrega_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("de_entregas.id"), nullable=False)
    ganador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(20), nullable=False, default=EstadoCaso.POR_LLAMAR)
    motivo: Mapped[str] = mapped_column(String(16), nullable=False)
    detalle: Mapped[str | None] = mapped_column(String(500))
    direccion: Mapped[str] = mapped_column(String(200), nullable=False, info=SENSIBLE)
    pedido_en: Mapped[datetime] = mapped_column(nullable=False)
    cotizacion: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    cotizado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    valor_compra: Mapped[int | None] = mapped_column(BigInteger)
    respuesta_ganador: Mapped[str | None] = mapped_column(String(16))  # acepta | espera
    respuesta_en: Mapped[datetime | None]
    aprobacion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("aprobaciones.id"))
    primera_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    segunda_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aprobada_en: Mapped[datetime | None]
    # De dónde salió la plata: primero lo vendido en la rifa y, si no alcanza, el fondo de respaldo.
    de_ventas: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    de_fondo: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    cobrado: Mapped[int] = mapped_column(
        BigInteger, nullable=False, default=0
    )  # lo que el rifador ya devolvió al fondo
    cita_fecha: Mapped[date | None]
    cita_franja: Mapped[str | None] = mapped_column(String(16))
    recibido_en: Mapped[datetime | None]
    entregado_en: Mapped[datetime | None]
    entregado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    factura_ref: Mapped[str | None] = mapped_column(String(40))
    cancelado_en: Mapped[datetime | None]
    cancelado_motivo: Mapped[str | None] = mapped_column(Text)


class ResultadoLlamada(StrEnum):
    VA_A_ENTREGAR = "va_a_entregar"
    NO_VA_A_ENTREGAR = "no_va_a_entregar"
    NO_CONTESTO = "no_contesto"


class LlamadaRespaldo(Base):
    """Cada intento de hablar con el rifador antes de comprar."""

    __tablename__ = "res_llamadas"
    __table_args__ = (check_enum("resultado", ResultadoLlamada),)

    id: Mapped[uuid.UUID] = id_uuid()
    caso_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("res_casos.id"), nullable=False, index=True)
    resultado: Mapped[str] = mapped_column(String(20), nullable=False)
    nota: Mapped[str | None] = mapped_column(String(500))
    hecha_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    hecha_en: Mapped[datetime] = mapped_column(nullable=False)


class CobroRespaldo(Base):
    """Lo que el rifador le devuelve al fondo. La referencia del pago es única: repetirla no cobra dos veces."""

    __tablename__ = "res_cobros"
    __table_args__ = (CheckConstraint("valor > 0", name="valor_positivo"),)

    id: Mapped[uuid.UUID] = id_uuid()
    caso_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("res_casos.id"), nullable=False, index=True)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    referencia: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    registrado_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    registrado_en: Mapped[datetime] = mapped_column(nullable=False)
