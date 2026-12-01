"""Esquemas de la API de rifadores (R2 a R6) y de la cola de verificaciones del panel (A3).

Los campos de entrada son opcionales a propósito: el servicio valida cada uno y responde con el texto
exacto de la pantalla («Escribe el NIT.», «Elige el banco.»…) en vez del mensaje genérico de validación.
Ninguna respuesta lleva el documento ni el número de cuenta completos: como mucho, los últimos 4.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

# ---- R2 · Registro ------------------------------------------------------------------------------


class SolicitudRegistro(BaseModel):
    """R2 · Crear cuenta de rifador (el correo o celular ya se validó con el código)."""

    tipo_persona: str | None = Field(default=None, examples=["juridica"])
    # Persona natural
    nombre_completo: str | None = Field(default=None, max_length=160)
    numero_cedula: str | None = Field(default=None, max_length=24)
    # Persona jurídica
    razon_social: str | None = Field(default=None, max_length=160, examples=["Motos del Valle S.A.S."])
    nit: str | None = Field(default=None, max_length=24, examples=["900.000.000-5"])
    representante_nombre: str | None = Field(default=None, max_length=120, examples=["Andrés Gómez"])
    representante_cedula: str | None = Field(default=None, max_length=24)
    certificado_camara_ref: str | None = Field(default=None, max_length=120, examples=["certificado-camara.pdf"])
    ciudad: str | None = Field(default=None, max_length=80, examples=["Cali"])
    # Declaraciones (tres casillas, ninguna premarcada)
    mayor_de_edad: bool = False
    acepta_terminos: bool = False
    autoriza_datos: bool = False


class PerfilRifadorRespuesta(BaseModel):
    usuario_id: uuid.UUID
    tipo_persona: str
    tipo_persona_visible: str
    nombre_titular: str
    nit: str | None
    nit_visible: str | None
    representante_nombre: str | None
    documento: str  # «terminada en 4321»
    certificado_camara_ref: str | None
    ciudad: str | None
    estado_verificacion: str
    estado_verificacion_visible: str
    verificado: bool
    insignia: str | None
    verificado_en: datetime | None
    rifas_realizadas: int
    premios_entregados: int
    creado_en: datetime


# ---- R3 / R4 · Verificación ----------------------------------------------------------------------


class SolicitudVerificacion(BaseModel):
    """R3 · Enviar cédula (frente y reverso), autorización biométrica y selfie.

    Las fotos no pasan por Clover: llegan referencias opacas del archivo cifrado en el proveedor.
    `escenario` y `motivo_codigo` solo valen fuera de producción (proveedor simulado).
    """

    cedula_frente_ref: str | None = Field(default=None, max_length=160)
    cedula_reverso_ref: str | None = Field(default=None, max_length=160)
    selfie_ref: str | None = Field(default=None, max_length=160)
    biometria_autorizada: bool
    escenario: Literal["aprobada", "revision_manual", "rechazada"] | None = None
    motivo_codigo: str | None = Field(default=None, max_length=48)


class Hito(BaseModel):
    hito: str
    estado: Literal["hecho", "actual", "pendiente"]
    fecha: datetime | None
    texto: str


class MotivoRechazoRespuesta(BaseModel):
    etiqueta: str = "MOTIVO"
    codigo: str
    texto: str
    como_corregir: list[str]
    boton: str
    paso: str


class RespuestaEstimada(BaseModel):
    etiqueta: str
    en: datetime
    texto: str
    pie: str


class EstadoVerificacionRespuesta(BaseModel):
    """R4 · Estado de la verificación (Aprobada, En revisión manual, Rechazada)."""

    estado: str
    estado_visible: str
    modalidad: str | None  # automatica | revision_manual | videollamada
    titulo: str
    cuerpo: str
    linea_tiempo: list[Hito]
    motivo: MotivoRechazoRespuesta | None
    respuesta_estimada: RespuestaEstimada | None
    bloque_titulo: str | None  # «Qué sigue» · «Mientras tanto» · «Cómo corregirlo»
    bloque: list[str]
    boton: str | None
    enlace: str | None
    pie: str | None
    puede_reintentar: bool
    intento: int
    enviada_en: datetime | None
    resuelta_en: datetime | None


# ---- R5 · Cuenta bancaria ------------------------------------------------------------------------


class SolicitudCuentaBancaria(BaseModel):
    """R5 · Datos bancarios. El número completo nunca se guarda ni se devuelve."""

    banco: str | None = Field(default=None, max_length=80, examples=["Banco Ejemplo"])
    tipo: str | None = Field(default=None, examples=["corriente"])
    numero: str | None = Field(default=None, max_length=40)
    numero_confirmacion: str | None = Field(default=None, max_length=40)
    certificacion_ref: str | None = Field(default=None, max_length=120, examples=["certificacion-bancaria.pdf"])
    # Lo que «lee» la certificación simulada. Si no viene, se asume que coincide.
    titular_certificacion: str | None = Field(default=None, max_length=160)
    numero_certificacion_ultimos4: str | None = Field(default=None, min_length=4, max_length=4)


class CuentaBancariaRespuesta(BaseModel):
    id: uuid.UUID
    banco: str
    tipo: str
    tipo_visible: str
    numero: str  # «terminada en 4321»
    ultimos4: str
    titular: str
    nit_visible: str | None
    certificacion_ref: str
    confirmada: bool
    creada_en: datetime
    mensaje: str | None = None


# ---- R6 · Inicio ---------------------------------------------------------------------------------


class Insignia(BaseModel):
    verificado: bool
    texto: str | None


class AvisoInicio(BaseModel):
    codigo: str
    texto: str
    enlace: str
    pantalla: str


class VentasHoy(BaseModel):
    etiqueta: str
    boletos: int
    boletos_texto: str
    recaudo: int
    recaudo_texto: str
    pie: str


class CupoInicio(BaseModel):
    mes: str
    usadas: int
    maximo: int
    restantes: int
    indicador: str  # «1 de 2»
    texto: str
    pie: str
    accion: str  # «Crear rifa» · «Preparar un borrador»
    puede_enviar: bool
    proximo_mes_desde: str


class RifaInicio(BaseModel):
    codigo: str
    nombre: str | None
    estado: str
    estado_visible: str
    sorteo_en: datetime | None
    sorteo_texto: str | None
    loteria: str | None
    loteria_texto: str | None
    faltan_dias: int | None
    con_ventas: bool
    emitidos: int | None
    vendidos: int | None
    reservados: int | None
    disponibles: int | None
    porcentaje: int | None
    avance_texto: str | None
    recaudo: int | None
    recaudo_texto: str | None
    numero_autorizacion: str | None
    enviada_texto: str | None


class TareaInicio(BaseModel):
    codigo: str
    texto: str
    pantalla: str
    rifa: str | None = None


class EstadoVacio(BaseModel):
    titulo: str
    cuerpo: str


class InicioRespuesta(BaseModel):
    """R6 · Inicio del rifador."""

    saludo: str
    nombre: str
    fecha_texto: str
    insignia: Insignia
    aviso: AvisoInicio | None
    ventas_hoy: VentasHoy | None
    cupo: CupoInicio
    rifas_activas: list[RifaInicio]
    rifas_activas_total: int
    vacio: EstadoVacio | None
    tareas: list[TareaInicio]
    tareas_total: int
    # Segunda ronda (R6, R22): null = el módulo de mensajes o de preguntas aún no existe.
    mensajes_sin_leer: int | None = None
    preguntas_sin_responder: int | None = None


# ---- A3 · Cola de verificaciones del panel -------------------------------------------------------


class VerificacionPanel(BaseModel):
    id: uuid.UUID
    rifador_id: uuid.UUID
    usuario_codigo: str | None
    nombre_titular: str
    representante_nombre: str | None
    tipo_persona: str
    tipo_persona_visible: str
    documento: str  # «C.C. terminada en 4321»
    ciudad: str | None
    enviada_en: datetime
    vence_en: datetime | None
    resultado_proveedor: str
    resultado_proveedor_visible: str
    modalidad: str
    biometria_autorizada: bool
    estado: str
    estado_visible: str
    motivo_codigo: str | None
    motivo: str | None
    resuelta_en: datetime | None
    riesgo: str | None = Field(
        default=None,
        description="Derivado del resultado del proveedor (supuesto): rechazada → alto, revisión manual → medio, "
        "aprobada → bajo",
    )
    permitir_nuevo_intento: bool | None = Field(
        default=None, description="Solo en rechazadas: si el rifador puede corregir y enviar de nuevo"
    )


class DecisionVerificacion(BaseModel):
    """A3 · Aprobar o rechazar.

    - Rechazar: `motivo_codigo` de la lista `rechazo_perfil` (`GET /admin/motivos?lista=rechazo_perfil`) y
      `motivo_detalle` (nota interna, mínimo 20 caracteres; el rifador no la ve). Compatibilidad: con uno de los
      5 códigos de la primera ronda se acepta la nota en `motivo`, como antes.
    - `permitir_nuevo_intento` (por defecto true): con `cedula_alterada`, `menor_de_edad` o `cedula_registrada`
      queda en false (pedir true con esos motivos → 422 NUEVO_INTENTO_NO_PERMITIDO).
    - Aprobar cuando el proveedor no aprobó solo: `nota` (o `motivo`) de al menos 20 caracteres y
      `confirma_revision: true` («Revisé la cédula y la selfie…»).
    """

    decision: Literal["aprobar", "rechazar"]
    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["selfie_no_en_vivo"])
    motivo: str | None = Field(default=None, max_length=1000, description="Primera ronda: nota del panel")
    motivo_detalle: str | None = Field(default=None, max_length=1000, description="Nota interna: el rifador no la ve")
    permitir_nuevo_intento: bool | None = Field(default=None, description="Por defecto true")
    nota: str | None = Field(default=None, max_length=1000, description="Al aprobar: por qué apruebas")
    confirma_revision: bool | None = Field(
        default=None, description="Casilla «Revisé la cédula y la selfie, y confirmo que son de la misma persona»"
    )


class DecisionRespuesta(BaseModel):
    mensaje: str
    verificacion: VerificacionPanel


# ---- R14 · Panel de la rifa (ventas) ----------------------------------------------------------------


class VentasRifaHoy(BaseModel):
    boletos: int
    recaudo: int
    texto: str = Field(description="«38 boletos · $ 3.040.000»")


class VentasRifaTotal(BaseModel):
    boletos: int
    recaudo: int
    porcentaje: int = Field(description="Vendidos sobre emitidos, en % entero (64)")


class VentasDia(BaseModel):
    fecha: date = Field(description="Día en hora de Bogotá")
    boletos: int
    recaudo: int


class VentasRifaRespuesta(BaseModel):
    """R14 · Ventas en vivo de una rifa: hoy, total, compradores, últimos 7 días y reservas vivas."""

    rifa_codigo: str
    actualizado_en: datetime
    emitidos: int
    hoy: VentasRifaHoy
    total: VentasRifaTotal
    compradores_distintos: int
    por_dia: list[VentasDia] = Field(description="Los últimos 7 días, del más antiguo a hoy (con ceros)")
    reservados_ahora: int
    proxima_reserva_vence: datetime | None


class VentaReciente(BaseModel):
    """Una compra. Sin documento ni contacto del comprador."""

    alias: str = Field(description="Alias del comprador, o «Comprador» si no tiene")
    nombre_publico: str = Field(description="«Laura R.»")
    numeros: str = Field(description="«0427, 0428» con el ancho del tamaño")
    cantidad: int
    total: int
    medio: str | None = Field(description="pse | tarjeta | nequi | daviplata (null si no hubo pago en línea)")
    medio_visible: str | None
    hora: datetime


# ---- R18 · Historial y documentos -----------------------------------------------------------------


class HistorialFila(BaseModel):
    codigo: str
    nombre: str | None
    estado: str
    estado_visible: str
    fecha_sorteo: datetime | None
    loteria: str | None
    cantidad_boletos: int | None
    precio_boleto: int | None
    vendidos: int
    ganador_numero: str | None = Field(description="«0427»; null si no hubo ganador vendido")
    entrega_fecha: datetime | None = Field(description="Cuando se registró la entrega del premio; null si aún no")
    boletos_texto: str = Field(description="«1.000 boletos a $ 80.000 · 900 vendidos»")
    sorteo_texto: str | None = Field(description="«Sorteo 15/01/2027 · Lotería de Medellín»")
    ganador_texto: str | None = Field(description="«Ganó el N.º 0427 · Premio entregado 22/01/2027»")


class DocumentoRifador(BaseModel):
    tipo: Literal["certificado_camara", "verificacion_identidad", "certificacion_bancaria", "poliza"]
    nombre: str
    grupo: Literal["empresa", "rifas"]
    estado: Literal["verificado", "en_revision", "rechazado", "pendiente", "vigente", "vencida"]
    estado_visible: str
    fecha: datetime | None
    vence: date | None = Field(description="null si no se conoce el vencimiento")
    detalle: str | None
    rifa_codigo: str | None
    rifa_nombre: str | None


class DocumentosRespuesta(BaseModel):
    items: list[DocumentoRifador]
    total: int


# ---- R19 · Perfil público -------------------------------------------------------------------------


class InsigniaPublica(BaseModel):
    activa: bool
    texto: str
    etiqueta: str = Field(description="«Activa» o «Inactiva»")
    explicacion: str


class PerfilPublicoRespuesta(BaseModel):
    """R19 · Lo que ven los compradores. La insignia y las cifras las pone el sistema."""

    nombre_publico: str
    descripcion: str | None
    foto_ref: str | None
    ciudad: str | None
    verificado: bool
    insignia: InsigniaPublica
    rifas_realizadas: int
    premios_entregados: int
    en_clover_desde: str = Field(description="«03/2025»")
    en_clover_desde_en: datetime
    linea: str = Field(description="«Cali · En Clover desde 03/2025»")
    cifras_pie: str
    seguidores: int | None = Field(description="null: la capa social llega en otra ronda")
    editables: list[str]
    mensaje: str | None = None


class SolicitudPerfilPublico(BaseModel):
    """R19 · PATCH: solo cambian los campos que llegan. `foto_ref` null o vacío quita la foto."""

    descripcion: str | None = Field(default=None, max_length=2000)
    foto_ref: str | None = Field(default=None, max_length=160, examples=["ARC-XXXXXXXXXXXX"])
    ciudad: str | None = Field(default=None, max_length=120, examples=["Cali"])
