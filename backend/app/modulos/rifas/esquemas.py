"""Esquemas de la API de rifas: rifador (R7 a R13), simulador (R8), panel (A4, A5) y catálogo público
(C1 a C3).

Las entradas de los pasos tienen todos los campos opcionales: con `?parcial=true` se guarda lo que llegue
(autoguardado); sin él, el paso debe quedar completo («Siguiente»).
"""

from datetime import date, datetime, time
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.core.paginacion import Pagina
from app.modulos.rifas.esquemas_premios import QUIEN_PAGA, CambioFechaPublico, LecturaFactura, PlanPremios

# ---- Entradas del rifador -------------------------------------------------------------------------


class PremioEntrada(BaseModel):
    """R7 · Premio. La primera foto es la portada. En un combo, aquí solo van `nombre` (vacío: automático),
    `descripcion` y `video`; lo de cada premio va en `/premios`."""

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
    compra_minima: int | None = Field(
        default=None,
        ge=1,
        description="Optativa: boletos que hay que llevar como mínimo en una compra. null o 1: sin mínimo",
        examples=[5],
    )


TIPO_LUGAR = Literal["municipio", "departamento", "pais"]


class LugarEntrada(BaseModel):
    """Dónde se vende la rifa. Queda fijo al publicar."""

    tipo: TIPO_LUGAR
    codigos: list[str] = Field(
        default_factory=list,
        max_length=1200,
        description="Códigos DANE: 5 cifras por municipio o 2 por departamento. Vacío en todo el país",
        examples=[["05001", "05266"]],
    )
    pais: str = Field(default="CO", max_length=2, description="Por ahora solo Colombia")


_D_TIPO_SORTEO = "«loteria» o «gna» (número aleatorio verificable: no hay lotería)"


class SorteoEntrada(BaseModel):
    """R9 · Sorteo."""

    loteria: str | None = Field(default=None, max_length=32, examples=["medellin"])
    fecha: date | None = Field(default=None, examples=["2027-01-15"])
    hora: time | None = Field(
        default=None,
        description="Solo con número aleatorio: hora de Colombia. Sin ella, la que tenía o 20:00",
        examples=["20:00"],
    )
    lugar: LugarEntrada | None = Field(
        default=None, description="Dónde se vende. Sin este campo queda como estaba (al crear: todo el país)"
    )


class EvidenciaEntrada(BaseModel):
    """R10 · Evidencias. `datos` según el tipo: factura (numero_factura, a_nombre_de, nit, fecha, valor),
    serial (vin, numero_motor, serial, imei), propiedad (descripcion)."""

    tipo: Literal["factura", "serial", "propiedad"]
    archivo_ref: str = Field(min_length=1, max_length=160)
    datos: dict[str, Any] = Field(default_factory=dict)


class PolizaEntrada(BaseModel):
    """R11 · Entrega respaldada: póliza con la aseguradora aliada (se cotiza y se paga en R12), póliza propia o, sin
    aseguradora, el respaldo de entrega Clover (hasta el tope; se firma en `/rifador/rifas/{codigo}/respaldo`)."""

    modo: Literal["aliada", "propia", "respaldo"]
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
    poliza: Literal["aliada", "propia", "respaldo"] = "aliada"
    nivel_garantias: Literal["verificada", "cinco_garantias"] | None = Field(
        default=None, description="Por omisión, el nivel de las rifas nuevas (GET /entorno)"
    )
    compra_minima: int | None = Field(default=None, ge=1, description="Optativa; si no cumple el tope, lo dice")
    quien_paga_gastos: QUIEN_PAGA | None = Field(
        default=None, description="«rifador»: el impuesto del premio se descuenta de lo que le queda"
    )


class ComprobacionEntrada(BaseModel):
    clave: str = Field(max_length=40, examples=["premio_valor"])
    confirmado: bool = False
    nota: str | None = Field(default=None, max_length=500)


class EnvioEntrada(BaseModel):
    """R12 · «Enviar a revisión» en una rifa «Verificada por Clover»: sin pago."""

    confirma_veracidad: bool
    acepta_reglamento: bool


class CompraMinimaEntrada(BaseModel):
    """Bajar la compra mínima con la rifa en venta."""

    cantidad: int = Field(ge=1, description="El mínimo nuevo, menor que el de ahora. 1: se quita")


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
    comprobaciones: list[ComprobacionEntrada] | None = Field(
        default=None,
        max_length=60,
        description="Obligatorias al aprobar una rifa «verificada»: las de `comprobaciones` en el detalle",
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
    premio_id: str | None = Field(default=None, description="En un combo, de cuál premio es")


class LeerFacturaEntrada(BaseModel):
    archivo_ref: str = Field(min_length=1, max_length=160)
    premio_id: str | None = Field(default=None, description="En un combo, de qué premio es")
    serial: str | None = Field(default=None, max_length=60, description="El que ya escribiste, si lo hay")


class LeerFacturaSalida(BaseModel):
    lectura: LecturaFactura | None = Field(description="null: no se leyó y la mira una persona")


class LeerSerialEntrada(BaseModel):
    archivo_ref: str = Field(min_length=1, max_length=160)
    premio_id: str | None = Field(default=None, description="En un combo, de qué premio es")
    factura_ref: str | None = Field(default=None, max_length=160, description="La factura ya subida, para comparar")


class LecturaSerial(BaseModel):
    serial: str | None = Field(description="IMEI, chasis o número de serie. null: no se alcanzó a leer")
    motor: str | None = Field(description="Solo en motos y carros, si sale en la foto")
    en_factura: Literal["coincide", "no_coincide", "sin_leer"] | None = Field(
        description="null: no hay factura, o no trae serial"
    )


class LeerSerialSalida(BaseModel):
    lectura: LecturaSerial | None = Field(description="null: nadie la leyó")


class EvidenciaSalida(BaseModel):
    id: str
    premio_id: str | None = Field(default=None, description="De qué premio es. null en el video")
    tipo: str
    archivo_ref: str
    datos: dict[str, Any]
    lectura: LecturaFactura | None = Field(default=None, description="Solo en la factura. null: nadie la ha leído")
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


class VideoRevision(BaseModel):
    estado: Literal["preparando", "listo", "no_se_pudo"]
    archivo: str | None = Field(description="El que se puede ver, por GET /archivos/{referencia}/contenido")
    portada: str | None
    duracion_segundos: int | None


class VideoPremio(BaseModel):
    url: str = Field(description="Admite Range y no pide sesión")
    portada_url: str
    duracion_segundos: int


class PremioSalida(BaseModel):
    nombre: str | None
    categoria: str | None = Field(description="Nombre de la categoría (lista única de GET /categorias/catalogo)")
    categoria_codigo: str | None = Field(default=None, description="Código estable de la categoría")
    descripcion: str | None
    valor: int | None
    fotos: list[str]
    portada: str | None
    video: str | None = Field(description="El archivo como lo subió el rifador")
    video_revision: VideoRevision | None = Field(
        default=None, description="El video listo para verse. null: no hay, o la rifa no se ha enviado a revisión"
    )


class CompraMinimaSalida(BaseModel):
    """La compra mínima y sus topes, con el texto listo para mostrar."""

    cantidad: int = Field(description="Boletos por compra como mínimo. 1: sin mínimo")
    maximo: int = Field(description="Hasta cuántos boletos puede pedir con este precio. 1: no se puede poner mínimo")
    pago_minimo: int | None = Field(description="Lo que cuesta la compra mínima, en pesos")
    texto: str = Field(description="«Desde 5 boletos: $ 10.000» o «Sin compra mínima»")
    cumple: bool
    mensaje: str | None = Field(description="Por qué no cumple")
    tope_pesos: int
    tope_boletos: int


class LugarNombre(BaseModel):
    codigo: str = Field(description="Código DANE: 5 cifras el municipio, 2 el departamento")
    nombre: str
    departamento: str


class LugarSalida(BaseModel):
    """Dónde se vende la rifa."""

    tipo: TIPO_LUGAR
    pais: str
    codigos: list[str]
    lugares: list[LugarNombre]
    texto: str = Field(description="«Medellín y Envigado (Antioquia)», «Antioquia» o «Todo el país»")


class AutoridadSalida(BaseModel):
    """A quién le corresponde autorizar la rifa según dónde se vende."""

    clave: Literal["alcaldia", "loteria_bogota", "sociedad_departamental", "coljuegos"]
    nombre: str = Field(description="«Alcaldía de Medellín»")
    texto: str = Field(description="Para una frase: «la Alcaldía de Medellín»")


class LugarPersonaSalida(BaseModel):
    """Dónde está quien mira o compra, con lo que se sabe."""

    municipio: str | None
    municipio_nombre: str | None
    departamento: str | None
    departamento_nombre: str | None
    origen: str = Field(description="consulta, registro, dispositivo, reserva o desconocido")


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
    compra_minima: int = Field(default=1, description="Boletos por compra como mínimo. 1: sin mínimo")
    compra_minima_detalle: CompraMinimaSalida


class CompradorDeRifa(BaseModel):
    """Una persona que compró en mi rifa. Sin nombre, documento ni contacto."""

    clave: str = Field(description="Para distinguir las filas (varias personas pueden no tener alias)")
    alias: str = Field(description="Su alias, o «Comprador» si no tiene")
    foto_url: str | None = Field(description="Ruta de su foto; null si no tiene o no la muestra")
    boletos: int = Field(description="Todos sus boletos vigentes en esta rifa")
    numero: int | None = Field(description="Su número, solo si tiene un boleto")
    ultima_compra: datetime


class SorteoSalida(BaseModel):
    tipo_sorteo: Literal["loteria", "gna"] = Field(default="loteria", description=_D_TIPO_SORTEO)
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
    lugar: LugarSalida
    lugar_elegido: bool = Field(
        description="Falso en un borrador en el que todavía nadie eligió dónde se vende: `lugar` trae el de omisión"
    )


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
    aplica: bool = Field(default=True, description="false en «verificada»: el paso R11 no se pide")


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


NIVEL = Literal["verificada", "cinco_garantias"]
_D_AUTORIZA = "A quién le corresponde autorizarla. null en «verificada»: no nombra autoridades"
_D_NIVEL = "Nivel de garantías: «verificada» (Verificada por Clover) o «cinco_garantias»"
_D_ESTADO = "cumplida (con evidencia) · pendiente (llega cuando avance el trámite) · no_aplica (su nivel no la tiene)"


class EvidenciaGarantia(BaseModel):
    texto: str | None
    fecha: datetime | None


class SelloFila(BaseModel):
    clave: str
    titulo: str
    cumple: bool
    dato: str | None
    estado: Literal["cumplida", "pendiente", "no_aplica"] = Field(description=_D_ESTADO)
    explicacion: str = Field(description="«Esta rifa no tiene todavía autorización de operador.»")
    evidencia: EvidenciaGarantia | None = Field(description="Solo si está cumplida")


class SelloSalida(BaseModel):
    nivel: NIVEL = Field(description=_D_NIVEL)
    nivel_nombre: str
    completo: bool = Field(description="Las cinco garantías cumplidas")
    resumen: str = Field(description="Sello compacto: «5 garantías · Res. …» o «Verificada por Clover»")
    aviso: str | None = Field(description="Lo que esta rifa no tiene todavía. null con cinco garantías")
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
    puede_enviar: bool = Field(description="«Enviar a revisión» sin pago (nivel verificada)")
    puede_reenviar: bool
    puede_publicar: bool


class RifaDetalle(BaseModel):
    """Todo lo de una rifa para su rifador: pasos R7 a R12 y estado de la revisión (R13)."""

    codigo: str
    nivel_garantias: NIVEL = Field(description=_D_NIVEL + ". En borrador, el que rige hoy")
    nivel_nombre: str
    estado: str
    estado_visible: str
    modo_operador: str
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    creada_en: datetime
    actualizada_en: datetime
    enviada_en: datetime | None
    publicada_en: datetime | None
    premio: PremioSalida
    plan_premios: PlanPremios = Field(description="Los premios de la rifa: uno, o de 2 a 5 en un combo")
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
    autoriza: AutoridadSalida | None = Field(default=None, description=_D_AUTORIZA)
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
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)
    nombre: str | None
    es_combo: bool = False
    suma_texto: str | None = Field(default=None, description="En un combo: «3 premios por $ 220.000.000»")
    estado: str
    estado_visible: str
    fecha_sorteo: datetime | None
    cantidad_boletos: int | None
    vendidos: int
    actualizada_en: datetime
    detalle: RifaDetalle | None = Field(
        default=None, description="Lo mismo de `GET /rifador/rifas/{codigo}`; solo si se pide `con_detalle`"
    )


class FilaPago(BaseModel):
    concepto: str
    titulo: str
    base: str = Field(description="«14 % de $ 80.000.000»")
    monto: int
    fuente: str = Field(description="«ley» o «supuesto»")
    chip: str = Field(description="«Regla legal», «Supuesto» o «Regla de Clover»")
    momento: Literal["por_adelantado", "al_liquidar"] = Field(
        default="por_adelantado", description="al_liquidar: se descuenta de lo vendido, no se paga ahora"
    )


class PagoPrevioResumen(BaseModel):
    filas: list[FilaPago]
    total: int
    notas: list[str]


class ResumenSalida(BaseModel):
    """R12 · Revisa y paga (cinco garantías) o Revisa y envía (verificada)."""

    codigo: str
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)
    nivel_nombre: str
    requiere_pago: bool = Field(description="false: se envía con POST …/envio, sin pasarela")
    puede_enviar: bool = Field(description="Solo en «verificada»: todo listo para POST …/envio")
    premio: PremioSalida
    plan_premios: PlanPremios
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
    comision_descontada: int = Field(default=0, description="Comisión que sale de lo vendido (verificada)")
    impuesto_premio: int = Field(default=0, description="Impuesto del premio, si lo paga el rifador")


class ImpuestoSimulado(BaseModel):
    quien_paga: QUIEN_PAGA
    porcentaje_pb: int
    monto: int
    nota: str


class PagoPrevioSimulado(BaseModel):
    derechos: int
    comision: int
    poliza: int
    total: int


class SimulacionSalida(BaseModel):
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)
    tamano_por_validar: bool
    aviso_tamano: str | None
    regla_40: Regla40Salida
    compra_minima: CompraMinimaSalida
    impuesto_premio: ImpuestoSimulado | None = Field(default=None, description="Si se mandó `quien_paga_gastos`")
    pago_previo: PagoPrevioSimulado
    conceptos: list[ConceptoSimulacion]
    cumple: bool = Field(description="false: el premio no llega al mínimo del nivel y así no se puede enviar")
    aviso_no_cumple: str | None = Field(description="Para mostrar junto a las cuentas cuando `cumple` es false")
    escenarios: list[EscenarioSalida] = Field(description="Siempre salen, también si no cumple")
    numeracion: str
    ayuda: str
    ayuda_precio: str
    cuentas_ocultas: str | None = Field(
        default=None, deprecated=True, description="Siempre null: las cuentas ya no se ocultan. Usa `aviso_no_cumple`"
    )
    nota: str


# ---- Panel ----------------------------------------------------------------------------------------


class RifaPanelFila(BaseModel):
    codigo: str
    nombre: str | None
    es_combo: bool = False
    cuantos_premios: int = 1
    estado: str
    rifador: str
    valor_premio: int | None
    total_emitido: int | None
    porcentaje_premio: str | None
    tipo_sorteo: Literal["loteria", "gna"] = Field(default="loteria", description=_D_TIPO_SORTEO)
    loteria: str | None
    fecha_sorteo: datetime | None
    creada_en: datetime | None = None  # cuándo la empezó el rifador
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
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)


ListaRifasPanel = Pagina[RifaPanelFila]
ListaMisRifas = Pagina[RifaFila]


class ReglaChequeo(BaseModel):
    clave: str
    regla: str
    dato: str
    cumple: bool
    por_confirmar: bool = Field(default=False, description="No se alcanzó a leer: lo confirma una persona")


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
    certificado_ref: str | None = Field(default=None, description="El certificado de Cámara que subió (ARC-…)")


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
    documento_ref: str | None = Field(
        default=None, description="Lo que adjuntó el equipo al registrar la respuesta (ARC-…). null: no adjuntó nada"
    )


class SugerenciaPanel(BaseModel):
    """«Sugerencia del asistente» (proveedor `riesgo_rifas`, dueño: asistente). Nunca decide: sugiere."""

    accion: str = Field(description="Código de la acción sugerida: revisar_primero, revisar_con_cuidado o sin_alertas")
    motivo: str
    confianza: int = Field(ge=0, le=100)
    senales: list[str] = []
    modelo: str | None = None
    cuando: datetime | None = None
    pie: str | None = None


class ComprobacionRequerida(BaseModel):
    clave: str
    grupo: Literal["rifador", "premio"]
    texto: str
    evidencias: list[str] = Field(description="Referencias de las evidencias de la rifa que la respaldan")
    exige_nota: bool
    nota_minima: int
    premio_id: str | None = Field(default=None, description="En un combo, de cuál premio es")
    premio: str | None = None
    hecha: bool = Field(default=False, description="Ya se hizo al aprobar ese premio: no se vuelve a pedir")


class ComprobacionHecha(BaseModel):
    clave: str
    grupo: str
    texto: str
    evidencias: list[str]
    nota: str | None
    premio_id: str | None = None
    premio: str | None = None


class RevisionPanel(BaseModel):
    """Quién aprobó, cuándo y qué comprobó."""

    revisada_por: str | None
    revisada_en: datetime
    nivel_garantias: str
    comprobaciones: list[ComprobacionHecha]


class RifaPanelDetalle(BaseModel):
    """A4 y A5: todo para revisar y radicar."""

    codigo: str
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    responsable: dict[str, Any] | None = Field(
        default=None, description="A quién se le pasó la revisión o el trámite, si se le pasó a alguien"
    )
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)
    nivel_nombre: str
    sello: SelloSalida
    comprobaciones: list[ComprobacionRequerida] = Field(
        description="Lo que hay que confirmar para aprobar una rifa «verificada». Vacío en cinco garantías"
    )
    revision: RevisionPanel | None
    estado: str
    modo_operador: str
    premio: PremioSalida
    plan_premios: PlanPremios = Field(description="Cada premio con sus papeles, sus reglas y su revisión")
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
    revision_automatica: dict[str, Any] | None = Field(
        default=None, description="Semáforo de la rifa y, en `premios`, el de los papeles de cada premio (por id)"
    )
    observaciones: str | None
    radicado: str | None
    numero_autorizacion: str | None
    autorizada_en: datetime | None
    autoriza: AutoridadSalida | None = Field(default=None, description=_D_AUTORIZA)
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
    tipo_sorteo: Literal["loteria", "gna"] = Field(default="loteria", description=_D_TIPO_SORTEO)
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
    autoriza: AutoridadSalida | None = Field(default=None, description=_D_AUTORIZA)
    responsable: dict[str, Any] | None = None


class AccionTramiteSalida(AccionPanelSalida):
    tramite: FilaTramite | None = None


# ---- Catálogo público -----------------------------------------------------------------------------


class RifadorTarjeta(BaseModel):
    nombre: str
    verificado: bool
    foto_url: str | None = Field(default=None, description="Ruta de su foto; null si no tiene o no la muestra")


class TarjetaRifa(BaseModel):
    """C1 · Tarjeta de rifa."""

    codigo: str
    nombre: str | None
    categoria: str | None
    portada: str | None
    portada_url: str | None = Field(default=None, description="Ruta de la foto; null si no tiene")
    rifador: RifadorTarjeta
    precio: int | None
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    fecha_sorteo: datetime | None
    cantidad: int | None
    vendidos: int
    disponibles: int
    porcentaje_vendido: int
    progreso: str = Field(description="«64 % vendido · 342 disponibles»")
    sello: str = Field(description="Sello compacto: «5 garantías · Res. …» o «Verificada por Clover»")
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)
    numero_autorizacion: str | None = Field(description="null en «verificada»: nunca un número de relleno")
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
    tipo_sorteo: Literal["loteria", "gna"] = Field(default="loteria", description=_D_TIPO_SORTEO)
    fecha_sorteo: datetime | None
    fecha_texto: str | None
    faltan: str | None = Field(description="«Faltan 46 días»")
    loteria: LoteriaSalida | None
    cierre_ventas_en: datetime | None
    cierre_texto: str | None
    cifras: int | None
    como_se_elige: str | None
    ejemplo: str | None
    cambio_fecha: CambioFechaPublico | None = Field(default=None, description="Solo si el sorteo pasó a otro día")


class RifadorFicha(BaseModel):
    nombre: str
    verificado: bool
    foto_url: str | None = Field(default=None, description="Ruta de su foto; null si no tiene o no la muestra")
    ciudad: str | None
    en_clover_desde: str | None
    rifas_realizadas: int
    premios_entregados: int
    seguidores: int = Field(default=0, description="Cuántas personas lo siguen, con cuenta activa")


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
    fotos_url: list[str] = Field(default_factory=list, description="Ruta de cada foto, en el orden de `fotos`")
    video: str | None = Field(description="Solo dice si subió video. Para verlo, `video_premio`")
    video_premio: VideoPremio | None = Field(default=None, description="null: no hay video, o se está preparando")
    precio: int | None
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    conteos: ConteosSalida
    vendidos_texto: str
    en_vivo: str | None
    sorteo: SorteoFicha
    sello: SelloSalida
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)
    numero_autorizacion: str | None = Field(description="null en «verificada»")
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
    estado: Literal["cumplida", "pendiente", "no_aplica"] = Field(description=_D_ESTADO)


class GarantiasSalida(BaseModel):
    """C3 · Garantías: siempre las cinco, cada una con su estado real."""

    codigo: str
    nivel_garantias: NIVEL = Field(description=_D_NIVEL)
    nivel_nombre: str
    titulo: str
    subtitulo: str
    texto: str
    filas: list[GarantiaFila]
