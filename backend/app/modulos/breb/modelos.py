"""Pagar con la llave Bre-B: la llave de Clover, los correos que avisan, lo que se espera y lo que llegó.

La base cuida lo que no se puede romper con dos compras o dos correos a la vez: no hay dos pagos esperando el mismo
valor en la misma llave, un mismo correo o comprobante no cuenta dos veces, y una transferencia paga un solo cobro."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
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
from app.core.modelos_comunes import SENSIBLE, check_enum, id_uuid


class EstadoLlave(StrEnum):
    ACTIVA = "activa"
    RETIRADA = "retirada"  # la reemplazó otra: lo que ya se esperaba en ella se sigue esperando


class BrebLlave(Base):
    """A dónde se transfiere. Nace cuando otra persona aprueba el pedido (`breb.llave`). El QR es lo que trae el del
    banco, tal cual: aquí no se arma ninguno."""

    __tablename__ = "breb_llaves"
    __table_args__ = (
        check_enum("estado", EstadoLlave),
        Index("uq_breb_llaves_activa", "estado", unique=True, postgresql_where=text("estado = 'activa'")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    llave: Mapped[str] = mapped_column(String(64), nullable=False)
    titular: Mapped[str] = mapped_column(String(120), nullable=False)
    banco: Mapped[str] = mapped_column(String(32), nullable=False)
    cuenta_final: Mapped[str | None] = mapped_column(String(4))  # si el banco avisa con la cuenta y no con la llave
    qr_texto: Mapped[str | None] = mapped_column(Text)
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoLlave.ACTIVA)
    propuesta_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    propuesta_en: Mapped[datetime] = mapped_column(nullable=False)
    aprobada_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    aprobada_en: Mapped[datetime] = mapped_column(nullable=False)
    retirada_en: Mapped[datetime | None]


class EstadoCorreo(StrEnum):
    POR_PROBAR = "por_probar"  # se creó la regla o falta; todavía no llega la transferencia de prueba
    PROBADO = "probado"  # falta que lo apruebe otra persona
    ACTIVO = "activo"  # lo aprobó otra persona: sus avisos confirman pagos
    DESCONECTADO = "desconectado"


_C = EstadoCorreo
MAQUINA_CORREO = MaquinaEstados[EstadoCorreo](
    "el correo del banco",
    {
        _C.POR_PROBAR: [_C.PROBADO, _C.DESCONECTADO],
        _C.PROBADO: [_C.ACTIVO, _C.DESCONECTADO],
        _C.ACTIVO: [_C.DESCONECTADO],
        _C.DESCONECTADO: [],
    },
)


class BrebCorreo(Base):
    """Un correo donde el banco avisa y que reenvía a Clover. Clover no entra a él ni conoce su clave."""

    __tablename__ = "breb_correos"
    __table_args__ = (
        check_enum("estado", EstadoCorreo),
        CheckConstraint("proveedor IN ('gmail', 'outlook')", name="proveedor_valido"),
        CheckConstraint("destino_tipo IN ('llave', 'cuenta')", name="destino_valido"),
        Index(
            "uq_breb_correos_conectado",
            "correo",
            "banco",
            "destino",
            unique=True,
            postgresql_where=text("estado <> 'desconectado'"),
        ),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    correo: Mapped[str] = mapped_column(String(254), nullable=False)  # en minúsculas
    proveedor: Mapped[str] = mapped_column(String(12), nullable=False)
    dueno: Mapped[str | None] = mapped_column(String(120))  # de quién es ese correo
    banco: Mapped[str] = mapped_column(String(32), nullable=False)
    destino_tipo: Mapped[str] = mapped_column(String(8), nullable=False)
    destino: Mapped[str] = mapped_column(String(64), nullable=False)  # la llave, o los últimos 4 de la cuenta
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoCorreo.POR_PROBAR)
    conectado_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    conectado_en: Mapped[datetime] = mapped_column(nullable=False)
    codigo_gmail: Mapped[str | None] = mapped_column(String(12))
    codigo_en: Mapped[datetime | None]
    probado_en: Mapped[datetime | None]
    prueba_hora: Mapped[datetime | None]  # la hora que dijo el banco
    aprobado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aprobado_en: Mapped[datetime | None]
    desconectado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    desconectado_en: Mapped[datetime | None]
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    motivo_detalle: Mapped[str | None] = mapped_column(String(500))
    ultimo_aviso_en: Mapped[datetime | None]
    ultimo_valor: Mapped[int | None] = mapped_column(BigInteger)


class EstadoCobro(StrEnum):
    ESPERANDO = "esperando"
    REVISION = "revision"  # llegó otro valor: una persona decide y los números siguen apartados
    PAGADO = "pagado"
    VENCIDO = "vencido"  # se acabó el tiempo; si la plata llega después, se ve si los números siguen libres
    CERRADO = "cerrado"  # la persona eligió otra forma de pagar, canceló o no llegó nada


class BrebCobro(Base):
    """Lo que se espera de un pago: un valor que nadie más está esperando en esa llave."""

    __tablename__ = "breb_cobros"
    __table_args__ = (
        check_enum("estado", EstadoCobro),
        CheckConstraint("descuento BETWEEN 1 AND 99", name="descuento_valido"),
        CheckConstraint("valor > 0 AND valor = precio - descuento", name="valor_cuadra"),
        Index(
            "uq_breb_cobros_esperando",
            "llave_id",
            "valor",
            unique=True,
            postgresql_where=text("estado = 'esperando'"),
        ),
        Index("ix_breb_cobros_valor", "llave_id", "valor", "creado_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    pago_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("pagos.id"), unique=True, nullable=False)
    llave_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("breb_llaves.id"), nullable=False)
    precio: Mapped[int] = mapped_column(BigInteger, nullable=False)
    descuento: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoCobro.ESPERANDO)
    creado_en: Mapped[datetime] = mapped_column(nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    avisado_en: Mapped[datetime | None]  # tocó «Ya transferí»
    hasta: Mapped[datetime] = mapped_column(nullable=False)  # hasta cuándo se le guardan los números
    pidio_devolucion_en: Mapped[datetime | None]
    # A dónde se le devuelve, si hay que devolverle: [llave de la bóveda, nonce, datos]
    llave_devolucion: Mapped[list[str] | None] = mapped_column(JSONB, info=SENSIBLE)
    llave_tapada: Mapped[str | None] = mapped_column(String(80))


class EstadoTransferencia(StrEnum):
    CONFIRMADA = "confirmada"  # pagó un cobro (si llegó tarde y ya no había números, el pago queda por devolver)
    POR_IDENTIFICAR = "por_identificar"
    VALOR_DISTINTO = "valor_distinto"
    SOSPECHOSA = "sospechosa"
    PRUEBA = "prueba"  # la de $ 1.000 al conectar un correo
    REPETIDA = "repetida"
    POR_DEVOLVER = "por_devolver"
    DEVUELTA = "devuelta"
    DESCARTADA = "descartada"


_T = EstadoTransferencia
MAQUINA_TRANSFERENCIA = MaquinaEstados[EstadoTransferencia](
    "la transferencia",
    {
        _T.CONFIRMADA: [],
        # Nace así, y si es la de prueba o de un pago con otro valor, pasa ahí mismo.
        _T.POR_IDENTIFICAR: [_T.CONFIRMADA, _T.PRUEBA, _T.VALOR_DISTINTO, _T.POR_DEVOLVER],
        _T.VALOR_DISTINTO: [_T.CONFIRMADA, _T.POR_DEVOLVER],
        _T.PRUEBA: [_T.POR_DEVOLVER],
        _T.SOSPECHOSA: [_T.DESCARTADA],
        _T.REPETIDA: [],
        _T.POR_DEVOLVER: [_T.DEVUELTA],
        _T.DEVUELTA: [],
        _T.DESCARTADA: [],
    },
)


class BrebTransferencia(Base):
    """Plata que el banco dice que entró. De su correo solo queda valor, hora, comprobante y nombre: el texto corto de
    los sospechosos se borra a los 30 días. `confiable`: pasó la firma, el remitente y el destino. Los demás no cuentan
    plata ni ocupan el comprobante: si no, un correo falso le quitaría el puesto al verdadero."""

    __tablename__ = "breb_transferencias"
    __table_args__ = (
        check_enum("estado", EstadoTransferencia),
        CheckConstraint("origen IN ('correo', 'extracto')", name="origen_valido"),
        CheckConstraint("NOT confiable OR valor > 0", name="valor_positivo"),
        Index("uq_breb_transferencias_mensaje", "mensaje", unique=True, postgresql_where=text("confiable")),
        Index("uq_breb_transferencias_huella", "huella", unique=True, postgresql_where=text("confiable")),
        Index(
            "uq_breb_transferencias_comprobante",
            "banco",
            "comprobante",
            unique=True,
            postgresql_where=text("confiable"),
        ),
        Index("ix_breb_transferencias_estado", "estado", "leida_en"),
        Index("ix_breb_transferencias_hora", "hora"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    origen: Mapped[str] = mapped_column(String(8), nullable=False, default="correo")
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    confiable: Mapped[bool] = mapped_column(Boolean, nullable=False)
    banco: Mapped[str | None] = mapped_column(String(32))
    correo_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("breb_correos.id"), index=True)
    llave_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("breb_llaves.id"))
    valor: Mapped[int | None] = mapped_column(BigInteger)
    hora: Mapped[datetime] = mapped_column(nullable=False)  # la que dice el banco
    leida_en: Mapped[datetime] = mapped_column(nullable=False)
    comprobante: Mapped[str | None] = mapped_column(String(64))
    nombre: Mapped[str | None] = mapped_column(String(120))
    banco_origen: Mapped[str | None] = mapped_column(String(60))  # el de quien paga, si el aviso lo dice
    tarde: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    revisiones: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    motivo: Mapped[str | None] = mapped_column(String(300))
    texto: Mapped[str | None] = mapped_column(String(600))  # solo de las sospechosas, 30 días
    remitente: Mapped[str | None] = mapped_column(String(254))
    buzon_id: Mapped[str | None] = mapped_column(
        String(300), unique=True
    )  # el archivo del que salió: no se lee otra vez
    mensaje: Mapped[str | None] = mapped_column(String(64))  # huella del Message-ID
    huella: Mapped[str | None] = mapped_column(String(64))  # huella de lo que firmó el banco
    # De quién parece ser, o a quién pagó.
    pago_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("pagos.id"), index=True)
    atendida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    atendida_en: Mapped[datetime | None]
    caso: Mapped[str | None] = mapped_column(String(16))
    # Comparación con el extracto
    en_extracto_en: Mapped[datetime | None]
    no_aparece_desde: Mapped[datetime | None]
    aclarada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class BrebExtracto(Base):
    __tablename__ = "breb_extractos"
    __table_args__ = (CheckConstraint("desde <= hasta", name="lapso_valido"),)

    id: Mapped[uuid.UUID] = id_uuid()
    llave_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("breb_llaves.id"), nullable=False)
    banco: Mapped[str] = mapped_column(String(32), nullable=False)
    desde: Mapped[date] = mapped_column(nullable=False)
    hasta: Mapped[date] = mapped_column(nullable=False)
    huella: Mapped[str] = mapped_column(String(64), nullable=False)
    movimientos: Mapped[int] = mapped_column(nullable=False)
    subido_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    subido_en: Mapped[datetime] = mapped_column(nullable=False)


class BrebMovimiento(Base):
    """Una entrada de plata del extracto. El archivo no se guarda."""

    __tablename__ = "breb_movimientos"
    __table_args__ = (
        UniqueConstraint("llave_id", "huella"),
        CheckConstraint("valor > 0", name="valor_positivo"),
        Index("ix_breb_movimientos_dia", "llave_id", "dia"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    extracto_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("breb_extractos.id"), nullable=False)
    llave_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("breb_llaves.id"), nullable=False)
    dia: Mapped[date] = mapped_column(nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    comprobante: Mapped[str | None] = mapped_column(String(64))
    nombre: Mapped[str | None] = mapped_column(String(120))
    huella: Mapped[str] = mapped_column(String(64), nullable=False)
    transferencia_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("breb_transferencias.id"), unique=True)


class BrebNoche(Base):
    """Cuándo se comparó cada día con el extracto."""

    __tablename__ = "breb_noches"

    dia: Mapped[date] = mapped_column(primary_key=True)
    comparada_en: Mapped[datetime] = mapped_column(nullable=False)
    sin_extracto: Mapped[bool] = mapped_column(Boolean, nullable=False)
