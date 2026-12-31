"""Esquemas de entrada y salida del módulo sorteos (A6, R15, R17 y C11)."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modulos.aprobaciones.esquemas import AprobacionSalida
from app.modulos.rifas.esquemas_premios import PremioBreve

# ---- Entrada --------------------------------------------------------------------------------------


class SolicitudCaptura(BaseModel):
    """Resultado oficial copiado de una fuente (A6). La fuente 1 y la 2 las capturan personas distintas."""

    fuente: Literal[1, 2]
    nombre_fuente: str = Field(min_length=3, max_length=120, examples=["Sitio oficial de la Lotería de Medellín"])
    numero_premio_mayor: str = Field(pattern=r"^\d{4}$", examples=["5427"])
    serie: str = Field(pattern=r"^\d{3}$", examples=["117"])
    evidencia_ref: str = Field(min_length=3, max_length=200, examples=["loteria-medellin-5427.png"])
    # Segunda ronda (A6): número y fecha del sorteo de la lotería. La fecha debe ser la del sorteo de la rifa
    # (en Bogotá); si las dos fuentes los traen, deben coincidir.
    numero_sorteo_loteria: str | None = Field(default=None, min_length=1, max_length=12, examples=["4812"])
    fecha_sorteo_loteria: date | None = Field(default=None, examples=["2027-01-15"])


class PedidoConfirmacion(BaseModel):
    responsable: str = Field(description="Id, código o usuario del panel; de `pueden_confirmar`")
    nota: str | None = Field(default=None, max_length=500)


class PedidoNuevaCaptura(BaseModel):
    """A6 · Pedir que una fuente se capture de nuevo. La captura marcada no cuenta para confirmar."""

    fuente: Literal[1, 2]
    nota: str = Field(max_length=500, examples=["Revisa la serie en el acta: la fuente 1 dice 117."])


class PedidoCorreccion(BaseModel):
    """A6 · Pedir la corrección de un resultado confirmado (primera aprobación de dos)."""

    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["fe_de_erratas"])
    motivo_detalle: str | None = Field(default=None, max_length=2000)
    fuentes: list[SolicitudCaptura] = Field(min_length=2, max_length=2)


class AprobacionCorreccion(BaseModel):
    nota: str | None = Field(default=None, max_length=500)
    reviso_evidencias: bool | None = Field(default=None, description="Si llega en false, no se aprueba")


class RechazoCorreccion(BaseModel):
    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["evidencia_no_muestra"])
    motivo_detalle: str | None = Field(default=None, max_length=2000)


# ---- Cierre y reporte previo ----------------------------------------------------------------------


class ReporteSalida(BaseModel):
    emitidos: int
    vendidos: int
    no_vendidos: int
    anulados: int
    recaudo: int
    porcentaje_vendido: int
    radicado_operador: str | None
    enviado_al_operador: bool
    generado_en: datetime


class CierreSalida(BaseModel):
    rifa_codigo: str
    estado: str
    ventas_cerradas_en: datetime
    reservas_cerradas: int
    reporte: ReporteSalida
    sorteo_id: str
    fecha_sorteo: datetime
    cifras: int
    mensaje: str


# ---- Panel (A6) -----------------------------------------------------------------------------------


class PersonaPanel(BaseModel):
    id: str
    nombre: str


class NuevaCapturaPedida(BaseModel):
    pedida_en: datetime
    pedida_por: PersonaPanel | None
    nota: str | None


class CapturaSalida(BaseModel):
    fuente: int
    nombre_fuente: str
    numero_premio_mayor: str
    serie: str | None
    evidencia_ref: str
    origen: Literal["persona", "clover"] = Field(default="persona", description="«clover»: la leyó Clover en la página")
    lectura_id: str | None = Field(default=None, description="Para ver la copia guardada de la página")
    capturado_por: PersonaPanel | None = Field(description="Vacío si la leyó Clover")
    capturado_en: datetime
    # Segunda ronda (A6)
    numero_sorteo_loteria: str | None = None
    fecha_sorteo_loteria: date | None = None
    nueva_captura: NuevaCapturaPedida | None = Field(
        default=None, description="Si se pidió capturarla de nuevo: no cuenta para confirmar hasta reemplazarla"
    )


class CapturaAnterior(BaseModel):
    """Captura reemplazada (por una nueva captura o por una corrección), tomada de la bitácora."""

    fuente: int
    nombre_fuente: str | None
    numero_premio_mayor: str | None
    serie: str | None
    evidencia_ref: str | None
    numero_sorteo_loteria: str | None = None
    fecha_sorteo_loteria: date | None = None
    capturado_por: PersonaPanel | None
    capturado_en: datetime | None
    reemplazada_en: datetime
    reemplazada_por: PersonaPanel | None
    motivo: Literal["nueva_captura", "nueva_lectura", "correccion"]


class Diferencia(BaseModel):
    campo: str
    fuente_1: str | None
    fuente_2: str | None


class CompradorPanel(BaseModel):
    codigo: str
    alias: str | None


class BoletoGanadorPanel(BaseModel):
    numero: str
    titular_nombre: str
    titular_nombre_publico: str
    estado: str
    # Segunda ronda (A6)
    comprador: CompradorPanel | None = None
    comprado_en: datetime | None = None
    valor: int | None = None


class SeparacionFunciones(BaseModel):
    aprobaron_la_rifa: list[PersonaPanel]
    fuente_1: PersonaPanel | None
    fuente_2: PersonaPanel | None
    confirmo: PersonaPanel | None
    puedes_capturar: bool
    puedes_confirmar: bool
    razon: str | None
    # Segunda ronda (A6)
    puedes_pedir_nueva_captura: bool = False
    puedes_pedir_correccion: bool = False
    razon_correccion: str | None = None


class SorteoProgramado(BaseModel):
    id: str
    intento: int
    loteria: str
    fecha_sorteo: datetime


TipoDuda = Literal["no_coinciden", "una_fuente", "sin_lectura", "otro_dia", "por_confirmar"]


class SorteoResumen(BaseModel):
    id: str
    rifa_codigo: str
    rifa_nombre: str | None
    rifa_estado: str
    tipo_sorteo: Literal["loteria", "gna"] = Field(
        default="loteria", description="«gna»: número aleatorio verificable; `loteria` dice «Número aleatorio»"
    )
    loteria: str
    fecha_sorteo: datetime
    intento: int
    cifras: int
    estado: str
    resultado: str | None
    fuentes_capturadas: int
    coinciden: bool | None
    # Segunda ronda (A6)
    vendidos: int | None = Field(default=None, description="Del reporte previo; antes del reporte, los de hoy")
    emitidos: int | None = None
    correccion_pendiente: bool = False
    # Resultado leído solo (30/12/2026)
    duda: TipoDuda | None = Field(default=None, description="Por qué Clover no confirmó solo y espera a una persona")
    confirmado_como: Literal["clover", "una_persona", "personas"] | None = None
    decidir_antes: datetime | None = Field(default=None, description="Hasta cuándo se puede decidir la duda sin demora")
    numero_premio_mayor: str | None = Field(default=None, description="El confirmado")
    confirmo: PersonaPanel | None = Field(default=None, description="Vacío si lo confirmó Clover")


class CorreccionResumen(BaseModel):
    """Último pedido de corrección del sorteo (doble aprobación «sorteo.corregir»)."""

    id: str
    codigo: str
    estado: str
    pedida_por: PersonaPanel | None
    pedida_en: datetime
    motivo_codigo: str
    motivo_detalle: str


class ConfirmacionPedida(BaseModel):
    responsable: PersonaPanel | None
    pedido_por: PersonaPanel | None
    pedido_en: datetime
    nota: str | None


class FuenteDeLectura(BaseModel):
    fuente: int
    nombre: str
    pagina: str | None = Field(description="La dirección que abre una persona")
    lee_sola: bool = Field(description="Falso: falta el permiso por escrito o no hay cómo leerla")
    ultimo_intento_en: datetime | None
    falla: str | None


class OpcionDeResultado(BaseModel):
    """Un número posible y quién ganaría con él."""

    fuente: int
    numero_premio_mayor: str
    serie: str | None
    boleto: str
    titular: str | None = Field(description="Vacío: ese número no se vendió")


class LecturaDelSorteo(BaseModel):
    duda: TipoDuda | None
    titulo: str | None
    decidir_antes: datetime | None
    jugo_el: date | None = Field(description="El día en que jugó la lotería, si no es el de la rifa")
    fuentes: list[FuenteDeLectura]
    opciones: list[OpcionDeResultado]


class CasoAnterior(BaseModel):
    tocaba: date
    jugo: date
    festivo: str
    numero_sorteo: str | None
    lectura_id: str


class PropuestaFecha(BaseModel):
    antes: datetime
    despues: datetime | None = Field(description="Vacío: no se sabe qué hace esa lotería en festivo")
    festivo: str | None
    loteria: str
    numero_sorteo: str | None
    lo_anuncia: bool = Field(description="La página oficial ya dice que su próximo sorteo es ese día")
    pagina: str | None
    caso_anterior: CasoAnterior | None
    motivo: str | None


class AvisosEnviados(BaseModel):
    avisados: int
    terminado: bool


class CambioFecha(BaseModel):
    antes: datetime
    despues: datetime | None
    motivo: str | None
    enlace: str | None
    acto: str | None
    pedido_por: PersonaPanel | None
    hecho_por: PersonaPanel | None
    hecho_en: datetime
    avisos: AvisosEnviados | None


class FechaDelSorteo(BaseModel):
    """La fecha de una rifa con lotería: lo que propone Clover, lo pedido y lo que ya cambió."""

    vigente: datetime | None
    cierre_ventas_en: datetime | None
    con_autorizacion: bool = Field(description="Con autorización, el cambio lleva acto y dos firmas")
    propuesta: PropuestaFecha | None
    pendiente: AprobacionSalida | None
    puedes_cambiar: bool
    razon: str | None
    compradores: int
    dias_de_juego: list[date] = Field(
        description="Los días en que juega la lotería, ya corridos por los festivos. Otro día se puede, con advertencia"
    )
    cambios: list[CambioFecha]


class ProximoSorteo(BaseModel):
    rifa_codigo: str
    rifa_nombre: str | None
    rifa_estado: str
    loteria_codigo: str
    loteria: str
    fecha_sorteo: datetime | None
    vendidos: int
    emitidos: int | None
    verificada: bool
    cambia_de_dia: bool
    espera_firma: bool
    fecha_cambiada: bool


class PasoDeHistorial(BaseModel):
    cuando: datetime
    quien: PersonaPanel | None = Field(description="Vacío: lo hizo Clover")
    que: str


class ProximoSorteoDetalle(ProximoSorteo):
    rifador: str | None
    como_se_gana: str
    fecha: FechaDelSorteo | None
    historial: list[PasoDeHistorial]


class SolicitudCambioFecha(BaseModel):
    fecha: date
    motivo: str = Field(max_length=300, description="Lo leen los compradores")
    enlace: str | None = Field(default=None, max_length=300, description="El aviso de la lotería")
    acto: str | None = Field(default=None, max_length=80, description="Solo en rifas con autorización")


class ResultadoEscrito(BaseModel):
    """Lo que ve una persona en la página, el acta o el video del sorteo."""

    nombre_fuente: str = Field(min_length=3, max_length=120)
    numero_premio_mayor: str = Field(pattern=r"^\d{4}$")
    serie: str = Field(pattern=r"^\d{3}$")
    evidencia_ref: str = Field(min_length=3, max_length=200)
    enlace: str | None = Field(default=None, max_length=300, description="La página donde lo vio; queda en la bitácora")
    numero_sorteo_loteria: str | None = Field(default=None, min_length=1, max_length=12)
    fecha_sorteo_loteria: date | None = None


class SolicitudDecision(BaseModel):
    """Una persona resuelve la duda: elige una fuente o escribe lo que ve."""

    fuente: Literal[1, 2, 3] | None = Field(default=None, description="3: el que escribió otra persona")
    escrito: ResultadoEscrito | None = None
    revise: bool = Field(default=False, description="«Abrí las dos copias y comparé con el video del sorteo»")
    pasar_fecha: bool = Field(default=False, description="Acepta que la rifa pase al día en que jugó la lotería")
    motivo: str | None = Field(default=None, max_length=300)
    enlace: str | None = Field(default=None, max_length=300)


class CopiaGuardada(BaseModel):
    nombre_fuente: str
    url: str
    fecha_sorteo: date
    leida_en: datetime
    resultado: str = Field(description="El pedazo de la página con el resultado")
    sha256: str
    pagina: str = Field(description="La página como texto, tal como estaba. No se abre como página")


class SorteoDetalle(SorteoResumen):
    regla: str
    capturas: list[CapturaSalida]
    diferencias: list[Diferencia]
    transaccion: str | None = Field(default=None, description="Con número aleatorio: la que trajo el número")
    numero_premio_mayor: str | None
    serie: str | None
    numero_ganador: str | None
    boleto_ganador: BoletoGanadorPanel | None
    reporte: ReporteSalida | None
    separacion: SeparacionFunciones
    confirmado_en: datetime | None
    siguiente_intento: SorteoProgramado | None
    mensaje: str | None
    # Segunda ronda (A6)
    anteriores: list[CapturaAnterior] = Field(default_factory=list)
    correccion: CorreccionResumen | None = None
    pueden_confirmar: list[PersonaPanel] = Field(
        default_factory=list, description="A quiénes se les puede pedir que confirmen; vacía si todavía no se puede"
    )
    pedido_confirmacion: ConfirmacionPedida | None = None
    lectura: LecturaDelSorteo | None = Field(default=None, description="Vacío con número aleatorio")
    fecha: FechaDelSorteo | None = None


class DiaCalendario(BaseModel):
    """A6 · Un día del calendario con sorteos (incluye rifas en venta cuyo sorteo cae ese día)."""

    fecha: date
    sorteos: int
    por_confirmar: int = Field(description="Programados con las dos fuentes capturadas")
    por_capturar: int = Field(description="Ya jugados y con alguna fuente sin capturar (o con nueva captura pedida)")
    rifas_en_venta: int = Field(description="Rifas en venta, todavía sin sorteo creado")


# ---- Resultado consultable (C11) y vista del rifador (R15) ------------------------------------------


class FuentePublica(BaseModel):
    fuente: int
    nombre_fuente: str
    evidencia_ref: str
    capturado_en: datetime


class NumeroPropio(BaseModel):
    numero: str
    estado: str


class ResultadoPublico(BaseModel):
    rifa_codigo: str
    rifa_nombre: str | None
    es_combo: bool = Field(default=False, description="Quien gana se lleva todos los premios")
    premios: list[PremioBreve] = Field(default_factory=list, description="Los premios, si es un combo; vacía si no")
    tipo_sorteo: Literal["loteria", "gna"] = Field(
        default="loteria", description="«gna»: número aleatorio verificable; `loteria` dice «Número aleatorio»"
    )
    transaccion: str | None = Field(
        default=None,
        description="Con número aleatorio: la transacción que trajo el número (GET /rifas/{codigo}/"
        "prueba-sorteo tiene la prueba completa)",
    )
    loteria: str
    resultados_url: str | None = Field(
        default=None, description="Página de la lotería con sus resultados; null si no se conoce o no hay lotería"
    )
    fecha_sorteo: datetime
    intento: int
    estado: Literal["esperando_sorteo", "confirmando", "confirmado"]
    cifras: int
    regla: str
    regla_no_vendido: str
    numero_premio_mayor: str | None
    serie: str | None
    cifras_ganadoras: str | None
    numero_ganador: str | None
    ganador_vendido: bool | None
    ganador_nombre_publico: str | None
    boletos_vendidos: int | None
    boletos_emitidos: int | None
    fuentes: list[FuentePublica]
    confirmado_en: datetime | None
    confirmado_por: str | None
    mensaje: str | None
    nuevo_sorteo: SorteoProgramado | None
    tus_numeros: list[NumeroPropio] | None = None
    ganaste: bool | None = None


class CierreRifador(BaseModel):
    ventas_cerradas_en: datetime
    emitidos: int
    vendidos: int
    no_vendidos: int
    recaudo: int
    porcentaje_vendido: int
    ayuda: str


class HitoSorteo(BaseModel):
    """Un paso de una línea de tiempo (R15, R17). `paso` es estable; `titulo` es el texto de la pantalla."""

    paso: str
    titulo: str
    estado: Literal["hecho", "actual", "pendiente"]
    fecha: datetime | None


class ReportePrevioRifador(BaseModel):
    radicado: str | None
    enviado_al_operador: bool
    generado_en: datetime
    texto: str
    # Segunda ronda (R15): hora en que el operador recibió la lista y la línea del reporte previo.
    enviado_operador_en: datetime | None = None
    linea_tiempo: list[HitoSorteo] = Field(default_factory=list)


class GanadorRifador(BaseModel):
    numero: str
    nombre_publico: str


class GanadorEntrega(BaseModel):
    """R15 · Ganador para coordinar la entrega (segunda ronda). Nunca lleva documento ni contacto directo.

    Va aparte de `ganador` (que conserva su forma de la primera ronda)."""

    numero: str
    nombre_publico: str = Field(description="El alias, hasta que se verifica su identidad")
    nombre_completo: str | None = Field(description="Titular nominativo del boleto; null hasta que se verifica")
    ciudad: str | None
    verificacion_identidad: Literal["pendiente", "verificada", "rechazada"] = Field(
        description="En qué va la identidad de quien ganó. «pendiente» también si está en revisión o si muestra su "
        "cédula el día de la entrega: lo dice `verificacion_identidad_texto`"
    )
    verificacion_identidad_texto: str
    resultado_publicado_en: datetime | None
    notificado_en: datetime | None = Field(description="Cuándo le avisamos que ganó")
    identidad_verificada_en: datetime | None
    linea_tiempo: list[HitoSorteo]


class SorteoRifador(BaseModel):
    rifa_codigo: str
    rifa_nombre: str | None
    es_combo: bool = Field(default=False, description="Quien gana se lleva todos los premios")
    premios: list[PremioBreve] = Field(default_factory=list, description="Los premios, si es un combo; vacía si no")
    estado: str
    estado_visible: str
    nivel_garantias: str | None = Field(default=None, description="«verificada» o «cinco_garantias»")
    tipo_sorteo: Literal["loteria", "gna"] = Field(
        default="loteria", description="«gna»: número aleatorio verificable; `loteria` dice «Número aleatorio»"
    )
    loteria: str
    fecha_sorteo: datetime | None
    cierre_ventas_en: datetime | None
    cierre: CierreRifador | None
    reporte_previo: ReportePrevioRifador | None
    regla: str | None
    regla_no_vendido: str | None
    resultado: ResultadoPublico | None
    ganador: GanadorRifador | None
    # Segunda ronda (R15)
    ganador_entrega: GanadorEntrega | None = None
    ventas_cerradas_en: datetime | None = None
    resultado_publicado_en: datetime | None = None
    siguiente_intento: SorteoProgramado | None = Field(
        default=None, description="Cuándo se sortea otra vez, si salió un número sin vender y la regla es repetir"
    )


# ---- Liquidación (R17) ----------------------------------------------------------------------------


class PorcentajeUsado(BaseModel):
    clave: str
    pb: int
    texto: str
    fuente: str
    referencia: str | None


class DobleAprobacion(BaseModel):
    requerida: bool
    umbral: int = Field(description="Parámetro umbral_doble_aprobacion, en pesos")
    texto: str


class CuentaDestino(BaseModel):
    """Cuenta del desembolso, enmascarada: solo los últimos 4 dígitos."""

    banco: str
    tipo: str
    tipo_visible: str
    ultimos4: str
    numero: str = Field(description="«terminada en 4321»")
    titular: str


class LiquidacionSalida(BaseModel):
    rifa_codigo: str
    rifa_nombre: str | None
    es_combo: bool = Field(default=False, description="Quien gana se lleva todos los premios")
    premios: list[PremioBreve] = Field(default_factory=list, description="Los premios, si es un combo; vacía si no")
    boletos_vendidos: int
    boletos_emitidos: int | None
    precio_boleto: int | None
    total_emitido: int | None
    ventas: int
    costo_pasarela: int
    derechos_pagados: int
    derechos_causados: int
    devolucion_derechos: int
    comision_pagada: int
    comision_causada: int
    devolucion_comision: int
    comision_descontada: int = Field(default=0, description="Comisión descontada de lo vendido (nivel verificada)")
    nivel_garantias: str = Field(description="«verificada» o «cinco_garantias»")
    poliza_pagada: int
    desembolso: int
    pagado_por_adelantado: int
    neto_despues_de_costos: int
    valor_premio: int | None
    neto_despues_del_premio: int | None
    estado_desembolso: str
    estado_desembolso_texto: str
    nota: str | None
    porcentajes: list[PorcentajeUsado]
    calculada_en: datetime
    # Segunda ronda (R17)
    linea_desembolso: list[HitoSorteo] = Field(default_factory=list)
    doble_aprobacion: DobleAprobacion | None = None
    cuenta_destino: CuentaDestino | None = None
