"""Cuerpos de las peticiones (las respuestas son diccionarios documentados en ENTREGA.md)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class _Base(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AbrirConversacion(_Base):
    usuario_id: str | None = Field(None, description="uuid o código «US-100214» de la otra persona")
    rifa_codigo: str | None = Field(
        None, description="Rifa de la que hablan; sin usuario_id, la contraparte es su rifador"
    )


class NuevoMensaje(_Base):
    texto: str | None = Field(None, max_length=20_000)
    adjuntos: list[str] = Field(default_factory=list, description="Referencias «ARC-…» (propósito adjunto_mensaje)")
    rifa_codigo: str | None = Field(None, description="Compartir una rifa (tarjeta)")
    id_cliente: str | None = Field(None, max_length=64, description="Para reintentar sin duplicar")


class Revision(_Base):
    texto: str = Field("", max_length=4_000)


class Lectura(_Base):
    hasta: int | None = Field(None, description="Secuencia hasta la que leyó; vacío = todo")


class Ajustes(_Base):
    silenciada: bool | None = None
    archivada: bool | None = None
    no_leida: bool | None = None
    en_perfil: bool | None = Field(None, description="Solo grupos: que salga en mi perfil, si muestro mis grupos")


class CompraAlRifador(BaseModel):
    rifa_codigo: str
    rifa_titulo: str | None
    rifa_estado: str
    boletos: int
    numeros: list[str] = Field(description="Hasta 100, con sus ceros («0427»)")
    pagado: int = Field(description="Pesos por esos boletos")
    primera_compra_en: datetime


class CompradorDelChat(BaseModel):
    """Nunca lleva nombre, teléfono, documento ni correo: el rifador solo conoce el alias."""

    conversacion_id: str
    codigo: str = Field(description="US-… para bloquear (`PUT /bloqueos/{codigo}`) o reportar")
    alias: str
    foto_url: str | None = Field(description="Solo si la persona la muestra")
    en_clover_desde: int = Field(description="Año")
    te_sigue: bool
    te_sigue_desde: datetime | None
    te_sigue_desde_texto: str | None = Field(description="«Te sigue desde el 14/11/2026»")
    compras: list[CompraAlRifador] = Field(description="Solo de tus rifas, la más reciente primero")
    boletos: int
    pagado: int
    primera_compra_en: datetime | None
    primera_compra_texto: str | None = Field(description="«Te compró por primera vez el 02/12/2026»")
    vacio: str | None
    nota: str


class NuevoGrupo(_Base):
    nombre: str
    descripcion: str | None = None
    foto_ref: str | None = None
    invitar: list[str] = Field(
        default_factory=list, max_length=100, description="uuid o código de las personas a invitar"
    )
    enlace_activo: bool = True
    entrada: Literal["invitacion", "seguidores"] = "invitacion"
    publico: bool = Field(False, description="Sale en la búsqueda y cualquiera puede pedir entrar")
    categoria: str | None = Field(
        None, max_length=40, description="Grupo de interés del catálogo; obligatoria si es público"
    )


class CambiosGrupo(_Base):
    nombre: str | None = None
    descripcion: str | None = None
    foto_ref: str | None = None
    enlace_activo: bool | None = None
    entrada: Literal["invitacion", "seguidores"] | None = None
    publico: bool | None = None
    categoria: str | None = Field(None, max_length=40)


class NuevoEnlace(_Base):
    dias: Literal[1, 7, 30] | None = Field(None, description="Cuántos días sirve; vacío = el valor de Clover (7)")


class Invitar(_Base):
    usuarios: list[str] = Field(min_length=1, max_length=100)


class Unirse(_Base):
    enlace: str | None = None


class CambioRol(_Base):
    rol: Literal["administrador", "miembro"]


class CompartirRifa(_Base):
    rifa_codigo: str
    id_cliente: str | None = None


class NuevaNovedad(_Base):
    texto: str = Field(max_length=20_000)
    titulo: str | None = None
    foto_ref: str | None = None
    id_cliente: str | None = Field(None, max_length=64)


class NuevoReporte(_Base):
    objeto_tipo: str = Field(
        description="mensaje · conversacion · grupo · canal · perfil · (video, pregunta… si su módulo está)"
    )
    objeto_id: str
    motivo_codigo: str
    detalle: str | None = None
    evidencias: list[str] = Field(default_factory=list, description="Capturas «ARC-…» (propósito evidencia_reporte)")
    bloquear: bool = False
    salir_del_grupo: bool = False


class Apelar(_Base):
    texto: str


class Sancionar(_Base):
    tipo: Literal["advertencia", "suspension", "expulsion"]
    dias: int | None = Field(None, description="Solo suspensión: 7, 30 o 90")
    motivo_codigo: str = Field(description="Lista «sancion»")
    detalle_usuario: str = Field(description="Lo ve el usuario tal cual")
    nota_interna: str | None = None
    ocultar_mensajes: bool = True
    avisar_reportantes: bool = True
    cerrar_grupo: bool = False


class Motivo(_Base):
    motivo_codigo: str
    motivo_detalle: str | None = None


class Respuesta(_Base):
    motivo_codigo: str
    respuesta: str = Field(description="La ve el usuario tal cual")


class Cambio(_Base):
    nueva_sancion: Literal["advertencia", "suspension"]
    dias: int | None = None
    motivo_codigo: str
    respuesta: str


class Nota(_Base):
    nota: str | None = None


class DecisionFoto(BaseModel):
    """Rechazar pide un motivo de `GET /admin/motivos?lista=rechazar_foto`."""

    decision: Literal["aprobar", "rechazar"]
    motivo_codigo: str | None = Field(default=None, max_length=48)
    motivo_detalle: str | None = Field(
        default=None, max_length=500, description="Solo lo lee el equipo. Obligatorio si la revisión automática frenó"
    )
