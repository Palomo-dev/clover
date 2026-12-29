"""Tablas del módulo regalos (prefijo `reg_`). Clover no toca esa plata: aquí no hay movimientos de dinero, solo el
compromiso, la prueba de cómo se eligió, los plazos y la prueba de entrega. Pesos enteros."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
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
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid


class TipoRegalo(StrEnum):
    BONO = "bono"
    PRODUCTO = "producto"
    DINERO = "dinero"


class EstadoRonda(StrEnum):
    PROGRAMADO = "programado"
    CERRADO = "cerrado"  # lista cerrada y con huella; todavía sin número
    SOLICITADO = "solicitado"  # se pidió el número al azar
    ENTREGANDO = "entregando"  # ya se sabe quiénes ganaron
    CUMPLIDO = "cumplido"
    CANCELADO = "cancelado"


_R = EstadoRonda
SIN_ELEGIR = {_R.PROGRAMADO, _R.CERRADO, _R.SOLICITADO}
MAQUINA_RONDA = MaquinaEstados[EstadoRonda](
    "el regalo",
    {
        _R.PROGRAMADO: [_R.CERRADO, _R.CANCELADO],
        _R.CERRADO: [_R.SOLICITADO, _R.CANCELADO],
        _R.SOLICITADO: [_R.ENTREGANDO, _R.CANCELADO],
        _R.ENTREGANDO: [_R.CUMPLIDO],
        _R.CUMPLIDO: [],
        _R.CANCELADO: [],
    },
)


class EstadoGanador(StrEnum):
    POR_DATOS = "por_datos"  # «Elegido»: tiene 7 días para dejar sus datos
    POR_ENTREGAR = "por_entregar"
    ENVIADO = "enviado"
    CUMPLIDO = "cumplido"
    VENCIDO = "vencido"  # no dejó sus datos: se eligió a otra persona
    ATRASADO = "atrasado"  # frena al rifador
    EN_REVISION = "en_revision"  # dice que no llegó, o la prueba no coincide


_G = EstadoGanador
GANADOR_FINAL = {_G.CUMPLIDO, _G.VENCIDO}
MAQUINA_GANADOR = MaquinaEstados[EstadoGanador](
    "la entrega del regalo",
    {
        _G.POR_DATOS: [_G.POR_ENTREGAR, _G.VENCIDO],
        _G.POR_ENTREGAR: [_G.ENVIADO, _G.ATRASADO, _G.EN_REVISION],
        _G.ATRASADO: [_G.ENVIADO, _G.EN_REVISION, _G.CUMPLIDO],
        _G.ENVIADO: [_G.CUMPLIDO, _G.EN_REVISION],
        _G.EN_REVISION: [_G.ENVIADO, _G.POR_ENTREGAR, _G.CUMPLIDO],
        _G.CUMPLIDO: [],
        _G.VENCIDO: [],
    },
)


class EstadoPrueba(StrEnum):
    COINCIDE = "coincide"
    A_PERSONA = "a_persona"
    ACEPTADA = "aceptada"  # por una persona
    RECHAZADA = "rechazada"


class Ronda(Base):
    __tablename__ = "reg_rondas"
    __table_args__ = (
        check_enum("tipo", TipoRegalo),
        check_enum("estado", EstadoRonda),
        UniqueConstraint("rifa_id", "consecutivo", name="uq_reg_rondas_rifa_consecutivo"),
        CheckConstraint("valor > 0", name="valor_positivo"),
        CheckConstraint("cantidad > 0", name="cantidad_positiva"),
        # Nunca hay número sin que antes exista la huella de la lista.
        CheckConstraint("numero_aleatorio IS NULL OR huella_lista IS NOT NULL", name="lista_antes_que_numero"),
        Index("uq_reg_rondas_clave", "rifa_id", "clave_cliente", unique=True),
        Index("ix_reg_rondas_por_elegir", "elegir_en", postgresql_where=text("elegidos_en IS NULL")),
        Index("ix_reg_rondas_rifador", "rifador_id"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)  # RG-0142-3
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False)
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    consecutivo: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    clave_cliente: Mapped[str | None] = mapped_column(String(64))  # repetir el envío no crea dos
    nombre: Mapped[str] = mapped_column(String(80), nullable=False)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    descripcion: Mapped[str | None] = mapped_column(String(160))  # la tienda del bono o el producto
    foto_ref: Mapped[str | None] = mapped_column(String(40))
    vence_bono: Mapped[date | None]
    valor: Mapped[int] = mapped_column(BigInteger, nullable=False)  # por persona
    cantidad: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    elegir_en: Mapped[datetime] = mapped_column(nullable=False)
    ahora_mismo: Mapped[bool] = mapped_column(nullable=False, default=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoRonda.PROGRAMADO)
    compromiso: Mapped[str] = mapped_column(Text, nullable=False)
    compromiso_en: Mapped[datetime] = mapped_column(nullable=False)
    # Cómo se eligió
    version: Mapped[str] = mapped_column(String(16), nullable=False)
    lista_cerrada_en: Mapped[datetime | None]
    participantes: Mapped[int | None]
    excluidos: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    huella_lista: Mapped[str | None] = mapped_column(String(64))
    generador: Mapped[str | None] = mapped_column(String(80))
    generador_real: Mapped[bool | None]
    solicitud_ref: Mapped[str | None] = mapped_column(String(120))
    solicitud_en: Mapped[datetime | None]
    reenviado_en: Mapped[datetime | None]
    numero_aleatorio: Mapped[str | None] = mapped_column(String(80))
    azar_en: Mapped[datetime | None]
    azar_prueba: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    puestos_usados: Mapped[int] = mapped_column(nullable=False, default=0, server_default=text("0"))
    elegidos_en: Mapped[datetime | None]
    cerrado_en: Mapped[datetime | None]
    cancelado_en: Mapped[datetime | None]
    cancelado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    cancelado_motivo: Mapped[str | None] = mapped_column(Text)
    creado_en: Mapped[datetime] = creado_en()


class Participante(Base):
    """La lista cerrada: una oportunidad por persona. Afuera solo sale la clave, que no dice quién es."""

    __tablename__ = "reg_participantes"
    __table_args__ = (UniqueConstraint("ronda_id", "usuario_id", name="uq_reg_participantes_persona"),)

    ronda_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reg_rondas.id", ondelete="CASCADE"), primary_key=True)
    puesto: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False, index=True)
    clave: Mapped[str] = mapped_column(String(24), nullable=False)
    alias: Mapped[str] = mapped_column(String(90), nullable=False)
    boleto: Mapped[str] = mapped_column(String(8), nullable=False)


class AvisoPedido(Base):
    """«Avísame cuando elijan»: quién lo pidió para qué regalo."""

    __tablename__ = "reg_avisos_pedidos"

    ronda_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reg_rondas.id", ondelete="CASCADE"), primary_key=True)
    usuario_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    pedido_en: Mapped[datetime] = mapped_column(nullable=False)


class Ganador(Base):
    __tablename__ = "reg_ganadores"
    __table_args__ = (
        check_enum("estado", EstadoGanador),
        UniqueConstraint("ronda_id", "puesto", name="uq_reg_ganadores_puesto"),
        Index("ix_reg_ganadores_usuario", "usuario_id"),
        Index("ix_reg_ganadores_vivos", "estado", postgresql_where=text("estado NOT IN ('cumplido', 'vencido')")),
        Index("ix_reg_ganadores_persona", "persona_desde", postgresql_where=text("persona_desde IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    ronda_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reg_rondas.id"), nullable=False)
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    orden: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # en qué lugar salió
    puesto: Mapped[int] = mapped_column(nullable=False)
    alias: Mapped[str] = mapped_column(String(90), nullable=False)
    boleto: Mapped[str] = mapped_column(String(8), nullable=False)
    en_lugar_de: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("reg_ganadores.id"))
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoGanador.POR_DATOS)
    elegido_en: Mapped[datetime] = mapped_column(nullable=False)
    datos_vence_en: Mapped[datetime] = mapped_column(nullable=False)
    avisos_datos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1, server_default=text("1"))
    datos: Mapped[dict[str, Any] | None] = mapped_column(JSONB, info=SENSIBLE)
    datos_tapados: Mapped[str | None] = mapped_column(String(120))
    datos_en: Mapped[datetime | None]
    datos_borrar_en: Mapped[datetime | None]
    datos_borrados_en: Mapped[datetime | None]
    entrega_vence_en: Mapped[datetime | None]
    recordatorios: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))
    recordado_en: Mapped[datetime | None]
    # El recordatorio de que un plazo se acerca, una vez por plazo: guardan el plazo que ya se recordó.
    entrega_recordada_para: Mapped[datetime | None]
    confirmar_recordado_para: Mapped[datetime | None]
    atrasado_en: Mapped[datetime | None]
    ultimo_plazo_en: Mapped[datetime | None]
    enviado_en: Mapped[datetime | None]
    a_tiempo: Mapped[bool | None]
    confirmar_vence_en: Mapped[datetime | None]
    # Dice que no llegó
    reclamos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))
    reclamo_motivo: Mapped[str | None] = mapped_column(String(24))
    reclamo_detalle: Mapped[str | None] = mapped_column(String(200))
    reclamo_en: Mapped[datetime | None]
    reclamo_ref: Mapped[str | None] = mapped_column(String(40))
    respuesta_rifador: Mapped[str | None] = mapped_column(String(500))
    respuesta_en: Mapped[datetime | None]
    arreglo_vence_en: Mapped[datetime | None]
    # Lo ve una persona de Clover
    persona_motivo: Mapped[str | None] = mapped_column(String(24))
    persona_desde: Mapped[datetime | None]
    persona_vence_en: Mapped[datetime | None]
    decision: Mapped[str | None] = mapped_column(String(32))
    decision_texto: Mapped[str | None] = mapped_column(Text)
    decidido_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    decidido_en: Mapped[datetime | None]
    # Cierre
    cerrado_en: Mapped[datetime | None]
    cerrado_por: Mapped[str | None] = mapped_column(String(16))  # ganador, sistema o persona
    agradecimiento: Mapped[str | None] = mapped_column(String(200))
    agradecimiento_publico: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))


class InformacionReclamo(Base):
    """Lo que la persona agrega después de decir que no le llegó. No se edita ni se borra."""

    __tablename__ = "reg_reclamos_informacion"

    id: Mapped[uuid.UUID] = id_uuid()
    ganador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reg_ganadores.id"), nullable=False, index=True)
    reclamo: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # a cuál reclamo de esa persona
    texto: Mapped[str | None] = mapped_column(String(500))
    archivo_ref: Mapped[str | None] = mapped_column(String(40))
    agregada_en: Mapped[datetime] = mapped_column(nullable=False)


class Prueba(Base):
    __tablename__ = "reg_pruebas"
    __table_args__ = (check_enum("estado", EstadoPrueba), Index("ix_reg_pruebas_huella", "huella_archivo"))

    id: Mapped[uuid.UUID] = id_uuid()
    ganador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reg_ganadores.id"), nullable=False, index=True)
    archivo_ref: Mapped[str] = mapped_column(String(40), nullable=False)
    huella_archivo: Mapped[str] = mapped_column(String(64), nullable=False)
    lectura: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    chequeos: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    mostrar_en_canal: Mapped[bool] = mapped_column(nullable=False, default=False)
    subida_en: Mapped[datetime] = mapped_column(nullable=False)
    decidida_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    decidida_en: Mapped[datetime | None]
    motivo: Mapped[str | None] = mapped_column(Text)


class FrenoRegalo(Base):
    """El servidor lo pone solo al vencerse una entrega; quitarlo lo decide una persona."""

    __tablename__ = "reg_frenos"

    id: Mapped[uuid.UUID] = id_uuid()
    ganador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reg_ganadores.id"), unique=True, nullable=False)
    rifador_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False, index=True)
    desde: Mapped[datetime] = mapped_column(nullable=False)
    levantado_en: Mapped[datetime | None]
    levantado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    levantado_motivo: Mapped[str | None] = mapped_column(Text)
