"""Esquemas de entrada y salida del asistente. Entradas estrictas (sin campos extra); salidas con los campos que
usan las pantallas. Las tarjetas (`bloques`) se describen en ENTREGA.md por su `tipo`."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.modulos.boletos.esquemas import UbicacionCompra


class Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- entradas ------------------------------------------------------------------------------------------------------


class ContextoEntrada(Estricto):
    rifa_codigo: str | None = Field(default=None, max_length=12, examples=["RF-00142"])
    paso: str | None = Field(default=None, max_length=16, examples=["evidencias"])
    video: str | None = Field(default=None, max_length=64)


class NuevaConversacion(Estricto):
    app: Literal["compradores", "rifadores"]
    contexto: ContextoEntrada | None = None


class NuevoMensaje(Estricto):
    texto: str = Field(
        min_length=1,
        max_length=4000,
        description="Lo que escribe la persona. Si parece un número "
        "de tarjeta, responde 422 DATOS_DE_TARJETA y no se guarda.",
    )
    adjuntos: list[str] = Field(default_factory=list, max_length=3, description="Referencias ARC-… subidas a /archivos")


class Confirmacion(Estricto):
    confirmo: bool = Field(description="Debe ser true: la persona tocó el botón de confirmar.")
    ubicacion: UbicacionCompra | None = Field(
        default=None,
        description="Para «reservar»: el MISMO objeto que POST /rifas/{codigo}/reservas (latitud, longitud, precisión "
        "y hora del dispositivo). Obligatoria donde la compra normal la exige; si no, queda la marca «sin ubicación».",
    )


class Reporte(Estricto):
    motivo_codigo: str = Field(max_length=40, examples=["empujo_comprar"])
    detalle: str | None = Field(default=None, max_length=600)


class Valoracion(Estricto):
    util: bool


class MensajeHilo(Estricto):
    autor: Literal["comprador", "rifador"]
    texto: str = Field(max_length=2000)


class PedidoSugerencias(Estricto):
    rifa_codigo: str = Field(max_length=12)
    conversacion_id: str | None = Field(default=None, max_length=64, description="Id del módulo de mensajes")
    mensajes: list[MensajeHilo] = Field(default_factory=list, max_length=20, description="Sustituto: últimos mensajes")


class ConfigAutomaticas(Estricto):
    activa: bool
    modo: Literal["espera", "al_instante"] = "espera"
    temas: list[Literal["fecha", "precio", "ganador", "autorizacion", "entrega"]] = Field(default_factory=list)


class MensajeComprador(Estricto):
    rifa_codigo: str = Field(max_length=12)
    texto: str = Field(min_length=1, max_length=1000)


class ReporteAutomatica(Estricto):
    registro_id: str | None = Field(default=None, max_length=40, description="Id en el registro (rifador)")
    mensaje_id: str | None = Field(
        default=None, max_length=64, description="Id del mensaje automático en el chat, si no tienes el del registro"
    )
    motivo_codigo: str = Field(max_length=40, examples=["dato_equivocado"])
    detalle: str | None = Field(default=None, max_length=600)


class Correccion(Estricto):
    texto: str = Field(min_length=1, max_length=600)
    fallas: list[str] = Field(min_length=1, max_length=8)
    nota: str | None = Field(default=None, max_length=1000)
    aviso_usuario: str | None = Field(default=None, max_length=1000)
    pausar_tema: bool = False
    avisar_rifador: bool = False


class Escalamiento(Estricto):
    destino: Literal["cumplimiento", "superadministrador", "reportes"]
    motivo_codigo: str = Field(max_length=40)
    detalle: str = Field(min_length=1, max_length=1000)


class Cierre(Estricto):
    motivo_codigo: str = Field(max_length=40)
    detalle: str | None = Field(default=None, max_length=1000)


class CambioLimite(Estricto):
    limite: int = Field(ge=0, le=10_000_000, description="Pesos al mes")
    motivo_codigo: str = Field(max_length=40)
    detalle: str | None = Field(default=None, max_length=1000)


class ContenidoEntrada(Estricto):
    texto: str = Field(default="", max_length=4000)
    subtitulos: list[str] = Field(default_factory=list, max_length=200)
    rifa_codigo: str | None = Field(
        default=None, max_length=12, description="Rifa del video: revisa que no afirme garantías que no tiene"
    )


# ---- salidas -------------------------------------------------------------------------------------------------------


class Autor(BaseModel):
    tipo: Literal["inteligencia_artificial", "persona", "equipo"]
    nombre: str
    etiqueta: str | None


class MensajeSalida(BaseModel):
    id: str
    orden: int
    rol: Literal["usuario", "asistente", "equipo"]
    autor: Autor
    texto: str
    bloques: list[dict[str, Any]] = Field(description="Tarjetas armadas por el servidor; ver ENTREGA.md")
    sugerencias: list[str]
    creado_en: datetime | None
    interrumpida: bool
    valoracion: str | None


class Presentacion(BaseModel):
    autor: Autor
    texto: str
    inicio: list[str]
    sugerencias: list[str]
    linea_fija: str
    como_funciona: str


class ConversacionSalida(BaseModel):
    id: str
    app: str
    titulo: str = Field(description="Lo primero que preguntó la persona, o «Conversación nueva»")
    contexto: dict[str, Any]
    creada_en: datetime | None
    actividad_en: datetime | None
    linea_fija: str
    mensajes: list[MensajeSalida]
    hay_mas: bool
    cursor_antes: int | None


class AccionSalida(BaseModel):
    id: str
    tipo: str
    estado: str
    datos: dict[str, Any]
    resultado: dict[str, Any] | None
    vence_en: datetime
    creada_en: datetime | None
    resuelta_en: datetime | None


class ConfirmacionSalida(BaseModel):
    accion: AccionSalida
    reserva: dict[str, Any] | None = None
    mensaje: MensajeSalida | None = None
    aviso: str | None = None
    deshacer: bool | None = None
    aplicado_en: str | None = None
    datos: dict[str, Any] | None = None
