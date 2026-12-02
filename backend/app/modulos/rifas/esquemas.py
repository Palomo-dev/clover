"""Esquemas de la API de rifas: rifador (R7 a R13), simulador (R8), panel (A4, A5) y catálogo público
(C1 a C3).

Las entradas de los pasos tienen todos los campos opcionales: con `?parcial=true` se guarda lo que llegue
(autoguardado); sin él, el paso debe quedar completo («Siguiente»).
"""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.core.paginacion import Pagina

# ---- Entradas del rifador -------------------------------------------------------------------------


class PremioEntrada(BaseModel):
    """R7 · Premio. La primera foto es la portada."""

    nombre: str | None = Field(default=None, max_length=60, examples=["Moto Yamaha MT-03 2027"])
    categoria: str | None = Field(default=None, max_length=60, examples=["Motos"])
    descripcion: str | None = Field(default=None, max_length=600)
    valor: int | None = Field(default=None, description="Valor del premio en pesos", examples=[32_000_000])
    fotos: list[str] | None = Field(
        default=None, max_length=8, description="Referencias de 3 a 8 fotos; la primera es la portada"
    )
    video: str | None = Field(default=None, max_length=160, description="Referencia del video (opcional)")


class NumerosEntrada(BaseModel):
    """R8 · Números y precio."""

    cantidad: int | None = Field(default=None, examples=[1000])
    precio: int | None = Field(default=None, description="Precio del boleto en pesos", examples=[80_000])


class SorteoEntrada(BaseModel):
    """R9 · Sorteo."""

    loteria: str | None = Field(default=None, max_length=32, examples=["medellin"])
    fecha: date | None = Field(default=None, examples=["2027-01-15"])


class EvidenciaEntrada(BaseModel):
    """R10 · Evidencias. `datos` según el tipo: factura (numero_factura, a_nombre_de, nit, fecha, valor),
    serial (vin, numero_motor, serial, imei), propiedad (descripcion)."""

    tipo: Literal["factura", "serial", "propiedad"]
    archivo_ref: str = Field(min_length=1, max_length=160)
    datos: dict[str, Any] = Field(default_factory=dict)


class PolizaEntrada(BaseModel):
    """R11 · Póliza: con la aseguradora aliada (se cotiza y se paga en R12) o propia."""

    modo: Literal["aliada", "propia"]
    aseguradora: str | None = Field(default=None, max_length=120)
    numero: str | None = Field(default=None, max_length=40)
    valor_asegurado: int | None = None
    vigente_hasta: date | None = None
    documento_ref: str | None = Field(default=None, max_length=120)


class PagoPrevioEntrada(BaseModel):
    """R12 · «Pagar y enviar a revisión»."""

    medio: str = Field(examples=["pse"])
    confirma_veracidad: bool
    acepta_reglamento: bool


class SimulacionEntrada(BaseModel):
    """R8 · Simulador público."""

    cantidad: int = Field(examples=[1000])
    precio: int = Field(gt=0, examples=[80_000])
    valor_premio: int = Field(gt=0, examples=[32_000_000])
    poliza: Literal["aliada", "propia"] = "aliada"


class DecisionEntrada(BaseModel):
    """A4 · Aprobar, devolver o rechazar. El motivo es obligatorio al devolver o rechazar.

    Motivo estructurado (segunda ronda): devolver con `motivos` (uno o más códigos de la lista `devolver_rifa`)
    o `motivo_codigo`, y `motivo_detalle` (mensaje para el rifador, mínimo de la lista); rechazar con
    `motivo_codigo` de `rechazo_rifa` y `motivo_detalle`. Solo `motivo` (texto libre) sigue valiendo como en
    la primera ronda y queda con el código «otro»."""

    decision: Literal["aprobar", "devolver", "rechazar"]
    motivo: str | None = Field(default=None, max_length=500)
    observaciones: str | None = Field(
        default=None, max_length=2000, description="Lo que ve el rifador en R13 «Qué corregir»"
    )
    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["premio_menor_40"])
    motivo_detalle: str | None = Field(default=None, max_length=2000)
    motivos: list[str] | None = Field(
        default=None, max_length=10, examples=[["premio_menor_40", "factura_no_rifador"]], description="Al devolver"
    )


class ReaperturaEntrada(BaseModel):
    """A4 · Pedir la reapertura de una rifa rechazada (primera aprobación). Lista `reabrir_rifa`."""

    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["rechazo_por_error"])
    motivo_detalle: str | None = Field(default=None, max_length=2000)


class RadicacionEntrada(BaseModel):
    """A5 · Cuerpo OPCIONAL de la radicación.

    - Radicación propia escrita a mano: `radicado` (+ `fecha`, `comprobante_ref`). Queda esperando respuesta.
    - `esperar_respuesta` (solo fuera de producción, modo simulado): el operador simulado radica y no responde."""

    radicado: str | None = Field(default=None, max_length=40, examples=["RAD-2026-00000"])
    fecha: datetime | None = Field(default=None, description="Fecha y hora de radicación (por omisión, ahora)")
    comprobante_ref: str | None = Field(default=None, max_length=160)
    esperar_respuesta: bool = False


class RespuestaOperadorEntrada(BaseModel):
    """A5 · Registrar la respuesta del operador. Autorizada pide `numero`; con observaciones pide `observacion`
    y motivo de la lista `observaciones`; negada pide motivo de la lista `negacion`."""

    tipo: Literal["autorizada", "con_observaciones", "negada"]
    numero: str | None = Field(default=None, max_length=60, examples=["Res. 0000 de 2026"])
    fecha_resolucion: date | None = None
    vigente_hasta: date | None = None
    observacion: str | None = Field(default=None, max_length=2000)
    motivo_codigo: str | None = Field(default=None, max_length=48)
    motivo_detalle: str | None = Field(default=None, max_length=2000)
    documento_ref: str | None = Field(default=None, max_length=160)


class DesistimientoEntrada(BaseModel):
    """A5 · Desistir del trámite (lista `desistir`): la rifa vuelve a «devuelta»."""

    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["rifador_retiro"])
    motivo_detalle: str | None = Field(default=None, max_length=2000)


class RespuestaSimuladaEntrada(BaseModel):
    """Ensayo · El operador simulado responde a una rifa radicada que espera respuesta."""

    tipo: Literal["autorizada", "con_observaciones", "negada", "sin_respuesta"]
    demora_dias: int = Field(default=0, ge=0, le=60, description="Días hábiles desde el radicado (0, 5, 15, 16…)")
    registrar: bool = Field(default=False, description="true: además la registra (como «respuesta-operador»)")


# ---- Salidas comunes ------------------------------------------------------------------------------


class Faltante(BaseModel):
    paso: str
    campo: str
    codigo: str
    mensaje: str


class EvidenciaSalida(BaseModel):
    id: str
    tipo: str
    archivo_ref: str
    datos: dict[str, Any]
    orden: int
    creada_en: datetime


class LoteriaSalida(BaseModel):
    codigo: str
    nombre: str
    juega: str = Field(description="«Juega los viernes · 23:00»")


class Regla40Salida(BaseModel):
    total_emitido: int
    premio_minimo: int
    valor_premio: int
    cumple: bool
    precio_maximo: int
    mensaje: str | None
    estado: str = Field(description="«Cumple. Tu premio está justo en el mínimo.» o «No cumple. Faltan …»")


class PremioSalida(BaseModel):
    nombre: str | None
    categoria: str | None = Field(description="Nombre de la categoría (lista única de GET /categorias/catalogo)")
    categoria_codigo: str | None = Field(default=None, description="Código estable de la categoría")
    descripcion: str | None
    valor: int | None
    fotos: list[str]
    portada: str | None
    video: str | None


class NumerosSalida(BaseModel):
    cantidad: int | None
    tamano_por_validar: bool = False
    aviso_tamano: str | None = Field(default=None, description="«Este tamaño está por validar…»")
    precio: int | None
    total_emitido: int | None
    numeracion: str | None = Field(description="«N.º 0000 a N.º 0999»")
    ayuda: str | None = Field(description="Ayuda del tamaño elegido (R8)")
    ayuda_precio: str | None = Field(description="«En pesos, sin centavos. Con 1.000 boletos, el precio máximo…»")
    regla_40: Regla40Salida | None


class SorteoSalida(BaseModel):
    loteria: LoteriaSalida | None
    fecha_sorteo: datetime | None
    fecha_texto: str | None = Field(description="«Viernes 15/01/2027 · 23:00»")
    cierre_ventas_en: datetime | None
    cierre_texto: str | None
    ganador: str | None = Field(description="«Últimas tres cifras del premio mayor»")
    como_se_elige: str | None
    ejemplo: str | None
    rango: str | None
    regla_no_vendido: str | None
    siguiente_sorteo: datetime | None


class PolizaSalida(BaseModel):
    modo: str | None
    aseguradora: str | None
    numero: str | None
    valor_asegurado: int | None
    vigente_hasta: date | None
    documento_ref: str | None
    tipo: str | None
    prima: int | None
    prima_texto: str | None
    vigencia_minima: date | None
    requisitos: list[str]
    texto: str | None = Field(description="Resumen para R12: «Cubre $ 32.000.000 hasta el 15/05/2027»")


class PasoSalida(BaseModel):
    numero: int
    clave: str
    nombre: str
    completo: bool


class HitoSalida(BaseModel):
    clave: str
    titulo: str
    estado: Literal["hecho", "actual", "pendiente", "desvio"]
    fecha: datetime | None
    detalle: str | None


class SelloFila(BaseModel):
    clave: str
    titulo: str
    cumple: bool
    dato: str | None


class SelloSalida(BaseModel):
    completo: bool
    resumen: str
    filas: list[SelloFila]


class CupoSalida(BaseModel):
    mes: str
    nombre_mes: str
    usadas: int
    maximo: int
    restantes: int
    proximo_mes_desde: date
    texto: str


class PagoPrevioInfo(BaseModel):
    referencia: str | None
    estado: str | None
    medio: str | None
    monto: int | None
    derechos: int | None
    comision: int | None
    poliza: int | None
    comprobante_derechos: str | None
    pagado_en: datetime | None
    aviso: str | None


class QueCorregir(BaseModel):
    titulo: str
    texto: str
    nota: str


class AccionesSalida(BaseModel):
    puede_editar: bool
    puede_pagar: bool
    puede_reenviar: bool
    puede_publicar: bool


class RifaDetalle(BaseModel):
    """Todo lo de una rifa para su rifador: pasos R7 a R12 y estado de la revisión (R13)."""

    codigo: str
    estado: str
    estado_visible: str
    modo_operador: str
    creada_en: datetime
    actualizada_en: datetime
    enviada_en: datetime | None
    publicada_en: datetime | None
    premio: PremioSalida
    numeros: NumerosSalida
    sorteo: SorteoSalida
    evidencias: list[EvidenciaSalida]
    evidencias_listas: str
    poliza: PolizaSalida
    pasos: list[PasoSalida]
    faltantes: list[Faltante]
    pago_previo: PagoPrevioInfo | None
    observaciones: str | None
    que_corregir: QueCorregir | None
    radicado: str | None
    numero_autorizacion: str | None
    autorizada_en: datetime | None
    linea_tiempo: list[HitoSalida]
    sello: SelloSalida
    cupo: CupoSalida
    acciones: AccionesSalida
    # Segunda ronda (R14): enlace público para compartir la rifa.
    enlace: str | None = Field(default=None, description="«https://…/r/RF-00200»")
    puede_descartar: bool = Field(default=False, description="DELETE /rifador/rifas/{codigo} está permitido")


class RifaFila(BaseModel):
    """Una fila de «Mis rifas»."""

    codigo: str
    nombre: str | None
    estado: str
    estado_visible: str
    fecha_sorteo: datetime | None
    cantidad_boletos: int | None
    vendidos: int
    actualizada_en: datetime


class FilaPago(BaseModel):
    concepto: str
    titulo: str
    base: str = Field(description="«14 % de $ 80.000.000»")
    monto: int
    fuente: str = Field(description="«ley» o «supuesto»")
    chip: str = Field(description="«Regla legal» o «Supuesto»")


class PagoPrevioResumen(BaseModel):
    filas: list[FilaPago]
    total: int
    notas: list[str]


class ResumenSalida(BaseModel):
    """R12 · Revisa y paga."""

    codigo: str
    premio: PremioSalida
    numeros: NumerosSalida
    sorteo: SorteoSalida
    evidencias_listas: str
    poliza: PolizaSalida
    pago_previo: PagoPrevioResumen | None
    faltantes: list[Faltante]
    requisitos_rifador: list[Faltante]
    cupo: CupoSalida
    medios_pago: list[str]
    puede_pagar: bool
    motivo_no_puede: str | None
    aviso_pago: str | None


class PagoPrevioCreado(BaseModel):
    referencia: str
    estado: str
    medio: str
    monto: int
    derechos: int
    comision: int
    poliza: int
    url_pasarela: str


# ---- Simulador ------------------------------------------------------------------------------------


class ConceptoSimulacion(BaseModel):
    concepto: str
    titulo: str
    porcentaje_pb: int | None
    porcentaje_texto: str
    monto: int | None
    fuente: str
    chip: str


class EscenarioSalida(BaseModel):
    nombre: str
    titulo: str
    boletos_vendidos: int
    ventas: int
    costo_pasarela: int
    derechos_causados: int
    devolucion_derechos: int
    comision_causada: int
    devolucion_comision: int
    desembolso: int
    pagado_por_adelantado: int
    te_quedan: int
    valor_premio: int
    ganancia_estimada: int


class PagoPrevioSimulado(BaseModel):
    derechos: int
    comision: int
    poliza: int
    total: int


class SimulacionSalida(BaseModel):
    tamano_por_validar: bool
    aviso_tamano: str | None
    regla_40: Regla40Salida
    pago_previo: PagoPrevioSimulado
    conceptos: list[ConceptoSimulacion]
    escenarios: list[EscenarioSalida]
    numeracion: str
    ayuda: str
    ayuda_precio: str
    cuentas_ocultas: str | None = Field(description="Texto cuando no cumple el 40 % y se ocultan las cuentas")
    nota: str


# ---- Panel ----------------------------------------------------------------------------------------


class RifaPanelFila(BaseModel):
    codigo: str
    nombre: str | None
    estado: str
    rifador: str
    valor_premio: int | None
    total_emitido: int | None
    porcentaje_premio: str | None
    loteria: str | None
    fecha_sorteo: datetime | None
    enviada_en: datetime | None
    reglas: str = Field(description="«4 de 6 cumplen»")
    rifador_codigo: str | None = None
    loteria_codigo: str | None = None
    reglas_que_fallan: list[str] = Field(default_factory=list, description="Claves del chequeo que no cumplen")
    vendidos: int = 0
    riesgo: Literal["alto", "medio", "bajo"] | None = Field(
        default=None, description="Supuesto: alto con 2 o más reglas que fallan, medio con 1, bajo con 0"
    )
    vence: datetime | None = Field(
        default=None,
        description="En revisión: llegada a revisión + 72 h. Aprobada: 2 días hábiles desde la aprobación, 18:00",
    )
    responsable: dict[str, Any] | None = None
    modo_operador: str | None = None


ListaRifasPanel = Pagina[RifaPanelFila]
ListaMisRifas = Pagina[RifaFila]


class ReglaChequeo(BaseModel):
    clave: str
    regla: str
    dato: str
    cumple: bool


class PagoPanel(BaseModel):
    referencia: str
    estado: str
    medio: str
    monto: int
    detalle: dict[str, Any]
    motivo: str | None
    creado_en: datetime
    resuelto_en: datetime | None


class RifadorPanel(BaseModel):
    codigo_usuario: str | None
    nombre: str
    tipo_persona: str
    nit: str | None
    ciudad: str | None
    verificado: bool
    verificado_en: datetime | None
    rifas_realizadas: int
    rifas_en_el_mes: int


class HistorialPanel(BaseModel):
    desde: str | None
    hacia: str
    actor: str | None
    motivo: str | None
    ocurrido_en: datetime


class TramitePanel(BaseModel):
    tipo: str
    modo: str
    estado: str
    radicado: str | None
    numero_autorizacion: str | None
    mensaje: str | None
    creado_en: datetime


class SugerenciaPanel(BaseModel):
    """«Sugerencia del asistente» (proveedor `riesgo_rifas`, dueño: asistente). Nunca decide: sugiere."""

    accion: str = Field(description="Código de la acción sugerida: revisar_primero, revisar_con_cuidado o sin_alertas")
    motivo: str
    confianza: int = Field(ge=0, le=100)
    senales: list[str] = []
    modelo: str | None = None
    cuando: datetime | None = None
    pie: str | None = None


class RifaPanelDetalle(BaseModel):
    """A4 y A5: todo para revisar y radicar."""

    codigo: str
    estado: str
    modo_operador: str
    premio: PremioSalida
    numeros: NumerosSalida
    sorteo: SorteoSalida
    evidencias: list[EvidenciaSalida]
    poliza: PolizaSalida
    pagos_previos: list[PagoPanel]
    derechos_pagados: int | None
    comision_pagada: int | None
    poliza_pagada: int | None
    comprobante_derechos: str | None
    rifador: RifadorPanel | None
    chequeo: list[ReglaChequeo]
    chequeo_resumen: str
    sugerencia: SugerenciaPanel | None = Field(
        default=None, description="Sugerencia del asistente (riesgo_rifas). null si el asistente no está activo."
    )
    observaciones: str | None
    radicado: str | None
    numero_autorizacion: str | None
    autorizada_en: datetime | None
    historial: list[HistorialPanel]
    tramites: list[TramitePanel]


class AccionPanelSalida(BaseModel):
    codigo: str
    estado: str
    mensaje: str
    radicado: str | None = None
    numero_autorizacion: str | None = None
    devolucion: int | None = Field(default=None, description="Monto marcado por devolver, si hubo")
    motivo_codigos: list[str] | None = Field(default=None, description="Códigos de motivo de la decisión")


class DiasHabiles(BaseModel):
    transcurridos: int
    total: int


class FilaTramite(BaseModel):
    """A5 · Un trámite ante el operador (una rifa)."""

    rifa_codigo: str
    nombre: str | None
    rifador: str
    rifador_codigo: str | None
    estado: str
    paso: Literal["por_radicar", "esperando", "por_registrar", "autorizada", "negada"]
    modo: str
    loteria: str | None
    loteria_codigo: str | None
    fecha_sorteo: datetime | None
    radicado: str | None
    radicado_en: datetime | None
    recibido: datetime | None = Field(description="Cuándo llegó al paso actual (aprobación, radicado, respuesta…)")
    vence: datetime | None
    vencido: bool
    dias_habiles: DiasHabiles | None
    respuesta: dict[str, Any] | None = Field(description="Respuesta del operador recibida y aún sin registrar")
    numero_autorizacion: str | None
    responsable: dict[str, Any] | None = None


class AccionTramiteSalida(AccionPanelSalida):
    tramite: FilaTramite | None = None


# ---- Catálogo público -----------------------------------------------------------------------------


class RifadorTarjeta(BaseModel):
    nombre: str
    verificado: bool


class TarjetaRifa(BaseModel):
    """C1 · Tarjeta de rifa."""

    codigo: str
    nombre: str | None
    categoria: str | None
    portada: str | None
    rifador: RifadorTarjeta
    precio: int | None
    fecha_sorteo: datetime | None
    cantidad: int | None
    vendidos: int
    disponibles: int
    porcentaje_vendido: int
    progreso: str = Field(description="«64 % vendido · 342 disponibles»")
    sello: str = Field(description="«5 garantías · Res. 0000 de 2026»")
    loteria: LoteriaSalida | None


class CatalogoSalida(Pagina[TarjetaRifa]):
    """Página uniforme de tarjetas, más el texto de la fila de resultados."""

    texto: str = Field(description="«3 rifas en venta»")


class ConteosSalida(BaseModel):
    emitidos: int
    vendidos: int
    disponibles: int
    reservados: int
    porcentaje_vendido: int


class SorteoFicha(BaseModel):
    fecha_sorteo: datetime | None
    fecha_texto: str | None
    faltan: str | None = Field(description="«Faltan 46 días»")
    loteria: LoteriaSalida | None
    cierre_ventas_en: datetime | None
    cierre_texto: str | None
    cifras: int | None
    como_se_elige: str | None
    ejemplo: str | None


class RifadorFicha(BaseModel):
    nombre: str
    verificado: bool
    ciudad: str | None
    en_clover_desde: str | None
    rifas_realizadas: int
    premios_entregados: int


class Regla(BaseModel):
    titulo: str
    texto: str


class FichaSalida(BaseModel):
    """C2 · Ficha de la rifa."""

    codigo: str
    estado: str
    estado_visible: str
    nombre: str | None
    categoria: str | None
    descripcion: str | None
    valor_premio: int | None
    fotos: list[str]
    video: str | None
    precio: int | None
    conteos: ConteosSalida
    vendidos_texto: str
    en_vivo: str | None
    sorteo: SorteoFicha
    sello: SelloSalida
    rifador: RifadorFicha
    reglas: list[Regla]
    juego_responsable: str


class DatoComprobante(BaseModel):
    etiqueta: str
    valor: str


class GarantiaFila(BaseModel):
    clave: str
    titulo: str
    cumple: bool
    descripcion: str
    dato: str | None
    comprobante: list[DatoComprobante]


class GarantiasSalida(BaseModel):
    """C3 · Garantías."""

    codigo: str
    titulo: str
    subtitulo: str
    texto: str
    filas: list[GarantiaFila]
