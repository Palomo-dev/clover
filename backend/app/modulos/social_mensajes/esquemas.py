"""Cuerpos de las peticiones (las respuestas son diccionarios documentados en ENTREGA.md)."""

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


class NuevoGrupo(_Base):
    nombre: str
    descripcion: str | None = None
    foto_ref: str | None = None
    invitar: list[str] = Field(
        default_factory=list, max_length=100, description="uuid o código de las personas a invitar"
    )
    enlace_activo: bool = True
    entrada: Literal["invitacion", "seguidores"] = "invitacion"


class CambiosGrupo(_Base):
    nombre: str | None = None
    descripcion: str | None = None
    foto_ref: str | None = None
    enlace_activo: bool | None = None
    entrada: Literal["invitacion", "seguidores"] | None = None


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
