"""Tablas de «Tu control» (prefijo `jue_`).

La base de datos, no solo el código, impide acortar una pausa o una autoexclusión: ver los disparadores de la
migración 0001. La cédula se guarda como huella: sirve para reconocerla en un registro nuevo, no para leerla.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import BigInteger, CheckConstraint, Date, ForeignKey, Index, SmallInteger, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid


class Periodo(StrEnum):
    DIA = "dia"
    SEMANA = "semana"
    MES = "mes"


class EstadoCambio(StrEnum):
    APLICADO = "aplicado"
    EN_ESPERA = "en_espera"  # subir o quitar: faltan los días de espera
    POR_CONFIRMAR = "por_confirmar"  # ya se le preguntó si todavía lo quiere
    CANCELADO = "cancelado"
    VENCIDO = "vencido"  # no respondió: queda como estaba


ABIERTOS = (EstadoCambio.EN_ESPERA, EstadoCambio.POR_CONFIRMAR)


class Origen(StrEnum):
    APP = "app"
    WEB = "web"
    ASISTENTE = "asistente"
    SOPORTE = "soporte"
    SISTEMA = "sistema"


class Plazo(StrEnum):
    SEIS_MESES = "6_meses"
    UN_ANO = "1_ano"
    SIN_FECHA = "sin_fecha"


class EstadoExclusion(StrEnum):
    ACTIVA = "activa"
    VOLVIENDO = "volviendo"  # pidió volver; sigue sin poder comprar
    TERMINADA = "terminada"


VIGENTES = (EstadoExclusion.ACTIVA, EstadoExclusion.VOLVIENDO)


class EstadoPedido(StrEnum):
    ABIERTO = "abierto"
    APLICADO = "aplicado"
    DESCARTADO = "descartado"


class EstadoIntento(StrEnum):
    FRENADO = "frenado"  # misma cédula: el registro no pasó
    POR_REVISAR = "por_revisar"
    VERIFICACION_PEDIDA = "verificacion_pedida"  # la otra cuenta no compra hasta que una persona la revise
    OTRA_PERSONA = "otra_persona"
    MISMA_PERSONA = "misma_persona"


class LimiteGasto(Base):
    """Un tope activo por persona, periodo y moneda. Lo que cambió queda en `jue_cambios`."""

    __tablename__ = "jue_limites"
    __table_args__ = (
        check_enum("periodo", Periodo),
        CheckConstraint("valor > 0", name="valor_positivo"),
        Index(
            "uq_jue_limites_activo",
            "usuario_id",
            "periodo",
            "moneda",
            unique=True,
            postgresql_where=text("quitado_en IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    periodo: Mapped[str] = mapped_column(String(8), nullable=False)
    moneda: Mapped[str] = mapped_column(String(3), nullable=False)
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    desde: Mapped[datetime] = mapped_column(nullable=False)
    obligatorio_hasta: Mapped[datetime | None]  # al volver de una autoexclusión no se quita antes
    avisado_periodo: Mapped[date | None] = mapped_column(Date)  # inicio del periodo en que se avisó que iba cerca
    quitado_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class CambioLimite(Base):
    """Cada vez que un límite se pone, baja, sube o se quita. `valor_nuevo` vacío: quitarlo."""

    __tablename__ = "jue_cambios"
    __table_args__ = (
        check_enum("estado", EstadoCambio),
        CheckConstraint("valor_anterior IS NOT NULL OR valor_nuevo IS NOT NULL", name="dice_algo"),
        Index(
            "uq_jue_cambios_abierto",
            "limite_id",
            unique=True,
            postgresql_where=text("estado IN ('en_espera', 'por_confirmar')"),
        ),
        Index("ix_jue_cambios_usuario", "usuario_id", "pedido_en"),
        Index("ix_jue_cambios_estado", "estado", "confirmar_desde"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    limite_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("jue_limites.id"), nullable=False)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    valor_anterior: Mapped[int | None] = mapped_column(BigInteger)
    valor_nuevo: Mapped[int | None] = mapped_column(BigInteger)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    pedido_en: Mapped[datetime] = mapped_column(nullable=False)
    confirmar_desde: Mapped[datetime | None]
    confirmar_hasta: Mapped[datetime | None]
    resuelto_en: Mapped[datetime | None]


class Pausa(Base):
    """De 24 horas a 90 días. Termina sola. Se alarga moviendo `fin`; la base rechaza acercarlo."""

    __tablename__ = "jue_pausas"
    __table_args__ = (
        check_enum("origen", Origen),
        CheckConstraint("fin > inicio", name="fin_despues"),
        Index("ix_jue_pausas_usuario", "usuario_id", "fin"),
        Index("ix_jue_pausas_por_avisar", "fin", postgresql_where=text("terminada_en IS NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    inicio: Mapped[datetime] = mapped_column(nullable=False)
    fin: Mapped[datetime] = mapped_column(nullable=False)
    origen: Mapped[str] = mapped_column(String(12), nullable=False)
    terminada_en: Mapped[datetime | None]  # cuando el sistema avisó que terminó


class Autoexclusion(Base):
    """`minimo_hasta`: antes no se puede pedir volver. `fin` vacío: sin fecha. Cumplir el plazo no la termina."""

    __tablename__ = "jue_autoexclusiones"
    __table_args__ = (
        check_enum("plazo", Plazo),
        check_enum("estado", EstadoExclusion),
        check_enum("origen", Origen),
        CheckConstraint("minimo_hasta > inicio", name="minimo_despues"),
        CheckConstraint("fin IS NULL OR fin = minimo_hasta", name="fin_es_el_minimo"),
        CheckConstraint("origen <> 'soporte' OR aplicada_por IS NOT NULL", name="soporte_con_nombre"),
        CheckConstraint(
            "estado = 'activa' OR (regreso_pedido_en >= minimo_hasta AND regreso_desde > regreso_pedido_en "
            "AND regreso_hasta > regreso_desde AND regreso_limite > 0 AND regreso_periodo IS NOT NULL "
            "AND regreso_moneda IS NOT NULL)",
            name="regreso_completo",
        ),
        CheckConstraint(
            "estado <> 'terminada' OR (terminada_en >= regreso_desde AND terminada_en <= regreso_hasta)",
            name="termina_confirmada",
        ),
        Index(
            "uq_jue_autoexclusiones_vigente",
            "usuario_id",
            unique=True,
            postgresql_where=text("estado <> 'terminada'"),
        ),
        Index("ix_jue_autoexclusiones_documento", "documento_huella"),
        Index("ix_jue_autoexclusiones_estado", "estado", "minimo_hasta"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'CLV-AE-' || lpad(nextval('jue_autoexclusion_seq')::text, 5, '0')"),
    )
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    pais: Mapped[str] = mapped_column(String(2), nullable=False)
    # Vacía si la persona todavía no había escrito su documento: se completa cuando lo haga.
    documento_huella: Mapped[str | None] = mapped_column(String(64), info=SENSIBLE)
    documento_final: Mapped[str | None] = mapped_column(String(4), info=SENSIBLE)
    plazo: Mapped[str] = mapped_column(String(12), nullable=False)
    inicio: Mapped[datetime] = mapped_column(nullable=False)
    fin: Mapped[datetime | None]
    minimo_hasta: Mapped[datetime] = mapped_column(nullable=False)
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoExclusion.ACTIVA)
    origen: Mapped[str] = mapped_column(String(12), nullable=False)
    aplicada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    reservas_liberadas: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    cumplida_avisada_en: Mapped[datetime | None]
    regreso_pedido_en: Mapped[datetime | None]
    regreso_desde: Mapped[datetime | None]
    regreso_hasta: Mapped[datetime | None]
    regreso_preguntado_en: Mapped[datetime | None]
    regreso_periodo: Mapped[str | None] = mapped_column(String(8))
    regreso_limite: Mapped[int | None] = mapped_column(BigInteger)
    regreso_moneda: Mapped[str | None] = mapped_column(String(3))
    terminada_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class PedidoExclusion(Base):
    """Alguien pidió la autoexclusión por correo o teléfono. Se comprueba que es la persona antes de aplicarla."""

    __tablename__ = "jue_pedidos"
    __table_args__ = (
        check_enum("estado", EstadoPedido),
        Index("uq_jue_pedidos_abierto", "usuario_id", unique=True, postgresql_where=text("estado = 'abierto'")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    estado: Mapped[str] = mapped_column(String(12), nullable=False, default=EstadoPedido.ABIERTO)
    canal: Mapped[str] = mapped_column(String(12), nullable=False)
    mensaje: Mapped[str] = mapped_column(Text, nullable=False)
    desde_la_cuenta: Mapped[bool] = mapped_column(nullable=False)  # escribió desde el contacto registrado
    codigo_confirmado_en: Mapped[datetime | None]
    recibido_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    recibido_en: Mapped[datetime] = mapped_column(nullable=False)
    vence_en: Mapped[datetime] = mapped_column(nullable=False)
    resuelto_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelto_en: Mapped[datetime | None]
    nota: Mapped[str | None] = mapped_column(Text)


class IntentoCuenta(Base):
    """Otra cuenta que coincide con una autoexclusión: por cédula (se frenó sola) o por el mismo celular (la revisa una
    persona: compartir celular no basta para bloquear)."""

    __tablename__ = "jue_intentos"
    __table_args__ = (
        check_enum("estado", EstadoIntento),
        CheckConstraint("coincide IN ('documento', 'celular')", name="coincide_valido"),
        CheckConstraint("coincide = 'documento' OR cuenta_id IS NOT NULL", name="celular_con_cuenta"),
        Index("uq_jue_intentos_par", "autoexclusion_id", "cuenta_id", "coincide", unique=True),
        Index("ix_jue_intentos_estado", "estado", "creado_en"),
        Index("ix_jue_intentos_cuenta", "cuenta_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    autoexclusion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("jue_autoexclusiones.id"), nullable=False)
    cuenta_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    coincide: Mapped[str] = mapped_column(String(12), nullable=False)
    estado: Mapped[str] = mapped_column(String(20), nullable=False)
    veces: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    creado_en: Mapped[datetime] = mapped_column(nullable=False)
    vence_en: Mapped[datetime | None]
    verificacion_pedida_en: Mapped[datetime | None]
    resuelto_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelto_en: Mapped[datetime | None]
    nota: Mapped[str | None] = mapped_column(Text)


class ConsultaDatos(Base):
    """Quién del equipo miró los datos de una persona con autoexclusión, cuándo y para qué. No se borra ni se edita."""

    __tablename__ = "jue_consultas"
    __table_args__ = (Index("ix_jue_consultas_persona", "autoexclusion_id", "visto_en"),)

    id: Mapped[uuid.UUID] = id_uuid()
    autoexclusion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("jue_autoexclusiones.id"), nullable=False)
    actor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    motivo_codigo: Mapped[str] = mapped_column(String(40), nullable=False)
    explicacion: Mapped[str] = mapped_column(Text, nullable=False)
    visto_en: Mapped[datetime] = mapped_column(nullable=False)
    hasta: Mapped[datetime] = mapped_column(nullable=False)


class CompraFrenada(Base):
    """Compras que no pasaron, para contarlas. Sin la rifa ni los números: solo por qué y cuánto."""

    __tablename__ = "jue_frenadas"
    __table_args__ = (
        CheckConstraint("motivo IN ('limite', 'pausa', 'autoexclusion', 'verificacion')", name="motivo_valido"),
        Index("ix_jue_frenadas_creada", "creada_en"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    motivo: Mapped[str] = mapped_column(String(16), nullable=False)
    monto: Mapped[int] = mapped_column(BigInteger, nullable=False)
    moneda: Mapped[str] = mapped_column(String(3), nullable=False)
    creada_en: Mapped[datetime] = mapped_column(nullable=False)


class PreguntaLimite(Base):
    """A quien no tiene límites y pasó de cierta cifra en el mes se le pregunta una vez si quiere uno."""

    __tablename__ = "jue_preguntas"
    __table_args__ = (Index("uq_jue_preguntas_mes", "usuario_id", "mes", unique=True),)

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    mes: Mapped[date] = mapped_column(Date, nullable=False)
    vista_en: Mapped[datetime | None]
    creada_en: Mapped[datetime] = mapped_column(nullable=False)
