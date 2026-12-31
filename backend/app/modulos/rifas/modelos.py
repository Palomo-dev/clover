"""Rifas: la rifa (premio, números, sorteo, póliza, pagos previos, autorización), sus evidencias y su
historial de estados."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    CheckConstraint,
    ForeignKey,
    Index,
    Sequence,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    event,
    inspect,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, Session, mapped_column, relationship

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid, para_buscar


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


class TipoSorteo(StrEnum):
    """Cómo se elige al ganador (norma §6.1 y §15.2.8)."""

    LOTERIA = "loteria"
    GNA = "gna"  # número aleatorio verificable (módulo `transparencia`)


E = EstadoRifa
MAQUINA_RIFA = MaquinaEstados[EstadoRifa](
    "la rifa",
    {
        E.BORRADOR: [E.EN_REVISION, E.CANCELADA],
        E.EN_REVISION: [E.APROBADA, E.DEVUELTA, E.RECHAZADA],
        E.DEVUELTA: [E.EN_REVISION, E.CANCELADA],
        # Segunda ronda: desistir del trámite (A5) devuelve la rifa al rifador; el operador puede pedir observaciones.
        # «Verificada por Clover»: de aprobada se publica directo (sin radicar). Qué camino toca lo decide el nivel de
        # la rifa en `ciclo.cambiar_estado`.
        E.APROBADA: [E.RADICADA, E.DEVUELTA, E.EN_VENTA],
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
    E.GANADOR_NO_VENDIDO: "Ganador no vendido",
    E.SORTEADA: "Sorteada",
    E.PREMIO_ENTREGADO: "Premio entregado",
    E.LIQUIDADA: "Liquidada",
    E.CANCELADA: "Cancelada",
}


class TipoLugar(StrEnum):
    MUNICIPIO = "municipio"
    DEPARTAMENTO = "departamento"
    PAIS = "pais"


class Autoridad(StrEnum):
    """A quién le corresponde autorizar la rifa según dónde se vende (rifas/autoridades.py)."""

    ALCALDIA = "alcaldia"
    LOTERIA_BOGOTA = "loteria_bogota"
    SOCIEDAD_DEPARTAMENTAL = "sociedad_departamental"
    COLJUEGOS = "coljuegos"


class ModoPoliza(StrEnum):
    ALIADA = "aliada"  # se cotiza y paga con la aseguradora aliada, junto con los derechos
    PROPIA = "propia"  # el rifador sube una póliza que ya tiene
    RESPALDO = "respaldo"  # sin aseguradora: responde Clover (módulo `respaldo`). No es un seguro ni una póliza


class TipoEvidencia(StrEnum):
    FACTURA = "factura"
    SERIAL = "serial"
    PROPIEDAD = "propiedad"
    FOTO = "foto"
    VIDEO = "video"  # de la rifa entera; las demás son de un premio
    # Papeles de una vivienda (combos, 24/12/2026)
    TRADICION = "tradicion"
    AVALUO = "avaluo"
    PAZ_Y_SALVO = "paz_y_salvo"


class EstadoPremio(StrEnum):
    """La revisión de cada premio. Su entrega vive en `de_entregas` (una por premio)."""

    POR_REVISAR = "por_revisar"
    APROBADO = "aprobado"
    DEVUELTO = "devuelto"


class QuienPagaGastos(StrEnum):
    """Impuesto del premio, escritura, registro, traspasos y matrículas."""

    RIFADOR = "rifador"
    GANADOR = "ganador"


CODIGO_RIFA_SEQ = Sequence("rifa_codigo_seq", start=200)


class Rifa(Base):
    __tablename__ = "rifas"
    __table_args__ = (
        check_enum("estado", EstadoRifa),
        check_enum("poliza_modo", ModoPoliza),
        CheckConstraint("valor_premio IS NULL OR valor_premio > 0", name="valor_premio_positivo"),
        CheckConstraint("precio_boleto IS NULL OR precio_boleto > 0", name="precio_positivo"),
        CheckConstraint("moneda ~ '^[A-Z]{3}$'", name="moneda_iso"),
        CheckConstraint("compra_minima >= 1", name="compra_minima_positiva"),
        check_enum("tipo_lugar", TipoLugar),
        CheckConstraint(
            "modo_operador IN ('simulado', 'aliado', 'propio', 'sin_operador')", name="modo_operador_valido"
        ),
        CheckConstraint("nivel_garantias IN ('verificada', 'cinco_garantias')", name="nivel_garantias_valido"),
        CheckConstraint("nivel_garantias IS NOT NULL OR estado IN ('borrador', 'cancelada')", name="nivel_al_enviar"),
        # Una rifa «verificada» nunca tiene autorización, póliza ni derechos: ni por error ni de relleno.
        CheckConstraint(
            "COALESCE(nivel_garantias, '') <> 'verificada' OR ("
            "modo_operador = 'sin_operador' AND numero_autorizacion IS NULL AND radicado IS NULL "
            "AND autorizada_en IS NULL AND poliza_modo IS NULL AND poliza_numero IS NULL "
            "AND derechos_pagados IS NULL AND comprobante_derechos IS NULL)",
            name="verificada_sin_operador",
        ),
        check_enum("autoridad", Autoridad),
        CheckConstraint("(autoridad IS NULL) = (autoridad_nombre IS NULL)", name="autoridad_con_nombre"),
        CheckConstraint(
            "COALESCE(nivel_garantias, '') <> 'verificada' OR autoridad IS NULL", name="verificada_sin_autoridad"
        ),
        check_enum("quien_paga_gastos", QuienPagaGastos),
        check_enum("tipo_sorteo", TipoSorteo),
        Index("ix_rifas_rifador_estado", "rifador_id", "estado"),
        Index("ix_rifas_estado_sorteo", "estado", "fecha_sorteo"),
        Index("ix_rifas_buscar", text("nombre_buscar gin_trgm_ops"), postgresql_using="gin"),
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
    # «verificada» | «cinco_garantias» (catalogo/niveles.py). Vacío en borrador; se fija al enviar a revisión.
    nivel_garantias: Mapped[str | None] = mapped_column(String(20))

    # R7 · Premio. Los premios están en `premios_rifa`; aquí queda lo que se muestra de la rifa entera: con un solo
    # premio, sus datos; en un combo, el nombre del combo, la categoría de la portada y la SUMA de los valores.
    es_combo: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    nombre_automatico: Mapped[bool] = mapped_column(nullable=False, default=True, server_default=text("true"))
    quien_paga_gastos: Mapped[str | None] = mapped_column(String(12))
    nombre_premio: Mapped[str | None] = mapped_column(String(60))
    nombre_buscar: Mapped[str | None] = para_buscar("nombre_premio")
    categoria: Mapped[str | None] = mapped_column(String(60))
    descripcion: Mapped[str | None] = mapped_column(String(600))
    valor_premio: Mapped[int | None]

    # R8 · Números y precio
    # Tamaño del catálogo configurable `tamanos_rifa` (100, 1.000, 10.000, 100.000…).
    cantidad_boletos: Mapped[int | None] = mapped_column(ForeignKey("tamanos_rifa.cantidad"))
    precio_boleto: Mapped[int | None]
    # Boletos que hay que llevar como mínimo en una compra (1 = sin mínimo). Queda fija al publicar.
    compra_minima: Mapped[int] = mapped_column(nullable=False, default=1, server_default="1")

    # R9 · Sorteo. Con número aleatorio (`gna`) no hay lotería.
    tipo_sorteo: Mapped[str] = mapped_column(
        String(16), nullable=False, default=TipoSorteo.LOTERIA, server_default="loteria"
    )
    loteria_codigo: Mapped[str | None] = mapped_column(ForeignKey("loterias.codigo"))
    fecha_sorteo: Mapped[datetime | None]
    cierre_ventas_en: Mapped[datetime | None]
    # Dónde se vende (rifas/lugares.py). Los códigos DANE van en `rifas_lugares`; vacío en todo el país.
    pais: Mapped[str] = mapped_column(String(2), nullable=False, default="CO", server_default="CO")
    tipo_lugar: Mapped[str] = mapped_column(String(12), nullable=False, default="pais", server_default="pais")
    moneda: Mapped[str] = mapped_column(String(3), nullable=False, default="COP", server_default="COP")
    lugar_fuente: Mapped[str | None] = mapped_column(String(120))  # acto o persona que lo dijo, si se registró
    # A quién le corresponde autorizarla. Se escribe al enviarla con las cinco garantías y sigue al lugar de venta.
    autoridad: Mapped[str | None] = mapped_column(String(24))
    autoridad_nombre: Mapped[str | None] = mapped_column(String(160))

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


class RifaLugar(Base):
    """Un municipio (5 cifras) o departamento (2 cifras) DANE donde se vende la rifa."""

    __tablename__ = "rifas_lugares"
    __table_args__ = (
        CheckConstraint("codigo ~ '^[0-9]{2}([0-9]{3})?$'", name="codigo_dane"),
        Index("ix_rifas_lugares_codigo", "codigo"),
    )

    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True)
    codigo: Mapped[str] = mapped_column(String(5), primary_key=True)


class PremioRifa(Base):
    """Un premio de la rifa. Una rifa normal tiene uno; un combo, de 2 a 5, todos para la misma persona."""

    __tablename__ = "premios_rifa"
    __table_args__ = (
        check_enum("estado", EstadoPremio),
        CheckConstraint("valor IS NULL OR valor > 0", name="valor_positivo"),
        CheckConstraint("orden >= 1", name="orden_positivo"),
        # Diferida: reordenar cambia varios `orden` en la misma transacción.
        UniqueConstraint("rifa_id", "orden", name="uq_premios_rifa_orden", deferrable=True, initially="DEFERRED"),
        Index("ix_premios_rifa_categoria", "categoria"),
        Index("ix_premios_rifa_buscar", text("nombre_buscar gin_trgm_ops"), postgresql_using="gin"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), index=True, nullable=False)
    orden: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 1: la portada
    nombre: Mapped[str | None] = mapped_column(String(60))
    nombre_buscar: Mapped[str | None] = para_buscar("nombre")
    categoria: Mapped[str | None] = mapped_column(String(60))
    descripcion: Mapped[str | None] = mapped_column(String(600))
    valor: Mapped[int | None]
    # Según el tipo: área, habitaciones, barrio, ciudad y matrícula inmobiliaria; color, nuevo, qué incluye…
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'"))
    estado: Mapped[str] = mapped_column(
        String(16), nullable=False, default=EstadoPremio.POR_REVISAR, server_default="por_revisar"
    )
    # Al devolverlo: códigos de `devolver_rifa` y lo que lee el rifador.
    motivos: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'"))
    observacion: Mapped[str | None] = mapped_column(Text)
    revisado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    revisado_en: Mapped[datetime | None]
    # Reglas que no cumplen y se aceptaron con doble aprobación: [{regla, evidencia_id, motivo, aprobacion, …}]
    aceptaciones: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'")
    )
    # «Verificada por Clover»: lo que se comprobó al aprobar ESTE premio (mismo formato de `revisiones_rifa`).
    comprobaciones: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'")
    )
    creado_en: Mapped[datetime] = creado_en()

    # Solo para que la rifa se inserte antes que sus premios.
    rifa: Mapped["Rifa"] = relationship(lazy="raise")


class EvidenciaRifa(Base):
    __tablename__ = "evidencias_rifa"
    __table_args__ = (
        check_enum("tipo", TipoEvidencia),
        CheckConstraint("tipo = 'video' OR premio_id IS NOT NULL", name="de_un_premio"),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), index=True)
    # De qué premio es. Vacío solo en el video, que es uno para toda la rifa.
    premio_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("premios_rifa.id", ondelete="CASCADE"), index=True)
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    # Referencia opaca al archivo (en ensayo, un nombre simulado: no se suben archivos reales aún).
    archivo_ref: Mapped[str] = mapped_column(String(160), nullable=False)
    datos: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)  # VIN, serial, factura...
    # Solo en la factura: lo que se leyó y cómo se compara (`facturas.py`). Vacío: nadie la ha leído.
    lectura: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    orden: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    creada_en: Mapped[datetime] = creado_en()

    premio: Mapped["PremioRifa | None"] = relationship(lazy="raise")


class HistorialEstadoRifa(Base):
    __tablename__ = "historial_estados_rifa"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), index=True)
    desde: Mapped[str | None] = mapped_column(String(24))
    hacia: Mapped[str] = mapped_column(String(24), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    motivo: Mapped[str | None] = mapped_column(Text)
    ocurrido_en: Mapped[datetime] = mapped_column(nullable=False)


class RevisionRifa(Base):
    """A4 en «Verificada por Clover»: qué comprobó el equipo del rifador y del premio, quién y con qué evidencia."""

    __tablename__ = "revisiones_rifa"

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id", ondelete="CASCADE"), index=True, nullable=False)
    nivel: Mapped[str] = mapped_column(String(20), nullable=False)
    revisada_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    revisada_en: Mapped[datetime] = mapped_column(nullable=False)
    # [{clave, grupo, texto, evidencias: [referencias], nota}]
    comprobaciones: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False)


# ---- Una rifa siempre tiene su premio 1 -----------------------------------------------------------------------
# Quien crea o edita una rifa de un solo premio escribe en `rifas`, como siempre; el premio 1 se mantiene igual sin que
# nadie tenga que acordarse. En un combo manda `premios_rifa` y `rifas/premios.py` lleva la suma a la rifa.

_CAMPOS_PREMIO = (
    ("nombre", "nombre_premio"),
    ("categoria", "categoria"),
    ("descripcion", "descripcion"),
    ("valor", "valor_premio"),
)


def _primer_premio(db: Session, rifa_id: uuid.UUID) -> "PremioRifa | None":
    nuevos = [p for p in db.new if isinstance(p, PremioRifa) and p.rifa_id == rifa_id]
    if nuevos:
        return min(nuevos, key=lambda p: p.orden)
    with db.no_autoflush:
        return db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa_id).order_by(PremioRifa.orden).limit(1))


@event.listens_for(Session, "before_flush")
def _mantener_premio(db: Session, _contexto: Any, _instancias: Any) -> None:
    for rifa in [o for o in db.new if isinstance(o, Rifa)]:
        if rifa.id is None:
            rifa.id = uuid.uuid4()
        if not rifa.es_combo and not any(isinstance(p, PremioRifa) and p.rifa_id == rifa.id for p in db.new):
            db.add(
                PremioRifa(
                    id=uuid.uuid4(),
                    rifa_id=rifa.id,
                    orden=1,
                    estado=estado_premio_de(rifa),
                    **{suyo: getattr(rifa, de_rifa) for suyo, de_rifa in _CAMPOS_PREMIO},
                )
            )
    for rifa in [o for o in db.dirty if isinstance(o, Rifa) and not o.es_combo]:
        estado = inspect(rifa)
        cambiados = [(suyo, de_rifa) for suyo, de_rifa in _CAMPOS_PREMIO if estado.attrs[de_rifa].history.has_changes()]
        cambia_estado = estado.attrs["estado"].history.has_changes()
        premio = _primer_premio(db, rifa.id) if cambiados or cambia_estado else None
        if premio is not None:
            if cambia_estado:
                premio.estado = estado_premio_de(rifa)
            for suyo, de_rifa in cambiados:
                setattr(premio, suyo, getattr(rifa, de_rifa))
    for ev in [o for o in db.new if isinstance(o, EvidenciaRifa)]:
        if ev.premio_id is None and ev.tipo != TipoEvidencia.VIDEO:
            premio = _primer_premio(db, ev.rifa_id)
            ev.premio_id = premio.id if premio else None


def estado_premio_de(rifa: Rifa) -> EstadoPremio:
    """El estado que le toca al premio según dónde va la rifa (también lo usa la migración 0022, en SQL)."""
    if rifa.estado == E.DEVUELTA:
        return EstadoPremio.DEVUELTO
    if rifa.estado in (None, E.BORRADOR, E.EN_REVISION, E.RECHAZADA) or (
        rifa.estado == E.CANCELADA and rifa.publicada_en is None
    ):
        return EstadoPremio.POR_REVISAR
    return EstadoPremio.APROBADO
