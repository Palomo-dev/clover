"""Cuerpos de las peticiones de `soporte_control` (las respuestas son JSON documentado en cada ruta)."""

from datetime import date
from typing import Any

from pydantic import BaseModel, Field


class ReclamoNuevo(BaseModel):
    tipo: str = Field(description="Código de la lista de GET …/tipos (pago, boleto, sorteo, entrega, cuenta, otro…)")
    descripcion: str = Field(description="Qué pasó: de 20 a 1.000 caracteres")
    rifa_codigo: str | None = Field(default=None, examples=["RF-00142"])
    referencia: str | None = Field(default=None, max_length=64, description="Pago, boleto o reserva relacionados")
    asunto: str | None = Field(default=None, max_length=160, description="Opcional; si falta se toma de la descripción")
    adjuntos: list[str] = Field(
        default_factory=list, description="Hasta 3 referencias ARC-… (propósito adjunto_reclamo)"
    )


class MensajeApp(BaseModel):
    texto: str = Field(max_length=2000)
    adjuntos: list[str] = Field(default_factory=list)


class CasoPanelNuevo(BaseModel):
    tipo: str = "pago"
    asunto: str | None = Field(default=None, max_length=160)
    descripcion: str
    usuario_codigo: str | None = Field(default=None, examples=["US-100552"])
    rifa_codigo: str | None = None
    referencia: str | None = Field(default=None, max_length=64)
    motivo_codigo: str = Field(description="Lista «abrir_caso»")
    motivo_detalle: str = ""


class Asignacion(BaseModel):
    responsable: str | None = Field(default=None, description="Código US-… o usuario del panel; vacío = tomarlo tú")


class MensajePanel(BaseModel):
    texto: str = Field(max_length=2000)
    interno: bool = Field(default=False, description="Nota del equipo: el usuario no la ve")
    esperar_usuario: bool = Field(default=False, description="Deja el caso «esperando al usuario»")


class Escalamiento(BaseModel):
    area: str = Field(description="finanzas | cumplimiento | operaciones")
    motivo_codigo: str = Field(description="Lista «sop_escalar_caso»")
    motivo_detalle: str = ""


class Resolucion(BaseModel):
    resultado: str = Field(description="accion_tomada | sin_accion")
    respuesta: str | None = Field(default=None, description="Respuesta para el usuario (obligatoria con acción)")
    accion: str | None = Field(default=None, max_length=48, examples=["emitir_boleto", "devolucion_pedida"])
    motivo_codigo: str | None = Field(default=None, description="Lista «cerrar_sin_accion» (si es sin acción)")
    motivo_detalle: str | None = None


class Decision(BaseModel):
    decision: str = Field(
        description="Fraude: descartar | bloquear | escalar. Chat: mantener_bloqueo | levantar_bloqueo | escalar"
    )
    usuarios: list[str] = Field(
        default_factory=list, description="Cuentas a bloquear (códigos US-…); solo de la alerta"
    )
    motivo_codigo: str | None = None
    motivo_detalle: str | None = None
    area: str | None = Field(default=None, description="Al escalar: cumplimiento | finanzas | operaciones")
    pausar_entrega_rifa: str | None = Field(default=None, examples=["RF-00153"])
    mensaje_al_usuario: str | None = Field(default=None, max_length=1000)
    mensaje_para: str | None = Field(default=None, description="Código US-… de quien recibe el mensaje")
    proponer_advertencia: bool = Field(
        default=False, description="Queda en Sanciones hasta que la apruebe otra persona: `decision_datos.advertencia`"
    )
    advertencia_para: str | None = Field(
        default=None, description="Código US-… de la alerta. En un chat, sin él va a quien escribió el mensaje"
    )
    nota: str | None = None


class BloqueoCuenta(BaseModel):
    motivo_codigo: str = Field(description="Lista «bloquear_cuenta» (o «levantar_bloqueo_cuenta» al levantar)")
    motivo_detalle: str = ""
    alerta: str | None = Field(default=None, description="Código CS-… de la alerta que origina el bloqueo")
    caso: str | None = Field(default=None, description="Código CS-… del caso que origina el bloqueo")


class CambioConfiguracion(BaseModel):
    seccion: str = Field(description="parametro | loteria | tamano | categoria | permiso | rol_persona | pais")
    objeto: str = Field(description="Clave, código de lotería, categoría o país, cantidad, rol o código US-…")
    cambio: dict[str, Any] = Field(
        description=(
            "parametro {valor} · loteria {habilitada?, dia_semana?, hora_sorteo?, nombre?} · tamano {estado} · "
            "categoria {estado?, nombre?, grupo?, grupo_nombre?} · permiso {permiso, dar} · rol_persona {rol} · "
            "pais {autoridad?, idioma_legal?, activo?}"
        )
    )
    vigente_desde: date | None = Field(default=None, description="Si es futura, el cambio rige desde ese día")
    motivo_codigo: str = Field(description="Lista «configuracion»; parámetros de ley: «norma_autoridad»")
    motivo_detalle: str = ""


class MotivoVentas(BaseModel):
    motivo_codigo: str | None = Field(default=None, description="Lista «suspender_ventas» o «reanudar_ventas»")
    motivo_detalle: str | None = Field(default=None, max_length=1000)


class PedidoExportacion(BaseModel):
    reporte: str = Field(
        description="rifas | ventas | resultados | derechos | bitacora | ficha; con Transparencia activa, también "
        "sorteos-y-pruebas | boletos-sellados | transmisiones (sus fechas filtran por el sorteo, la compra o la "
        "transmisión)"
    )
    formato: str = Field(default="pdf", description="pdf | xlsx | csv")
    desde: date | None = None
    hasta: date | None = None
    loteria: str | None = None
    estado: str | None = None
    rifador: str | None = None
    q: str | None = None
    rifa_codigo: str | None = Field(default=None, description="Para la ficha completa de una rifa")
