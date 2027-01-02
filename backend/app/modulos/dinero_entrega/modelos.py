"""Tablas del módulo dinero_entrega (prefijo `de_`): entrega del premio, verificación del ganador, actas,
desembolsos, devoluciones, conciliación, contracargos, avisos externos e índice de idempotencia del libro.

Dinero en pesos enteros. Estados con máquina explícita en código y CHECK en la base.
Columnas sensibles marcadas con `info=SENSIBLE` (referencias de identidad, dirección de entrega).
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Index,
    Sequence,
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
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid

# ---- Entrega del premio ------------------------------------------------------------------------------


class EstadoEntrega(StrEnum):
    IDENTIDAD_PENDIENTE = "identidad_pendiente"
    IDENTIDAD_EN_REVISION = "identidad_en_revision"
    IDENTIDAD_RECHAZADA = "identidad_rechazada"
    POR_COORDINAR = "por_coordinar"
    PROPUESTA_RIFADOR = "propuesta_rifador"
    PROPUESTA_GANADOR = "propuesta_ganador"
    AGENDADA = "agendada"
    ACTA_POR_REVISAR = "acta_por_revisar"
    CORRECCION_PEDIDA = "correccion_pedida"
    CERRADA = "cerrada"
    ANULADA = "anulada"
    # A-17 (RQ-140): venció el plazo para reclamar (un año desde el sorteo) sin que el ganador reclamara.
    PRESCRITA = "prescrita"


_E = EstadoEntrega
MAQUINA_ENTREGA = MaquinaEstados[EstadoEntrega](
    "la entrega",
    {
        _E.IDENTIDAD_PENDIENTE: [
            _E.IDENTIDAD_EN_REVISION,
            _E.POR_COORDINAR,
            _E.IDENTIDAD_RECHAZADA,
            _E.ANULADA,
            _E.PRESCRITA,
        ],
        # En revisión el ganador ya reclamó: la demora es de Clover y no prescribe.
        _E.IDENTIDAD_EN_REVISION: [_E.POR_COORDINAR, _E.IDENTIDAD_RECHAZADA, _E.ANULADA],
        _E.IDENTIDAD_RECHAZADA: [
            _E.IDENTIDAD_EN_REVISION,
            _E.POR_COORDINAR,
            _E.IDENTIDAD_RECHAZADA,
            _E.ANULADA,
            _E.PRESCRITA,
        ],
        # A CERRADA sin pasar por el acta del rifador solo llega `entregas.cerrar_por_clover`: la entregó Clover con el
        # respaldo, con su propia acta.
        _E.POR_COORDINAR: [_E.PROPUESTA_RIFADOR, _E.PROPUESTA_GANADOR, _E.CERRADA, _E.ANULADA],
        _E.PROPUESTA_RIFADOR: [_E.PROPUESTA_RIFADOR, _E.PROPUESTA_GANADOR, _E.AGENDADA, _E.CERRADA, _E.ANULADA],
        _E.PROPUESTA_GANADOR: [_E.PROPUESTA_RIFADOR, _E.AGENDADA, _E.CERRADA, _E.ANULADA],
        _E.AGENDADA: [_E.PROPUESTA_RIFADOR, _E.ACTA_POR_REVISAR, _E.CERRADA, _E.ANULADA],
        _E.ACTA_POR_REVISAR: [_E.CERRADA, _E.CORRECCION_PEDIDA, _E.ANULADA],
        _E.CORRECCION_PEDIDA: [_E.ACTA_POR_REVISAR, _E.CERRADA, _E.ANULADA],
        _E.CERRADA: [],
        _E.ANULADA: [],
        _E.PRESCRITA: [],
    },
)

# Estados en los que la identidad del ganador ya está resuelta a favor (se puede coordinar).
IDENTIDAD_RESUELTA = {
    _E.POR_COORDINAR,
    _E.PROPUESTA_RIFADOR,
    _E.PROPUESTA_GANADOR,
    _E.AGENDADA,
    _E.ACTA_POR_REVISAR,
    _E.CORRECCION_PEDIDA,
    _E.CERRADA,
}
# Ya reclamó y todavía nadie ha entregado: quien iba a mostrar la cédula en persona aún puede verificarse en la app.
ANTES_DEL_ACTA = {_E.POR_COORDINAR, _E.PROPUESTA_RIFADOR, _E.PROPUESTA_GANADOR, _E.AGENDADA}


class EstadoDeclaracion(StrEnum):
    PENDIENTE = "pendiente"
    RECIBIDA = "recibida"
    DEVUELTA = "devuelta"


ENTREGA_CODIGO_SEQ = Sequence("de_entrega_codigo_seq", start=1)


class Entrega(Base):
    __tablename__ = "de_entregas"
    __table_args__ = (
        check_enum("estado", EstadoEntrega),
        check_enum("declaracion_estado", EstadoDeclaracion),
        CheckConstraint("propuesta_por IS NULL OR propuesta_por IN ('rifador', 'ganador')", name="propuesta_por"),
        # Una entrega activa por premio: en una rifa de un solo premio, una por rifa (orden 1).
        Index(
            "uq_de_entregas_premio_activa",
            "rifa_id",
            "orden",
            unique=True,
            postgresql_where=text("estado <> 'anulada'"),
        ),
        Index("ix_de_entregas_estado", "estado", "vence_en"),
        Index("ix_de_entregas_ganador", "ganador_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'EN-' || lpad(nextval('de_entrega_codigo_seq')::text, 6, '0')"),
    )
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    # El premio que se entrega. En un combo hay una entrega por premio, con su plazo, su acta y su declaración.
    premio_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("premios_rifa.id"), index=True)
    orden: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1, server_default="1")
    sorteo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sorteos.id"), nullable=False)
    boleto_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("boletos.id"), nullable=False)
    ganador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(24), nullable=False, default=EstadoEntrega.IDENTIDAD_PENDIENTE)
    confirmado_en: Mapped[datetime] = mapped_column(
        nullable=False
    )  # confirmación del sorteo (desde ahí corre el plazo)
    plazo_reclamo: Mapped[datetime] = mapped_column(nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    vencida_en: Mapped[datetime | None]
    pausada_en: Mapped[datetime | None]
    pausa_motivo: Mapped[str | None] = mapped_column(Text)
    pausada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    identidad_verificada_en: Mapped[datetime | None]
    identidad_modalidad: Mapped[str | None] = mapped_column(String(16))  # proveedor | manual | en_persona
    # Propuesta vigente de fecha y lugar.
    propuesta_por: Mapped[str | None] = mapped_column(String(8))
    propuesta_fecha: Mapped[date | None]
    propuesta_franja: Mapped[str | None] = mapped_column(String(16))  # «09:00-12:00»
    propuesta_lugar: Mapped[str | None] = mapped_column(String(200))
    quien_entrega: Mapped[str | None] = mapped_column(String(120))
    telefono_entrega: Mapped[str | None] = mapped_column(String(16), info=SENSIBLE)
    propuesta_comentario: Mapped[str | None] = mapped_column(String(200))
    propuesta_en: Mapped[datetime | None]
    propuestas: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    direccion_ganador: Mapped[str | None] = mapped_column(String(200), info=SENSIBLE)
    agendada_en: Mapped[datetime | None]
    # Declaración jurada del ganador (C14; también la puede subir el rifador en R16).
    declaracion_ref: Mapped[str | None] = mapped_column(String(40))
    declaracion_estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoDeclaracion.PENDIENTE)
    declaracion_subida_en: Mapped[datetime | None]
    declaracion_subida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    declaracion_nota: Mapped[str | None] = mapped_column(Text)
    recibido_confirmado_en: Mapped[datetime | None]
    acta_registrada_en: Mapped[datetime | None]
    correccion_motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    correccion_detalle: Mapped[str | None] = mapped_column(Text)
    correccion_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    correccion_en: Mapped[datetime | None]
    cerrada_en: Mapped[datetime | None]
    cerrada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    revision: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    incumplimiento: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    anulada_motivo: Mapped[str | None] = mapped_column(Text)
    prescrita_en: Mapped[datetime | None]
    # A-18 (RQ-138, RQ-143): código único para reclamar. Solo su huella HMAC; vence con el plazo de reclamo.
    codigo_huella: Mapped[str | None] = mapped_column(String(64), info=SENSIBLE)
    codigo_generado_en: Mapped[datetime | None]
    codigo_vence_en: Mapped[datetime | None]
    codigo_validado_en: Mapped[datetime | None]
    codigo_intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    # A-19 (RQ-144, RQ-145): plazo para presentar la declaración jurada desde la entrega del premio.
    declaracion_vence_en: Mapped[datetime | None]
    declaracion_vencida_en: Mapped[datetime | None]
    # Vivienda: certificado al día, cita en la notaría, escritura, registro y certificado nuevo (vivienda.py).
    tramite: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    prorrogas: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    creada_en: Mapped[datetime] = creado_en()
    actualizada_en: Mapped[datetime] = creado_en()


class ResultadoVerificacion(StrEnum):
    APROBADA = "aprobada"
    EN_REVISION = "en_revision"
    RECHAZADA = "rechazada"
    EN_PERSONA = "en_persona"  # sin autorización biométrica: muestra la cédula original el día de la entrega


MAQUINA_VERIFICACION = MaquinaEstados[ResultadoVerificacion](
    "la verificación del ganador",
    {
        ResultadoVerificacion.EN_REVISION: [ResultadoVerificacion.APROBADA, ResultadoVerificacion.RECHAZADA],
        ResultadoVerificacion.APROBADA: [],
        ResultadoVerificacion.RECHAZADA: [],
        ResultadoVerificacion.EN_PERSONA: [],
    },
)


class VerificacionGanador(Base):
    """Cada intento de verificación del ganador. Aquí van las referencias de las fotos, que viven en el almacén."""

    __tablename__ = "de_verificaciones_ganador"
    __table_args__ = (
        check_enum("resultado", ResultadoVerificacion),
        UniqueConstraint("entrega_id", "intento", name="uq_de_verificaciones_intento"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    entrega_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("de_entregas.id"), nullable=False, index=True)
    intento: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    resultado: Mapped[str] = mapped_column(String(16), nullable=False)
    proveedor: Mapped[str] = mapped_column(String(24), nullable=False)
    referencia_proveedor: Mapped[str | None] = mapped_column(String(64), info=SENSIBLE)
    cedula_frente_ref: Mapped[str | None] = mapped_column(String(40), info=SENSIBLE)
    cedula_reverso_ref: Mapped[str | None] = mapped_column(String(40), info=SENSIBLE)
    selfie_ref: Mapped[str | None] = mapped_column(String(40), info=SENSIBLE)
    biometria_autorizada: Mapped[bool] = mapped_column(nullable=False)
    documento_coincide: Mapped[bool | None]
    documento_ultimos4: Mapped[str | None] = mapped_column(String(4))
    mayor_de_edad: Mapped[bool | None]
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    foto_a_repetir: Mapped[str | None] = mapped_column(String(24))
    nota: Mapped[str | None] = mapped_column(Text)
    enviada_en: Mapped[datetime] = mapped_column(nullable=False)
    resuelta_en: Mapped[datetime | None]
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    datos_purgados_en: Mapped[datetime | None]


ACTA_NUMERO_SEQ = Sequence("de_acta_numero_seq", start=1)


class Acta(Base):
    """Acta de entrega que registra el rifador (R16). Si se corrige, se registra otra y la anterior deja de valer."""

    __tablename__ = "de_actas"
    __table_args__ = (Index("uq_de_actas_vigente", "entrega_id", unique=True, postgresql_where=text("vigente")),)

    id: Mapped[uuid.UUID] = id_uuid()
    numero: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'AE-' || lpad(nextval('de_acta_numero_seq')::text, 6, '0')"),
    )
    entrega_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("de_entregas.id"), nullable=False, index=True)
    entregado_en: Mapped[datetime] = mapped_column(nullable=False)
    lugar: Mapped[str] = mapped_column(String(200), nullable=False)
    serial: Mapped[str | None] = mapped_column(String(80))
    foto_premio_ref: Mapped[str] = mapped_column(String(40), nullable=False)
    foto_con_ganador_ref: Mapped[str | None] = mapped_column(String(40))
    tarjeta_propiedad_ref: Mapped[str | None] = mapped_column(String(40))
    autoriza_fotos: Mapped[bool] = mapped_column(nullable=False, default=False)
    autoriza_publicar: Mapped[bool] = mapped_column(nullable=False, default=False)
    firma_entrega_ref: Mapped[str] = mapped_column(String(40), nullable=False)
    firma_entrega_en: Mapped[datetime] = mapped_column(nullable=False)
    firma_recibe_ref: Mapped[str] = mapped_column(String(40), nullable=False)
    firma_recibe_en: Mapped[datetime] = mapped_column(nullable=False)
    declaracion_rifador_texto: Mapped[str] = mapped_column(Text, nullable=False)
    cedula_vista_en_persona: Mapped[bool] = mapped_column(nullable=False, default=False)
    registrada_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    registrada_en: Mapped[datetime] = mapped_column(nullable=False)
    vigente: Mapped[bool] = mapped_column(nullable=False, default=True)


# ---- Desembolso al rifador ---------------------------------------------------------------------------


class EstadoDesembolso(StrEnum):
    RETENIDO_ENTREGA = "retenido_entrega"
    POR_PEDIR = "por_pedir"
    POR_APROBAR = "por_aprobar"
    APROBACION_1 = "aprobacion_1"
    EN_TRANSFERENCIA = "en_transferencia"
    TRANSFERIDO = "transferido"
    DEVUELTO_BANCO = "devuelto_banco"


_D = EstadoDesembolso
MAQUINA_DESEMBOLSO = MaquinaEstados[EstadoDesembolso](
    "el desembolso",
    {
        _D.RETENIDO_ENTREGA: [_D.POR_PEDIR],
        _D.POR_PEDIR: [_D.POR_APROBAR],
        _D.POR_APROBAR: [_D.EN_TRANSFERENCIA, _D.APROBACION_1],
        _D.APROBACION_1: [_D.EN_TRANSFERENCIA, _D.POR_APROBAR],
        _D.EN_TRANSFERENCIA: [_D.TRANSFERIDO, _D.DEVUELTO_BANCO],
        _D.DEVUELTO_BANCO: [_D.POR_APROBAR],
        _D.TRANSFERIDO: [],
    },
)

MOVIMIENTO_SEQ = Sequence("de_movimiento_seq", start=4800)
_CODIGO_MV = "'MV-' || lpad(nextval('de_movimiento_seq')::text, 6, '0')"


class Desembolso(Base):
    __tablename__ = "de_desembolsos"
    __table_args__ = (
        check_enum("estado", EstadoDesembolso),
        CheckConstraint("valor >= 0", name="valor_no_negativo"),
        # Un pago lo aprueba una persona o el sistema, nunca los dos.
        CheckConstraint("NOT (aprobado_por_sistema AND aprobado_por IS NOT NULL)", name="un_solo_aprobador"),
        Index("ix_de_desembolsos_programado", "programado_para", postgresql_where=text("programado_para IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, server_default=text(_CODIGO_MV))
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), unique=True, nullable=False)
    liquidacion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("liquidaciones.id"), unique=True, nullable=False)
    estado: Mapped[str] = mapped_column(String(20), nullable=False, default=EstadoDesembolso.RETENIDO_ENTREGA)
    valor_liquidado: Mapped[int] = mapped_column(BigInteger, nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    ajustes: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    retenido_en: Mapped[datetime | None]
    retencion_motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    retencion_detalle: Mapped[str | None] = mapped_column(Text)
    retenido_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    pedido_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    # Combos: se pide solo al validar la última acta. `pedido_por` es quien la validó, y no puede aprobar el pago.
    pedido_automatico: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    pedido_en: Mapped[datetime | None]
    vence: Mapped[datetime | None]
    aprobacion1_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aprobacion1_en: Mapped[datetime | None]
    aprobacion1_motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    aprobacion1_detalle: Mapped[str | None] = mapped_column(Text)
    aprobacion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("aprobaciones.id"))
    aprobaciones_requeridas: Mapped[int | None] = mapped_column(SmallInteger)
    aprobado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aprobado_en: Mapped[datetime | None]
    referencia_banco: Mapped[str | None] = mapped_column(String(40), unique=True)
    intentos_transferencia: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    cuenta_destino: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    transferido_en: Mapped[datetime | None]
    comprobante: Mapped[str | None] = mapped_column(String(24), unique=True)
    devuelto_motivo: Mapped[str | None] = mapped_column(Text)
    # Solo si el banco dijo haber pagado un valor distinto al que se le pidió: lo mira una persona.
    banco_dijo_valor: Mapped[int | None] = mapped_column(BigInteger)
    # Pagos que salen solos: cuándo sale, qué se comprobó, quién lo frenó y si lo aprobó el sistema.
    programado_para: Mapped[datetime | None]
    evaluacion: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    frenado_en: Mapped[datetime | None]
    frenado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    frenado_motivo: Mapped[str | None] = mapped_column(Text)
    aprobado_por_sistema: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    creado_en: Mapped[datetime] = creado_en()


# ---- Devoluciones ------------------------------------------------------------------------------------


class TipoDevolucion(StrEnum):
    COMPRADORES_RIFA = "compradores_rifa"  # rifa cancelada, suspendida o ganador no vendido sin nuevo sorteo
    COBRO_DUPLICADO = "cobro_duplicado"  # la pasarela cobró dos veces (partida de conciliación)
    PAGO_SIN_BOLETO = "pago_sin_boleto"  # pago aprobado sin aplicar (pagos lo dejó «por devolver»)
    PAGO_PREVIO_RIFADOR = "pago_previo_rifador"  # derechos y comisión de una rifa no autorizada
    BOLETO = "boleto"  # un boleto puntual (fraude, menor de edad, orden de autoridad)


class EstadoDevolucion(StrEnum):
    POR_APROBAR = "por_aprobar"
    APROBACION_1 = "aprobacion_1"
    EN_PAGO = "en_pago"
    DEVUELTA = "devuelta"
    FALLIDA = "fallida"
    ANULADA = "anulada"  # el pago dejó de estar «por devolver» (p. ej. la rifa se reabrió) antes de aprobarse


_V = EstadoDevolucion
MAQUINA_DEVOLUCION = MaquinaEstados[EstadoDevolucion](
    "la devolución",
    {
        _V.POR_APROBAR: [_V.APROBACION_1, _V.ANULADA],
        _V.APROBACION_1: [_V.EN_PAGO, _V.POR_APROBAR, _V.ANULADA],
        _V.EN_PAGO: [_V.DEVUELTA, _V.FALLIDA],
        _V.FALLIDA: [_V.EN_PAGO],
        _V.DEVUELTA: [],
        _V.ANULADA: [],
    },
)


class EstadoDestinatario(StrEnum):
    PENDIENTE = "pendiente"
    EN_PAGO = "en_pago"
    DEVUELTA = "devuelta"
    FALLIDA = "fallida"


class Devolucion(Base):
    __tablename__ = "de_devoluciones"
    __table_args__ = (
        check_enum("tipo", TipoDevolucion),
        check_enum("estado", EstadoDevolucion),
        CheckConstraint("valor > 0", name="valor_positivo"),
        Index("ix_de_devoluciones_estado", "estado"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, server_default=text(_CODIGO_MV))
    tipo: Mapped[str] = mapped_column(String(24), nullable=False)
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"), index=True)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoDevolucion.POR_APROBAR)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    comision: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    motivo_codigo: Mapped[str] = mapped_column(String(48), nullable=False)
    motivo_detalle: Mapped[str] = mapped_column(Text, nullable=False)
    contexto: Mapped[str | None] = mapped_column(Text)
    partida_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("de_partidas.id"))
    caso: Mapped[str | None] = mapped_column(String(24))
    # Clave natural para no abrir dos veces la misma devolución (p. ej. «rifa:RF-00148», «pago:PG-…»).
    clave: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    pedida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    pedida_en: Mapped[datetime] = mapped_column(nullable=False)
    vence: Mapped[datetime | None]
    aprobacion1_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aprobacion1_en: Mapped[datetime | None]
    aprobacion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("aprobaciones.id"))
    aprobado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aprobado_en: Mapped[datetime | None]
    retenida_en: Mapped[datetime | None]
    retencion_motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    retencion_detalle: Mapped[str | None] = mapped_column(Text)
    retenida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    pagada_en: Mapped[datetime | None]
    creada_en: Mapped[datetime] = creado_en()


class DestinatarioDevolucion(Base):
    __tablename__ = "de_devoluciones_destinatarios"
    __table_args__ = (
        check_enum("estado", EstadoDestinatario),
        CheckConstraint("valor > 0", name="valor_positivo"),
        UniqueConstraint("devolucion_id", "pago_id", "boleto_id", name="uq_de_destinatario"),
        Index("uq_de_destinatario_vigente", "unico", unique=True),
        Index("ix_de_destinatario_pago", "pago_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    devolucion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("de_devoluciones.id"), nullable=False, index=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    pago_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("pagos.id"))
    boleto_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("boletos.id"))
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoDestinatario.PENDIENTE)
    # «boleto:<id>» o «pago:<id>» mientras su devolución no esté anulada: la base no deja devolver lo mismo dos veces.
    # Vacío en un cobro duplicado, que es otro dinero (su devolución se distingue por la línea de la pasarela).
    unico: Mapped[str | None] = mapped_column(String(60))
    referencia_pasarela: Mapped[str | None] = mapped_column(String(48), unique=True)
    devuelta_en: Mapped[datetime | None]
    motivo_fallo: Mapped[str | None] = mapped_column(Text)


# ---- Conciliación ------------------------------------------------------------------------------------


class CortePasarela(Base):
    """Corte diario de la pasarela (a las 06:00): lo que la pasarela dice que cobró, devolvió y le contracargaron."""

    __tablename__ = "de_cortes_pasarela"

    id: Mapped[uuid.UUID] = id_uuid()
    fecha: Mapped[date] = mapped_column(unique=True, nullable=False)
    corte_en: Mapped[datetime] = mapped_column(nullable=False)
    origen: Mapped[str] = mapped_column(String(16), nullable=False)  # la pasarela, o «varias»
    leido_en: Mapped[datetime] = mapped_column(nullable=False)
    leido_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class TipoLineaCorte(StrEnum):
    COBRO = "cobro"
    DEVOLUCION = "devolucion"
    CONTRACARGO = "contracargo"


class LineaCorte(Base):
    __tablename__ = "de_lineas_corte"
    __table_args__ = (
        check_enum("tipo", TipoLineaCorte),
        UniqueConstraint("corte_id", "pasarela", "referencia_pasarela", name="uq_de_lineas_corte_ref"),
        Index("ix_de_lineas_corte_pago", "referencia_pago"),
        Index("ix_de_lineas_corte_pasarela", "referencia_pasarela"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    corte_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("de_cortes_pasarela.id"), nullable=False, index=True)
    tipo: Mapped[str] = mapped_column(String(12), nullable=False)
    pasarela: Mapped[str] = mapped_column(String(24), nullable=False)  # cuál la reportó
    referencia_pago: Mapped[str] = mapped_column(String(40), nullable=False)
    referencia_pasarela: Mapped[str] = mapped_column(String(64), nullable=False)
    rifa_codigo: Mapped[str | None] = mapped_column(String(12), index=True)
    monto: Mapped[int] = mapped_column(BigInteger, nullable=False)
    # Lo que la pasarela cobró por este movimiento, si su reporte lo trae (negativo: devolvió parte de lo cobrado).
    costo: Mapped[int | None] = mapped_column(BigInteger)
    ocurrido_en: Mapped[datetime] = mapped_column(nullable=False)


class EstadoConciliacion(StrEnum):
    CON_DIFERENCIA = "con_diferencia"
    CONCILIADO = "conciliado"


class Conciliacion(Base):
    __tablename__ = "de_conciliaciones"
    __table_args__ = (check_enum("estado", EstadoConciliacion),)

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), unique=True, nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoConciliacion.CON_DIFERENCIA)
    corte_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("de_cortes_pasarela.id"))
    clover_boletos: Mapped[int] = mapped_column(nullable=False, default=0)
    clover_valor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    pasarela_pagos: Mapped[int] = mapped_column(nullable=False, default=0)
    pasarela_valor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    contracargos_cantidad: Mapped[int] = mapped_column(nullable=False, default=0)
    contracargos_valor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    diferencia: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    calculada_en: Mapped[datetime] = mapped_column(nullable=False)
    conciliada_en: Mapped[datetime | None]
    conciliada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    liquidado_banco: Mapped[int | None] = mapped_column(BigInteger)
    costo_pasarela: Mapped[int | None] = mapped_column(BigInteger)  # el que se asentó al conciliar


class TipoPartida(StrEnum):
    PAGO_SIN_BOLETO = "pago_sin_boleto"
    BOLETO_SIN_PAGO = "boleto_sin_pago"
    COBRO_DUPLICADO = "cobro_duplicado"
    CONTRACARGO = "contracargo"
    VALOR_DISTINTO = "valor_distinto"  # la pasarela reporta otro valor para ese pago


class EstadoPartida(StrEnum):
    ABIERTA = "abierta"
    EXPLICADA = "explicada"
    RESUELTA = "resuelta"


MAQUINA_PARTIDA = MaquinaEstados[EstadoPartida](
    "la partida",
    {
        EstadoPartida.ABIERTA: [EstadoPartida.EXPLICADA, EstadoPartida.RESUELTA],
        EstadoPartida.EXPLICADA: [EstadoPartida.RESUELTA],
        EstadoPartida.RESUELTA: [],
    },
)


class Partida(Base):
    __tablename__ = "de_partidas"
    __table_args__ = (
        check_enum("tipo", TipoPartida),
        check_enum("estado", EstadoPartida),
        UniqueConstraint("rifa_id", "tipo", "referencia", name="uq_de_partidas_rifa_tipo_ref"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, server_default=text(_CODIGO_MV))
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, index=True)
    tipo: Mapped[str] = mapped_column(String(20), nullable=False)
    referencia: Mapped[str] = mapped_column(String(64), nullable=False)  # pago o línea de la pasarela
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    pago_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("pagos.id"))
    boleto_numero: Mapped[int | None]
    detalle: Mapped[str] = mapped_column(Text, nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)  # con signo: + si la pasarela tiene más
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoPartida.ABIERTA)
    nota: Mapped[str | None] = mapped_column(Text)
    motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    accion: Mapped[str | None] = mapped_column(String(24))
    caso: Mapped[str | None] = mapped_column(String(24))
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelta_en: Mapped[datetime | None]
    creada_en: Mapped[datetime] = creado_en()


# ---- Contracargos ------------------------------------------------------------------------------------


class EstadoContracargo(StrEnum):
    POR_RESPONDER = "por_responder"
    RESPONDIDO = "respondido"
    ACEPTADO = "aceptado"
    GANADO = "ganado"
    PERDIDO = "perdido"


_C = EstadoContracargo
MAQUINA_CONTRACARGO = MaquinaEstados[EstadoContracargo](
    "el contracargo",
    {
        _C.POR_RESPONDER: [_C.RESPONDIDO, _C.ACEPTADO, _C.PERDIDO],
        _C.RESPONDIDO: [_C.GANADO, _C.PERDIDO],
        _C.ACEPTADO: [],
        _C.GANADO: [],
        _C.PERDIDO: [],
    },
)
CONTRACARGOS_ABIERTOS = {_C.POR_RESPONDER, _C.RESPONDIDO}


class AlcanceContracargo(StrEnum):
    PAGO = "pago"  # toda la compra
    BOLETO = "boleto"  # un boleto que el banco nombró
    PARCIAL = "parcial"  # una parte, sin decir cuál boleto


_POR_ENVIAR = "respuesta_envio = 'por_enviar'"


class EnvioRespuesta(StrEnum):
    """La respuesta de un contracargo, camino a la pasarela. Sin valor: no había una real y solo quedó guardada."""

    POR_ENVIAR = "por_enviar"
    ENVIADA = "enviada"
    RECHAZADA = "rechazada"  # la pasarela dijo que no la recibe


MAQUINA_RESPUESTA = MaquinaEstados[EnvioRespuesta](
    "la respuesta del contracargo",
    {
        EnvioRespuesta.POR_ENVIAR: [EnvioRespuesta.ENVIADA, EnvioRespuesta.RECHAZADA],
        EnvioRespuesta.ENVIADA: [],
        EnvioRespuesta.RECHAZADA: [],
    },
)


class Contracargo(Base):
    __tablename__ = "de_contracargos"
    __table_args__ = (
        check_enum("estado", EstadoContracargo),
        check_enum("respuesta_envio", EnvioRespuesta),
        Index("ix_de_contracargos_por_enviar", "respuesta_proximo_en", postgresql_where=text(_POR_ENVIAR)),
        check_enum("alcance", AlcanceContracargo),
        CheckConstraint("valor > 0", name="valor_positivo"),
        # Cada pasarela numera los suyos: por pago, porque un pago es de una sola.
        UniqueConstraint("pago_id", "referencia_contracargo", name="uq_de_contracargos_pago_referencia"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, server_default=text(_CODIGO_MV))
    referencia_contracargo: Mapped[str] = mapped_column(String(64), nullable=False)
    pago_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("pagos.id"), nullable=False, index=True)
    boleto_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("boletos.id"))
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"), index=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    motivo_banco: Mapped[str] = mapped_column(String(200), nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoContracargo.POR_RESPONDER)
    recibido_en: Mapped[datetime] = mapped_column(nullable=False)
    vence: Mapped[datetime] = mapped_column(nullable=False)
    respuesta_evidencias: Mapped[list[str] | None] = mapped_column(JSONB)
    respondido_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    respondido_en: Mapped[datetime | None]
    respuesta_envio: Mapped[str | None] = mapped_column(String(16))
    respuesta_enviada_en: Mapped[datetime | None]
    respuesta_referencia: Mapped[str | None] = mapped_column(String(64))  # la de la pasarela
    respuesta_intentos: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0, server_default="0")
    respuesta_proximo_en: Mapped[datetime | None]
    respuesta_error: Mapped[str | None] = mapped_column(String(200))
    aceptado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aceptado_en: Mapped[datetime | None]
    aceptado_motivo_codigo: Mapped[str | None] = mapped_column(String(48))
    aceptado_motivo_detalle: Mapped[str | None] = mapped_column(Text)
    resuelto_en: Mapped[datetime | None]
    anulacion_boleto: Mapped[str | None] = mapped_column(String(24))  # hecha | pendiente_integracion
    cargado_a: Mapped[str | None] = mapped_column(String(32))  # cuenta que asumió la pérdida
    alcance: Mapped[str] = mapped_column(
        String(8), nullable=False, default=AlcanceContracargo.PAGO, server_default="pago"
    )
    # De lo perdido, cuánto fue a `cargado_a` y cuánto de eso cubrieron los boletos anulados (que ya no se liquidan).
    valor_cargado: Mapped[int | None] = mapped_column(BigInteger)
    valor_anulado: Mapped[int | None] = mapped_column(BigInteger)
    # Lo que debe mirar una persona de Finanzas, y quién lo miró.
    revision: Mapped[str | None] = mapped_column(String(32))
    revisado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    revisado_en: Mapped[datetime | None]
    revisado_nota: Mapped[str | None] = mapped_column(Text)


class GiroDerechos(Base):
    """Derechos de explotación girados al operador: uno por rifa. El dinero se mueve en el banco; aquí queda el registro
    con su soporte, sus dos personas y su asiento."""

    __tablename__ = "de_giros_derechos"
    __table_args__ = (CheckConstraint("valor > 0", name="valor_positivo"),)

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), unique=True, nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    girado_en: Mapped[date] = mapped_column(nullable=False)
    referencia: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    soporte_ref: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    transaccion_id: Mapped[uuid.UUID] = mapped_column(nullable=False)
    aprobacion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("aprobaciones.id"), nullable=False)
    pedido_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    aprobado_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    registrado_en: Mapped[datetime] = mapped_column(nullable=False)


# ---- Avisos externos e idempotencia del libro --------------------------------------------------------


class AvisoExterno(Base):
    """Cada aviso firmado del banco o de la pasarela, una sola vez. Repetirlo no repite efectos."""

    __tablename__ = "de_avisos_externos"
    __table_args__ = (UniqueConstraint("origen", "evento_id", name="uq_de_avisos_origen_evento"),)

    id: Mapped[uuid.UUID] = id_uuid()
    origen: Mapped[str] = mapped_column(String(16), nullable=False)  # banco | pasarela
    evento_id: Mapped[str] = mapped_column(String(64), nullable=False)
    tipo: Mapped[str] = mapped_column(String(32), nullable=False)
    referencia: Mapped[str] = mapped_column(String(64), nullable=False)
    cuerpo: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    efecto: Mapped[str | None] = mapped_column(String(48))
    recibido_en: Mapped[datetime] = creado_en()


class AsientoIdempotente(Base):
    """Índice de idempotencia sobre el libro de `pagos`: una clave de negocio produce un solo asiento."""

    __tablename__ = "de_asientos"

    clave: Mapped[str] = mapped_column(String(120), primary_key=True)
    transaccion_id: Mapped[uuid.UUID] = mapped_column(nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"))
    creado_en: Mapped[datetime] = creado_en()


# ---- Órdenes que salen (al banco y a la pasarela) ----------------------------------------------------


class TipoOrden(StrEnum):
    TRANSFERENCIA = "transferencia"
    DEVOLUCION = "devolucion"


class EstadoOrden(StrEnum):
    POR_ENVIAR = "por_enviar"  # guardada; no se sabe si el proveedor la recibió
    POR_TRANSFERIR = "por_transferir"  # la hace una persona desde el banco (llave Bre-B): no sale a ningún proveedor
    ENVIADA = "enviada"  # el proveedor la aceptó; falta su aviso
    CONFIRMADA = "confirmada"
    FALLIDA = "fallida"


_O = EstadoOrden
MAQUINA_ORDEN = MaquinaEstados[EstadoOrden](
    "la orden de dinero",
    {
        # El aviso del proveedor puede llegar antes de que alcancemos a anotar que la recibió.
        _O.POR_ENVIAR: [_O.ENVIADA, _O.CONFIRMADA, _O.FALLIDA],
        _O.POR_TRANSFERIR: [_O.CONFIRMADA, _O.FALLIDA],
        _O.ENVIADA: [_O.CONFIRMADA, _O.FALLIDA],
        _O.CONFIRMADA: [],
        _O.FALLIDA: [],
    },
)


class OrdenDinero(Base):
    """Un intento de pago. Su referencia no cambia: repetir la orden no paga dos veces (ver `ordenes.py`)."""

    __tablename__ = "de_ordenes"
    __table_args__ = (
        check_enum("tipo", TipoOrden),
        check_enum("estado", EstadoOrden),
        CheckConstraint("valor > 0", name="valor_positivo"),
        CheckConstraint("num_nonnulls(desembolso_id, destinatario_id, transferencia_id) = 1", name="un_destino"),
        Index("ix_de_ordenes_por_enviar", "creada_en", postgresql_where=text("estado = 'por_enviar'")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    referencia: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    desembolso_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("de_desembolsos.id"), index=True)
    cuenta_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("cuentas_bancarias.id"))
    destinatario_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("de_devoluciones_destinatarios.id"), index=True
    )
    # Plata que entró por la llave Bre-B y no es de ningún pago de Clover.
    transferencia_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("breb_transferencias.id"), index=True)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoOrden.POR_ENVIAR)
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))
    proximo_intento_en: Mapped[datetime | None]
    ultimo_error: Mapped[str | None] = mapped_column(String(80))
    referencia_externa: Mapped[str | None] = mapped_column(String(64))
    creada_en: Mapped[datetime] = mapped_column(nullable=False)
    enviada_en: Mapped[datetime | None]


class DeudaRifador(Base):
    """Lo que un rifador le debe a Clover y se descuenta de su próximo pago (ver `deudas.py`)."""

    __tablename__ = "de_deudas_rifador"
    __table_args__ = (
        CheckConstraint("valor > 0", name="valor_positivo"),
        CheckConstraint("saldo BETWEEN 0 AND valor", name="saldo_valido"),
        Index("ix_de_deudas_rifador_pendientes", "rifador_id", postgresql_where=text("saldo > 0")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, server_default=text(_CODIGO_MV))
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)  # de dónde nació
    clave: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    concepto: Mapped[str] = mapped_column(String(200), nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    saldo: Mapped[int] = mapped_column(BigInteger, nullable=False)
    creada_en: Mapped[datetime] = mapped_column(nullable=False)
    saldada_en: Mapped[datetime | None]


# ---- Ganador no vendido ------------------------------------------------------------------------------


class OpcionNoVendido(StrEnum):
    SORTEAR_DE_NUEVO = "sortear_de_nuevo"
    DEVOLVER_A_COMPRADORES = "devolver_a_compradores"


class ResolucionNoVendido(Base):
    __tablename__ = "de_resoluciones_no_vendido"
    __table_args__ = (check_enum("opcion", OpcionNoVendido),)

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, index=True)
    sorteo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sorteos.id"), unique=True, nullable=False)
    opcion: Mapped[str] = mapped_column(String(24), nullable=False)
    origen: Mapped[str] = mapped_column(String(12), nullable=False)  # regla | panel
    decidida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    decidida_en: Mapped[datetime] = mapped_column(nullable=False)
    nota: Mapped[str | None] = mapped_column(Text)
    efecto: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
