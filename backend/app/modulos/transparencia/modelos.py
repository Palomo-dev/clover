"""Tablas del módulo `transparencia` (prefijo `trn_`). Solo tipos estándar: JSON, LargeBinary, Uuid.

Correspondencia con el modelo de datos de la norma (§15.2):
- §15.2.8 `tipo_de_sorteo` → `rifas.tipo_sorteo` (del núcleo);
  `hash_transaccion_blockchain_sorteo` → `trn_sorteos.respuesta_ref`.
- §15.2.9 `código_hash` / `hash_boleto` → `trn_huellas.huella`; `id_blockchain_boleto` → `trn_huellas.id`.
- §15.2.11 boletos en blockchain → `trn_huellas` + `trn_lotes` (`registro_anchor`) + `trn_anclas`.
- §15.2.12 `id_transaccion_blockchain` del ganador → `trn_sorteos.respuesta_ref`.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.estados import MaquinaEstados
from app.core.modelos_comunes import check_enum, creado_en, id_uuid
from app.modulos.rifas.modelos import TipoSorteo as TipoSorteo  # del núcleo; se reexporta para el módulo

# ============================================================== sello


class TipoHuella(StrEnum):
    BOLETO = "boleto"
    LISTA_VENDIDOS = "lista_vendidos"
    ACTA = "acta"
    GRABACION = "grabacion"


class OrigenHuella(StrEnum):
    NUCLEO = "nucleo"  # A-09 hecho: la huella viene del boleto
    SUSTITUTO = "sustituto"  # calculada aquí mientras el núcleo no la publique
    MODULO = "modulo"  # documentos propios (lista, acta, grabación)


class Huella(Base):
    """Una huella SHA-256 de un contenido canónico, con su lugar en un lote y su prueba de Merkle."""

    __tablename__ = "trn_huellas"
    __table_args__ = (
        UniqueConstraint("tipo", "referencia", name="tipo_referencia"),
        check_enum("tipo", TipoHuella),
        check_enum("origen", OrigenHuella),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    tipo: Mapped[str] = mapped_column(String(16), nullable=False)
    referencia: Mapped[str] = mapped_column(String(80), nullable=False)  # código del boleto, de la rifa, del acta…
    boleto_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("boletos.id"), unique=True)
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"), index=True)
    huella: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    version: Mapped[str] = mapped_column(String(16), nullable=False)
    origen: Mapped[str] = mapped_column(String(16), nullable=False)
    contenido: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    hash_pdf: Mapped[str | None] = mapped_column(String(64))  # del último PDF entregado; nulo si aún no se genera
    hashes_pdf_previos: Mapped[list[str] | None] = mapped_column(JSON)  # los que se entregaron antes, también buenos
    lote_id: Mapped[int | None] = mapped_column(ForeignKey("trn_lotes.id"), index=True)
    indice: Mapped[int | None] = mapped_column(Integer)
    prueba: Mapped[list[dict[str, str]] | None] = mapped_column(JSON)
    calculada_en: Mapped[datetime] = mapped_column(nullable=False)


class EstadoLote(StrEnum):
    PENDIENTE = "pendiente"  # armado, aún sin enviar
    SELLANDO = "sellando"  # enviado; esperando el bloque
    SELLADO = "sellado"
    FALLA = "falla"  # el último envío falló; se reintenta solo
    REVISION = "revision"  # agotó los intentos automáticos: lo revisa una persona


MAQUINA_LOTE = MaquinaEstados[EstadoLote](
    "el lote",
    {
        EstadoLote.PENDIENTE: [EstadoLote.SELLANDO, EstadoLote.FALLA],
        EstadoLote.FALLA: [EstadoLote.SELLANDO, EstadoLote.FALLA, EstadoLote.REVISION],
        EstadoLote.REVISION: [EstadoLote.SELLANDO, EstadoLote.FALLA],
        EstadoLote.SELLANDO: [EstadoLote.SELLADO],
        EstadoLote.SELLADO: [],
    },
)


class Lote(Base):
    """Un lote de huellas sellado con una sola raíz de Merkle (`registro_anchor` de §15.2.11)."""

    __tablename__ = "trn_lotes"
    __table_args__ = (check_enum("estado", EstadoLote),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    desde: Mapped[datetime] = mapped_column(nullable=False)
    hasta: Mapped[datetime] = mapped_column(nullable=False)
    cantidad: Mapped[int] = mapped_column(Integer, nullable=False)
    raiz: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoLote.PENDIENTE)
    adaptador: Mapped[str] = mapped_column(String(24), nullable=False)
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    proximo_intento_en: Mapped[datetime | None]
    ultimo_error: Mapped[str | None] = mapped_column(Text)
    marcado_revision_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aviso_demora_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = mapped_column(nullable=False)
    sellado_en: Mapped[datetime | None]

    @property
    def codigo(self) -> str:
        return f"L-{self.id:04d}"


class EstadoAncla(StrEnum):
    PENDIENTE = "pendiente"  # «estado_anchor»: enviada, sin bloque
    CONFIRMADO = "confirmado"


class Ancla(Base):
    """El registro del lote en una cadena de bloques (§15.2.11)."""

    __tablename__ = "trn_anclas"
    __table_args__ = (
        UniqueConstraint("lote_id", "adaptador", name="lote_adaptador"),
        check_enum("estado", EstadoAncla),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    lote_id: Mapped[int] = mapped_column(ForeignKey("trn_lotes.id"), nullable=False, index=True)
    adaptador: Mapped[str] = mapped_column(String(24), nullable=False)
    cadena: Mapped[str] = mapped_column(String(40), nullable=False)  # id_blockchain
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoAncla.PENDIENTE)
    id_anchor: Mapped[str] = mapped_column(String(130), nullable=False)
    altura_block: Mapped[int | None]
    url: Mapped[str | None] = mapped_column(String(300))
    fecha_bloque: Mapped[datetime | None]
    ots: Mapped[bytes | None] = mapped_column(LargeBinary)
    hash_ots: Mapped[str | None] = mapped_column(String(64))
    calendarios: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON)
    enviado_en: Mapped[datetime] = mapped_column(nullable=False)
    confirmado_en: Mapped[datetime | None]
    revisado_en: Mapped[datetime | None]
    proxima_revision_en: Mapped[datetime | None]


class IntentoLote(Base):
    __tablename__ = "trn_intentos_lote"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lote_id: Mapped[int] = mapped_column(ForeignKey("trn_lotes.id"), nullable=False, index=True)
    numero: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    en: Mapped[datetime] = mapped_column(nullable=False)
    resultado: Mapped[str] = mapped_column(String(16), nullable=False)  # ok | falla
    error: Mapped[str | None] = mapped_column(Text)
    manual_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class ListaVendidos(Base):
    """Lista de vendidos sellada al cierre de ventas, en todas las rifas (también con lotería)."""

    __tablename__ = "trn_listas_vendidos"

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, unique=True)
    huella_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("trn_huellas.id"), nullable=False)
    emitidos: Mapped[int] = mapped_column(Integer, nullable=False)
    vendidos: Mapped[int] = mapped_column(Integer, nullable=False)
    cerrada_en: Mapped[datetime] = mapped_column(nullable=False)


# ============================================================== sorteo con número aleatorio


class EstadoSorteoGna(StrEnum):
    PROGRAMADO = "programado"
    ARMANDO = "armando"  # persona 1 armó; falta la 2
    ARMADO = "armado"  # las dos personas: sale solo a la hora autorizada
    SOLICITADO = "solicitado"
    SIN_RESPUESTA = "sin_respuesta"  # procedimiento de falla abierto
    GANADOR = "ganador"  # ganador vendido
    SIN_VENDER = "sin_vender"  # «próximo a reprogramar» (§3.3.3.1 p. 36)
    DETENIDO = "detenido"  # detenido antes de la solicitud, con doble control
    SUSPENDIDO = "suspendido"  # suspendido sin respuesta, con doble control
    NO_ARMADO = "no_armado"  # no se armó a tiempo
    REPROGRAMADO = "reprogramado"  # cerrado: existe un intento nuevo
    CANCELADO = "cancelado"  # la rifa se canceló: no se sortea


E = EstadoSorteoGna
MAQUINA_SORTEO_GNA = MaquinaEstados[EstadoSorteoGna](
    "el sorteo con número aleatorio",
    {
        E.PROGRAMADO: [E.ARMANDO, E.NO_ARMADO, E.DETENIDO, E.CANCELADO],
        E.ARMANDO: [E.ARMADO, E.NO_ARMADO, E.DETENIDO, E.CANCELADO],
        E.ARMADO: [E.SOLICITADO, E.DETENIDO, E.CANCELADO],
        E.SOLICITADO: [E.GANADOR, E.SIN_VENDER, E.SIN_RESPUESTA, E.CANCELADO],
        E.SIN_RESPUESTA: [E.GANADOR, E.SIN_VENDER, E.SUSPENDIDO, E.SOLICITADO, E.CANCELADO],
        E.SIN_VENDER: [E.REPROGRAMADO, E.CANCELADO],
        E.SUSPENDIDO: [E.REPROGRAMADO, E.CANCELADO],
        E.DETENIDO: [E.REPROGRAMADO, E.CANCELADO],
        E.NO_ARMADO: [E.REPROGRAMADO, E.CANCELADO],
        E.GANADOR: [],
        E.REPROGRAMADO: [],
        E.CANCELADO: [],
    },
)
ESTADOS_CERRADOS_GNA = {E.SIN_VENDER, E.SUSPENDIDO, E.DETENIDO, E.NO_ARMADO}


class SorteoGna(Base):
    """Un intento de sorteo con número aleatorio. Nadie escribe `numero_aleatorio`: lo trae el generador."""

    __tablename__ = "trn_sorteos"
    __table_args__ = (
        UniqueConstraint("rifa_id", "intento", name="rifa_intento"),
        check_enum("estado", EstadoSorteoGna),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, index=True)
    intento: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoSorteoGna.PROGRAMADO)
    programado_para: Mapped[datetime] = mapped_column(nullable=False)
    acto: Mapped[str | None] = mapped_column(String(80))
    universo: Mapped[str] = mapped_column(String(16), nullable=False)
    cifras: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    emitidos: Mapped[int] = mapped_column(Integer, nullable=False)
    generador: Mapped[str] = mapped_column(String(24), nullable=False)
    # armado con doble control
    armado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    armado_en: Mapped[datetime | None]
    revision_armado: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON)
    confirmado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    confirmado_en: Mapped[datetime | None]
    revision_confirmacion: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON)
    # solicitud (la hace el sistema)
    lista_huella: Mapped[str | None] = mapped_column(String(64))
    semilla: Mapped[str | None] = mapped_column(String(200))
    solicitud_ref: Mapped[str | None] = mapped_column(String(130), unique=True)
    solicitud_en: Mapped[datetime | None]
    solicitud_datos: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    retraso_segundos: Mapped[int | None] = mapped_column(Integer)
    reenvios: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    ultimo_reenvio_en: Mapped[datetime | None]
    espera_hasta: Mapped[datetime | None]
    aviso_falla_en: Mapped[datetime | None]
    # respuesta (la trae el generador)
    respuesta_ref: Mapped[str | None] = mapped_column(String(130))
    recibido_en: Mapped[datetime | None]
    numero_aleatorio: Mapped[str | None] = mapped_column(String(100))
    prueba: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    prueba_verificada: Mapped[bool | None] = mapped_column(Boolean)
    respuesta_tardia: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    # resultado
    numero_ganador: Mapped[int | None] = mapped_column(Integer)
    vendido: Mapped[bool | None] = mapped_column(Boolean)
    boleto_ganador_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("boletos.id"))
    publicacion: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    motivo_cierre: Mapped[str | None] = mapped_column(Text)
    creado_en: Mapped[datetime] = creado_en()


class AccionDecision(StrEnum):
    DETENER = "detener"
    SEGUIR_ESPERANDO = "seguir_esperando"
    REENVIAR = "reenviar"
    SUSPENDER = "suspender"


class EstadoDecision(StrEnum):
    PROPUESTA = "propuesta"
    APROBADA = "aprobada"
    RECHAZADA = "rechazada"


class Decision(Base):
    """Decisión con doble control sobre un sorteo: una persona propone, otra distinta aprueba."""

    __tablename__ = "trn_decisiones"
    __table_args__ = (check_enum("accion", AccionDecision), check_enum("estado", EstadoDecision))

    id: Mapped[uuid.UUID] = id_uuid()
    sorteo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("trn_sorteos.id"), nullable=False, index=True)
    accion: Mapped[str] = mapped_column(String(24), nullable=False)
    motivo: Mapped[str] = mapped_column(Text, nullable=False)
    hasta: Mapped[datetime | None]
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoDecision.PROPUESTA)
    propuesta_por: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    propuesta_en: Mapped[datetime] = mapped_column(nullable=False)
    resuelta_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    resuelta_en: Mapped[datetime | None]


class EstadoReprogramacion(StrEnum):
    SOLICITADA = "solicitada"  # la pidió el rifador (TR2e)
    REGISTRADA = "registrada"  # persona 1 registró la autorización de la autoridad
    APROBADA = "aprobada"  # persona 2 confirmó: existe el intento nuevo
    RECHAZADA = "rechazada"


class Reprogramacion(Base):
    __tablename__ = "trn_reprogramaciones"
    __table_args__ = (check_enum("estado", EstadoReprogramacion),)

    id: Mapped[uuid.UUID] = id_uuid()
    sorteo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("trn_sorteos.id"), nullable=False, index=True)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, index=True)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    motivo: Mapped[str] = mapped_column(Text, nullable=False)
    fecha_propuesta: Mapped[datetime | None]
    solicitada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    solicitada_en: Mapped[datetime | None]
    acto: Mapped[str | None] = mapped_column(String(80))
    nueva_fecha: Mapped[datetime | None]
    registrada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    registrada_en: Mapped[datetime | None]
    aprobada_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    aprobada_en: Mapped[datetime | None]
    nuevo_sorteo_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("trn_sorteos.id"))


class AvisoAutoridad(Base):
    """Aviso a la autoridad competente. Sin correo configurado queda pendiente (`enviado_en` vacío) y no se pierde."""

    __tablename__ = "trn_avisos_autoridad"
    __table_args__ = (
        Index("ix_trn_avisos_autoridad_pendientes", "creado_en", postgresql_where=text("enviado_en IS NULL")),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    rifa_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rifas.id"), index=True)
    asunto: Mapped[str] = mapped_column(String(200), nullable=False)
    texto: Mapped[str] = mapped_column(Text, nullable=False)
    creado_en: Mapped[datetime] = mapped_column(nullable=False)
    intentos: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    enviado_en: Mapped[datetime | None]
    destino: Mapped[str | None] = mapped_column(String(254))


class Acta(Base):
    """Acta del sorteo: contenido congelado, su huella y dos firmas de personas distintas."""

    __tablename__ = "trn_actas"

    id: Mapped[uuid.UUID] = id_uuid()
    sorteo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("trn_sorteos.id"), nullable=False, unique=True)
    contenido: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    huella: Mapped[str] = mapped_column(String(64), nullable=False)
    generada_en: Mapped[datetime] = mapped_column(nullable=False)
    firma1_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    firma1_en: Mapped[datetime | None]
    firma1_nota: Mapped[str | None] = mapped_column(Text)
    firma2_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    firma2_en: Mapped[datetime | None]
    firma2_nota: Mapped[str | None] = mapped_column(Text)


# ============================================================== transmisión


class EstadoTransmision(StrEnum):
    PROGRAMADA = "programada"
    EN_VIVO = "en_vivo"
    FINALIZADA = "finalizada"


MAQUINA_TRANSMISION = MaquinaEstados[EstadoTransmision](
    "la transmisión",
    {
        EstadoTransmision.PROGRAMADA: [EstadoTransmision.EN_VIVO],
        EstadoTransmision.EN_VIVO: [EstadoTransmision.FINALIZADA],
        EstadoTransmision.FINALIZADA: [],
    },
)


class EstadoSenal(StrEnum):
    LISTA = "lista"  # en espera, lista para salir
    AL_AIRE = "al_aire"
    CAIDA = "caida"


class Transmision(Base):
    __tablename__ = "trn_transmisiones"
    __table_args__ = (
        check_enum("estado", EstadoTransmision),
        check_enum("principal", EstadoSenal),
        check_enum("alterna", EstadoSenal),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    sorteo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("trn_sorteos.id"), nullable=False, unique=True)
    rifa_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("rifas.id"), nullable=False, index=True)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoTransmision.PROGRAMADA)
    proveedor: Mapped[str] = mapped_column(String(24), nullable=False)
    senal_activa: Mapped[str] = mapped_column(String(16), nullable=False, default="principal")
    principal: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoSenal.LISTA)
    alterna: Mapped[str] = mapped_column(String(16), nullable=False, default=EstadoSenal.LISTA)
    principal_caida_desde: Mapped[datetime | None]
    aviso_pantalla: Mapped[str | None] = mapped_column(String(200))
    portada: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    destinos: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False)
    prueba: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    inicio_en: Mapped[datetime | None]
    fin_en: Mapped[datetime | None]
    pico: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    resumen: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    grabacion: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    # Lo que se sabe de las señales reales (`senales.py`). Nunca las claves para transmitir.
    proveedor_datos: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    creada_en: Mapped[datetime] = creado_en()


class EventoTransmision(Base):
    __tablename__ = "trn_eventos_transmision"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    transmision_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("trn_transmisiones.id"), nullable=False, index=True)
    en: Mapped[datetime] = mapped_column(nullable=False)
    tipo: Mapped[str] = mapped_column(String(40), nullable=False)
    detalle: Mapped[str] = mapped_column(Text, nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))


class PresenciaTransmision(Base):
    """Un reproductor abierto. Se borra al terminar la transmisión (`presencia.py`)."""

    __tablename__ = "trn_presencias"

    transmision_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("trn_transmisiones.id", ondelete="CASCADE"), primary_key=True
    )
    sesion: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    destino: Mapped[str] = mapped_column(String(10), nullable=False)
    dispositivo: Mapped[str] = mapped_column(String(12), nullable=False)
    lugar: Mapped[str | None] = mapped_column(String(60))
    primera_en: Mapped[datetime] = mapped_column(nullable=False)
    ultima_en: Mapped[datetime] = mapped_column(nullable=False)


class MuestraAudiencia(Base):
    __tablename__ = "trn_audiencia"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    transmision_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("trn_transmisiones.id"), nullable=False, index=True)
    en: Mapped[datetime] = mapped_column(nullable=False)
    datos: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)


# ============================================================== verificador


class ReporteArchivo(Base):
    """Un PDF que no coincidió con lo sellado, reportado desde el verificador (TC2c)."""

    __tablename__ = "trn_reportes_archivo"

    id: Mapped[uuid.UUID] = id_uuid()
    codigo_boleto: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    hash_archivo: Mapped[str] = mapped_column(String(64), nullable=False)
    diferencias: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False)
    nota: Mapped[str | None] = mapped_column(Text)
    reportado_por: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("usuarios.id"))
    reportado_en: Mapped[datetime] = mapped_column(nullable=False)
