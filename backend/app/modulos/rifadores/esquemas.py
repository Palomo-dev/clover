"""Esquemas de la API de rifadores (R2 a R6) y de la cola de verificaciones del panel (A3).

Los campos de entrada son opcionales a propósito: el servicio valida cada uno y responde con el texto
exacto de la pantalla («Escribe el NIT.», «Elige el banco.»…) en vez del mensaje genérico de validación.
Ninguna respuesta lleva el documento ni el número de cuenta completos: como mucho, los últimos 4.
"""

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.modulos.acceso.esquemas import PersonaPanel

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


class SolicitudValidacion(BaseModel):
    """R2 · Lo que se puede revisar antes de enviar el código. Sin sesión: no se guarda nada."""

    tipo_persona: Literal["natural", "juridica"]
    nit: str | None = Field(default=None, max_length=24, examples=["900.000.000-5"], description="Solo jurídica")
    cedula: str | None = Field(
        default=None, max_length=24, description="La de la persona o, en jurídica, la del representante legal"
    )
    canal: Literal["correo", "celular"] = Field(description="Por dónde quiere recibir el código")
    destino: str | None = Field(default=None, max_length=254, examples=["andres@ejemplo.com"])


class CampoPorCorregir(BaseModel):
    campo: str = Field(description="«nit», «cedula» o «destino»")
    codigo: str
    mensaje: str


class ValidacionRegistro(BaseModel):
    puede_seguir: bool = Field(description="true: pide el código con `POST /acceso/codigos`")
    campos: list[CampoPorCorregir] = Field(description="Lo que hay que corregir, junto al campo")
    aviso: str = Field(description="Frase fija para mostrar siempre: no dice si ya hay una cuenta")


class PerfilRifadorRespuesta(BaseModel):
    usuario_id: uuid.UUID
    moneda: str = Field(default="COP", description="La del país de la cuenta (ISO): en la que ve sus montos")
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


class VideollamadaRifador(BaseModel):
    """La videollamada de esta verificación. `estado`: pedida (por agendar), agendada o resuelta."""

    id: uuid.UUID
    estado: Literal["pedida", "agendada", "resuelta"]
    pedida_en: datetime
    agendar_antes_de: datetime = Field(description="A más tardar cuándo la agendamos")
    agendada_para: datetime | None
    enlace: str | None = Field(description="Solo mientras está agendada")
    inasistencias: int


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
    videollamada: VideollamadaRifador | None = None
    intento: int
    enviada_en: datetime | None
    resuelta_en: datetime | None


# ---- R5 · Cuenta bancaria ------------------------------------------------------------------------


class LecturaPapel(BaseModel):
    """Una línea de lo que se leyó del certificado frente a lo que escribió el rifador."""

    clave: str
    texto: str
    estado: Literal["coincide", "no_coincide", "sin_leer"]
    dice: str | None = Field(default=None, description="Lo que dice el papel, si hace falta mostrarlo")


class SolicitudLectura(BaseModel):
    certificacion_ref: str = Field(max_length=120, description="ARC-… con proposito=certificacion_bancaria")


class LecturaCertificacion(BaseModel):
    """Lo que dice la certificación, para llenar el formulario. Lo que no se leyó con seguridad va en null."""

    leida: bool = Field(description="Falso si el servidor no lee documentos (entorno de pruebas)")
    banco: str | None = Field(description="Tal como está en la lista de bancos")
    tipo: Literal["ahorros", "corriente"] | None
    numero: str | None = Field(description="Completo: lo acaba de subir su dueño. No se guarda")
    expedida: date | None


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
    codigo: str | None = Field(
        default=None, max_length=6, description="Obligatorio: el de `POST /rifador/cuenta-bancaria/codigo`"
    )


class SolicitudCodigoCuenta(SolicitudCuentaBancaria):
    """Los mismos datos con los que después se guarda: el código solo sirve para esa cuenta."""

    canal: Literal["correo", "celular"] | None = Field(default=None, description="Sin él, lo elige Clover")


class CodigoCuentaEnviado(BaseModel):
    canal: str
    destino: str = Field(description="Tapado: «la***@ejemplo.com» o «*** 4567»")
    otros_canales: list[str] = Field(description="Por dónde más se puede pedir")
    cifras: int
    vence_en: datetime
    reenviar_en_segundos: int
    cuenta: str = Field(description="«terminada en 4321»")


class RecordatorioBanco(BaseModel):
    enviado_a: str | None = Field(description="Tapado. null: no tiene correo, el enlace queda en la app")
    proximo_en: datetime | None = Field(description="Cuándo le volvemos a recordar, si no la registra antes")
    texto: str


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
    estado: Literal["por_confirmar", "confirmada", "devuelta"]
    estado_visible: str
    devuelta_en: datetime | None = None
    motivo_devolucion: str | None = Field(default=None, description="Qué debe corregir; solo si se devolvió")
    creada_en: datetime
    verificada_en: datetime | None = None
    pagos_automaticos_desde: datetime | None = Field(
        default=None, description="Los pagos automáticos esperan unos días a una cuenta nueva. null: sin confirmar"
    )
    espera_texto: str | None = Field(default=None, description="Para mostrar mientras dura la espera")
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
    nivel_garantias: str = Field(description="«verificada» o «cinco_garantias»")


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

    moneda: str = Field(default="COP", description="La del país de la cuenta (ISO): en la que ve sus montos")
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
    revision_automatica: dict[str, Any] | None = Field(
        default=None, description="Semáforo: `color` (verde, amarillo, rojo), `texto`, `accion` y `razones`"
    )
    responsable: PersonaPanel | None = Field(default=None, description="A quién se le pasó, si se le pasó a alguien")


class ComprasPersona(BaseModel):
    cantidad: int
    boletos: int
    valor: int


class ReportesPersona(BaseModel):
    abiertos: int
    total: int


class ImagenVerificacion(BaseModel):
    codigo: Literal["cedula_frente", "cedula_reverso", "selfie"]
    estado: Literal["disponible", "borrada", "sin_foto", "reservada"] = Field(
        description="«borrada»: pasó el plazo para guardarla; «reservada»: existe, pero no te toca verla"
    )
    referencia: str | None = Field(description="Solo si está disponible: se abre en `/archivos/{ref}/contenido`")
    tomada: datetime | None


class PersonasDistintas(BaseModel):
    por: PersonaPanel | None
    en: datetime


class CuentaRepetida(BaseModel):
    """Otra cuenta con la que coincide. El documento va enmascarado, como en la cola."""

    rifador_id: uuid.UUID
    usuario_codigo: str
    nombre_titular: str | None
    tipo: Literal["rifador", "empresa", "comprador"]
    documento: str | None
    ciudad: str | None
    creada_en: datetime
    verificacion_id: uuid.UUID | None = Field(description="Su último envío, para abrirlo; null si no ha enviado")
    estado: str | None
    estado_visible: str
    rifas: int
    bloqueada: bool
    sancionada: bool
    coincide: list[Literal["documento", "cara", "cuenta_bancaria"]]
    cara: Literal["misma", "otra", "sin_comparar"] = Field(
        description="«otra» con el mismo documento: alguien usa la cédula de otra persona"
    )
    distintas: PersonasDistintas | None = Field(description="Quién dijo que se parecen y no son la misma persona")
    imagenes: list[ImagenVerificacion]


class VerificacionDetalle(VerificacionPanel):
    nacimiento: date | None = Field(description="null si no ha dado su registro de jugador")
    intento: int = Field(description="Cuál de sus envíos es este")
    intentos: int
    compras: ComprasPersona
    reportes: ReportesPersona
    puedes_ver_documento: bool
    imagenes: list[ImagenVerificacion]
    certificado_url: str | None = Field(default=None, description="El de Cámara de Comercio; solo empresas")
    certificado_lectura: list[LecturaPapel] | None = Field(default=None, description="null: no se leyó")
    repetidas: list[CuentaRepetida] = Field(default=[], description="Otras cuentas con su documento, cara o banco")


class VerDocumento(BaseModel):
    motivo_codigo: str | None = Field(default=None, description="Lista «ver_documento»")
    motivo_detalle: str | None = Field(default=None, max_length=1000)


class DocumentoCompleto(BaseModel):
    tipo: str
    numero: str
    terminado_en: str
    visto_en: datetime


class DecisionVerificacion(BaseModel):
    """A3 · Aprobar o rechazar.

    - Rechazar: `motivo_codigo` de la lista `rechazo_perfil` (`GET /admin/motivos?lista=rechazo_perfil`) y
      `motivo_detalle` (nota interna, mínimo 20 caracteres; el rifador no la ve). Compatibilidad: con uno de los
      5 códigos de la primera ronda se acepta la nota en `motivo`, como antes.
    - Identidad repetida: `persona_con_otra_cuenta` (es la misma persona) o `suplantacion` (usa la identidad de otra;
      además abre una alerta para cumplimiento con las dos cuentas).
    - `permitir_nuevo_intento` (por defecto true): con `cedula_alterada`, `menor_de_edad`, `cedula_registrada` o los
      dos de identidad repetida queda en false (pedir true con esos motivos → 422 NUEVO_INTENTO_NO_PERMITIDO).
    - Aprobar: `confirma_revision: true` («Revisé la cédula y la selfie…») siempre, y `nota` (o `motivo`) de al menos
      20 caracteres cuando el proveedor no aprobó solo. Sin las fotos ni videollamada agendada, 422
      VERIFICACION_SIN_FOTOS.
    - Aprobar cuando su cara se parece a la de otra cuenta: `personas_distintas: true` y la nota; si falta, 422
      IDENTIDAD_REPETIDA.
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
    personas_distintas: bool | None = Field(
        default=None, description="«Comparé las fotos: se parecen, pero son dos personas». No se vuelve a avisar"
    )


class CuentaRegistrada(BaseModel):
    """Una cuenta de la gente para el panel: desde que se crea, aunque no haya enviado nada. Sin datos completos."""

    usuario_codigo: str
    nombre: str | None = Field(description="null si todavía no lo ha escrito")
    tipo: Literal["comprador", "rifador"]
    estado: Literal["comprador", "sin_enviar", "en_revision_manual", "aprobada", "rechazada"]
    estado_visible: str
    con_documentos: bool = Field(description="Ya envió su identidad: tiene ficha en Perfiles")
    correo: str | None = Field(description="Enmascarado")
    correo_confirmado: bool
    celular: str | None = Field(description="Enmascarado")
    celular_confirmado: bool
    ciudad: str | None
    creada_en: datetime
    ultimo_ingreso: datetime | None
    boletos: int
    rifas: int = Field(description="Todas, también las que tiene en borrador")
    rifas_en_borrador: int
    bloqueada: bool


class CuentaBancariaPanel(BaseModel):
    """La cuenta para quien la confirma: titular y últimos 4, nunca el número completo."""

    id: uuid.UUID
    estado: Literal["por_confirmar", "confirmada", "devuelta"]
    estado_visible: str
    activa: bool
    rifador_id: uuid.UUID
    usuario_codigo: str | None
    nombre_titular: str = Field(description="Titular verificado del perfil")
    titular_coincide: bool = Field(description="El titular de la cuenta es el del perfil")
    banco: str
    tipo: str
    tipo_visible: str
    ultimos4: str
    titular: str
    certificacion_ref: str
    certificacion_url: str | None = Field(description="null si no es un archivo subido (datos de ensayo)")
    lectura: list[LecturaPapel] | None = Field(default=None, description="null: esta certificación no se leyó")
    registrada_en: datetime
    verificada_en: datetime | None
    devuelta_en: datetime | None
    motivo_codigo: str | None
    motivo: str | None
    motivo_detalle: str | None
    revisada_por: str | None


class DecisionCuenta(BaseModel):
    """Confirmar, o devolver con un motivo de `GET /admin/motivos?lista=devolver_cuenta_bancaria`."""

    decision: Literal["confirmar", "devolver"]
    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["titular_distinto"])
    motivo_detalle: str | None = Field(default=None, max_length=500, description="Lo lee el rifador")


class DecisionCuentaRespuesta(BaseModel):
    mensaje: str
    cuenta: CuentaBancariaPanel


class DecisionRespuesta(BaseModel):
    mensaje: str
    verificacion: VerificacionPanel


class VideollamadaPanel(BaseModel):
    id: uuid.UUID
    verificacion_id: uuid.UUID
    rifador_id: uuid.UUID
    usuario_codigo: str | None
    nombre_titular: str
    representante_nombre: str | None
    tipo_persona: str
    estado: str = Field(description="pedida, agendada o resuelta")
    estado_visible: str
    pedida_en: datetime
    agendar_antes_de: datetime
    vencida: bool = Field(description="Sigue sin agendar y ya pasó el plazo")
    agendada_para: datetime | None
    agendada_por: str | None
    enlace: str | None
    inasistencias: int
    resultado: str | None = Field(description="aprobada o rechazada")
    resuelta_en: datetime | None
    resuelta_por: str | None


class AgendaVideollamada(BaseModel):
    cuando: datetime = Field(description="Con zona horaria; sin ella se toma la hora de Colombia")
    enlace: str = Field(
        max_length=400, description="Enlace https de la sala", examples=["https://sala.ejemplo.com/abc"]
    )


class ResultadoVideollamada(BaseModel):
    """Aprobar o rechazar pide lo mismo que `POST /admin/verificaciones/{id}/decision`. «No asistió» la deja otra vez
    por agendar."""

    resultado: Literal["aprobada", "rechazada", "no_asistio"]
    motivo_codigo: str | None = Field(default=None, max_length=48)
    motivo_detalle: str | None = Field(default=None, max_length=1000)
    permitir_nuevo_intento: bool | None = None
    nota: str | None = Field(default=None, max_length=1000)
    confirma_revision: bool | None = None
    personas_distintas: bool | None = None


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


class VentasDepartamento(BaseModel):
    nombre: str = Field(description="«Antioquia»; «Otros o sin dato» junta los de pocos compradores")
    boletos: int


class VentasRifaRespuesta(BaseModel):
    """R14 · Ventas en vivo de una rifa: hoy, total, compradores, últimos 7 días y reservas vivas."""

    rifa_codigo: str
    estado: str = Field(description="El de la rifa en este momento: cambia al confirmarse el sorteo")
    estado_visible: str
    actualizado_en: datetime
    emitidos: int
    hoy: VentasRifaHoy
    total: VentasRifaTotal
    compradores_distintos: int
    compras: int = Field(description="Cuántas compras, contadas igual que `/ventas/recientes`")
    por_departamento: list[VentasDepartamento] = Field(
        description="Boletos por departamento, sin la ubicación de nadie: solo se nombra desde 3 compradores"
    )
    por_dia: list[VentasDia] = Field(description="Los últimos 7 días, del más antiguo a hoy (con ceros)")
    reservados_ahora: int
    proxima_reserva_vence: datetime | None


class VentaReciente(BaseModel):
    """Una compra. Sin documento ni contacto del comprador."""

    alias: str = Field(description="Alias del comprador, o «Comprador» si no tiene")
    nombre_publico: str = Field(description="«Laura R.»")
    foto_url: str | None = Field(default=None, description="Ruta de su foto; null si no tiene o no la muestra")
    numeros: str = Field(description="«0427, 0428» con el ancho del tamaño")
    cantidad: int
    total: int
    medio: str | None = Field(description="pse | tarjeta | nequi | daviplata (null si no hubo pago en línea)")
    medio_visible: str | None
    hora: datetime


class VentasDeUnaRifa(BaseModel):
    """R6 · Las ventas de una rifa en venta y sus últimas compras, para el inicio."""

    ventas: VentasRifaRespuesta
    recientes: list[VentaReciente] = Field(description="Las tres últimas compras")


class NumeroVendido(BaseModel):
    """Un número de mi rifa. Sin nombre, documento ni contacto de quien lo compró."""

    numero: int
    texto: str = Field(description="«0427», con el ancho del tamaño de la rifa")
    estado: str = Field(description="disponible | reservado | vendido")
    alias: str | None = Field(description="Alias de quien lo compró, o «Comprador» si no tiene. null si no se vendió")
    comprado_en: datetime | None


# ---- R18 · Historial y documentos -----------------------------------------------------------------


class HistorialFila(BaseModel):
    codigo: str
    nombre: str | None
    portada: str | None = Field(description="La foto del premio (ARC-…), por GET /archivos/{referencia}/contenido")
    estado: str
    estado_visible: str
    nivel_garantias: str | None = Field(description="«verificada» o «cinco_garantias»")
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


class RenovacionDocumento(BaseModel):
    estado: Literal["en_revision", "devuelta"]
    enviada_en: datetime
    motivo: str | None = Field(description="Por qué se devolvió y qué corregir")


class SolicitudCertificado(BaseModel):
    archivo_ref: str = Field(
        min_length=1, max_length=120, description="De `POST /archivos` con propósito `certificado_camara`"
    )


class CertificadoPanel(BaseModel):
    """El certificado nuevo de una empresa, junto al vigente, para quien lo revisa."""

    id: uuid.UUID
    estado: Literal["en_revision", "aprobada", "devuelta"]
    estado_visible: str
    usuario_codigo: str | None
    nombre_titular: str
    nit: str | None
    representante_nombre: str | None
    certificado_url: str | None = Field(description="null si no es un archivo subido")
    certificado_actual_url: str | None = Field(description="El vigente del perfil; null si es este o no hay archivo")
    lectura: list[LecturaPapel] | None = Field(default=None, description="null: este certificado no se leyó")
    enviada_en: datetime
    resuelta_en: datetime | None
    motivo: str | None
    motivo_detalle: str | None
    revisada_por: str | None


class DecisionCertificado(BaseModel):
    """Aprobar, o devolver con un motivo de `GET /admin/motivos?lista=devolver_certificado`."""

    decision: Literal["aprobar", "devolver"]
    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["ilegible"])
    motivo_detalle: str | None = Field(default=None, max_length=500, description="Lo lee el rifador")


class DecisionCertificadoRespuesta(BaseModel):
    mensaje: str
    certificado: CertificadoPanel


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
    archivo_ref: str | None = Field(
        default=None, description="Lo que subiste: se baja con GET /archivos/{archivo_ref}/contenido. null si no hay"
    )
    renovacion: RenovacionDocumento | None = Field(
        default=None, description="Lo último que mandaste para reemplazarlo. null si ya se aprobó o no has mandado"
    )


class DocumentosRespuesta(BaseModel):
    items: list[DocumentoRifador]
    total: int


# ---- R19 · Perfil público -------------------------------------------------------------------------


class InsigniaPublica(BaseModel):
    activa: bool
    texto: str
    etiqueta: str = Field(description="«Activa» o «Inactiva»")
    explicacion: str


class RegalosCumplidos(BaseModel):
    cumplidos: int
    total: int
    texto: str = Field(description="«5 de 5 a tiempo»")


class Cumplimiento(BaseModel):
    cuantos: int
    total: int
    texto: str = Field(description="«5 de 6 a tiempo»")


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
    entregas_a_tiempo: Cumplimiento | None = Field(
        default=None, description="Premios entregados dentro del plazo de su rifa. null: aún no ha entregado"
    )
    reclamos_resueltos: Cumplimiento | None = Field(
        default=None, description="Reclamos de quienes compraron que ya tienen respuesta. null: no ha tenido"
    )
    regalos: RegalosCumplidos | None = Field(default=None, description="null: no ha hecho regalos")
    en_clover_desde: str = Field(description="«03/2025»")
    en_clover_desde_en: datetime
    linea: str = Field(description="«Cali · En Clover desde 03/2025»")
    cifras_pie: str
    seguidores: int | None = Field(description="Cuántas personas con cuenta activa lo siguen")
    editables: list[str]
    mensaje: str | None = None


class CiudadSugerida(BaseModel):
    """R19 · Para proponer la ciudad: la persona la deja o la cambia."""

    ciudad: str | None = Field(description="Donde se expidió la cédula. null: no se leyó", examples=["Cali"])


class SolicitudPerfilPublico(BaseModel):
    """R19 · PATCH: solo cambian los campos que llegan. `foto_ref` null o vacío quita la foto."""

    descripcion: str | None = Field(default=None, max_length=2000)
    foto_ref: str | None = Field(default=None, max_length=160, examples=["ARC-XXXXXXXXXXXX"])
    ciudad: str | None = Field(default=None, max_length=120, examples=["Cali"])
