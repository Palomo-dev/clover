from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class PedidoAprobacion(BaseModel):
    accion: str = Field(min_length=1, max_length=48, examples=["configuracion.cambiar_parametro"])
    objeto_id: str = Field(min_length=1, max_length=64, examples=["comision_plataforma_pb"])
    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["comite_producto"])
    motivo_detalle: str | None = Field(default=None, max_length=2000)
    datos: dict[str, Any] = Field(default_factory=dict, examples=[{"valor": 900}])


class SegundaAprobacion(BaseModel):
    nota: str | None = Field(default=None, max_length=500)


class RechazoAprobacion(BaseModel):
    motivo_codigo: str | None = Field(default=None, max_length=48)
    motivo_detalle: str | None = Field(default=None, max_length=2000)


class PersonaRef(BaseModel):
    id: str
    codigo: str
    nombre: str
    clave: str | None


class Paso(BaseModel):
    quien: PersonaRef | None
    cuando: datetime | None


class PasoSegunda(Paso):
    nota: str | None = None


class RechazoSalida(Paso):
    motivo_codigo: str | None
    motivo_texto: str | None
    motivo_detalle: str | None


class MotivoAprobacion(BaseModel):
    codigo: str
    texto: str | None
    detalle: str


class AprobacionSalida(BaseModel):
    """Doble aprobación (`DobleAprobacion` del panel). `puedes_*` y `razon` son para quien consulta."""

    id: str
    codigo: str
    accion: str
    titulo: str
    objeto_tipo: str
    objeto_id: str
    rifa_codigo: str | None
    estado: str
    motivo: MotivoAprobacion
    datos: dict[str, Any]
    primera: Paso
    segunda: PasoSegunda | None
    rechazo: RechazoSalida | None
    cancelada_en: datetime | None
    resultado: dict[str, Any] | None
    puedes_aprobar: bool
    puedes_rechazar: bool
    puedes_cancelar: bool
    razon: str | None


class AccionSalida(BaseModel):
    accion: str
    titulo: str
    objeto_tipo: str
    permiso_pedir: str
    permiso_aprobar: str
    lista_motivos: str
    lista_rechazo: str | None


class MotivoSalida(BaseModel):
    lista: str
    codigo: str
    texto: str
    minimo_detalle: int
    detalle_opcional: bool
