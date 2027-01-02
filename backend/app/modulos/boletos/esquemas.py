"""Esquemas de boletos: números (C4), reservas (C4–C6, C8), pago (C6), boletos (C7, C9, C10) y
verificador público (C15).

Convención: un número va como entero (`numero`) y, para mostrar, con cuatro cifras (`texto`: «0427»).
"""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

from app.core.paginacion import Pagina
from app.modulos.rifas.esquemas_premios import CambioFechaPublico, PremioBreve

# ---- Peticiones ---------------------------------------------------------------------------------


class UbicacionCompra(BaseModel):
    """Dónde está la persona al comprar (Coljuegos 2025 §3.3.2.1). La da el dispositivo (GPS o red)."""

    latitud: float = Field(ge=-90, le=90, examples=[6.2476])
    longitud: float = Field(ge=-180, le=180, examples=[-75.5658])
    precision_m: int | None = Field(default=None, ge=0, le=1_000_000, description="Radio de precisión en metros")
    capturada_en: datetime | None = Field(default=None, description="Hora del dispositivo al tomarla, con zona")


class SolicitudReserva(BaseModel):
    """C4 «Reservar»: números elegidos y/o cuántos más al azar."""

    numeros: list[int] = Field(default_factory=list, examples=[[427]])
    al_azar: int = Field(default=0, ge=0, examples=[0])
    ubicacion: UbicacionCompra | None = Field(
        default=None, description="Obligatoria en producción; en ensayo, sin ella queda la marca «sin ubicación»"
    )

    @model_validator(mode="after")
    def _algo_que_reservar(self) -> "SolicitudReserva":
        if not self.numeros and not self.al_azar:
            raise ValueError("Elige al menos un número.")
        return self


class DatosCobro(BaseModel):
    """Lo que la persona puso en la pantalla de pago de Clover. El número de la tarjeta NUNCA va aquí: la app se lo da
    a la pasarela (`tarjetas_url`) y manda el código con que ella responde."""

    pasarela: str = Field(max_length=24, description="La que dijo `GET /reservas/{reserva_id}/pagos/formulario`")
    acepta: Literal[True] = Field(description="Aceptó los términos de la pasarela y el uso de sus datos")
    token: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{8,160}$", description="Tarjeta: el código")
    cuotas: int = Field(default=1, ge=1, le=36)
    celular: str | None = Field(default=None, pattern=r"^3\d{9}$", description="Nequi", examples=["3001234567"])
    banco: str | None = Field(default=None, pattern=r"^[A-Za-z0-9]{1,12}$", description="PSE: `codigo` del banco")
    persona: Literal["natural", "juridica"] = "natural"


class SolicitudPago(BaseModel):
    """C6 «Pagar»: medio elegido en la hoja «Elige cómo pagar»."""

    medio: str = Field(examples=["pse"])
    ubicacion: UbicacionCompra | None = Field(
        default=None, description="Obligatoria en producción; en ensayo, sin ella queda la marca «sin ubicación»"
    )
    cobro: DatosCobro | None = Field(default=None, description="Para pagar sin salir de la app; sin él, `url_pasarela`")


# ---- Piezas comunes -----------------------------------------------------------------------------


class ResumenRifa(BaseModel):
    codigo: str
    nombre: str | None
    rifador: str | None
    rifador_verificado: bool
    estado: str
    precio_boleto: int | None
    precio_texto: str | None
    cantidad_boletos: int | None
    valor_premio: int | None
    tipo_sorteo: str = Field(default="loteria", description="«loteria» o «gna» (número aleatorio)")
    loteria: str | None = Field(description="Con número aleatorio dice «Número aleatorio»")
    loteria_corta: str | None
    fecha_sorteo: datetime | None
    sorteo_texto: str | None
    cierre_ventas_en: datetime | None
    cierre_texto: str | None
    numero_autorizacion: str | None
    nivel_garantias: str | None = Field(default=None, description="«verificada» o «cinco_garantias»")
    sello_compacto: str | None = Field(default=None, description="«5 garantías · Res. …» o «Verificada por Clover»")
    linea: str  # «$ 80.000 · 1.000 boletos · Sorteo 15/01/2027 · Lotería de Medellín»
    rifador_id: str | None = Field(default=None, description="Código público del rifador («US-100214»)")
    es_combo: bool = Field(default=False, description="Quien gana se lleva todos los premios")
    premios: list[PremioBreve] = Field(default_factory=list, description="Los premios, si es un combo; vacía si no")
    cambio_fecha: CambioFechaPublico | None = Field(default=None, description="Solo si el sorteo pasó a otro día")


class NumeroConEstado(BaseModel):
    numero: int
    texto: str  # «0427»
    estado: str  # disponible | reservado | vendido
    estado_texto: str  # Disponible | Reservado | Vendido | Tuyo
    tuyo: bool
    reserva_id: str | None = Field(default=None, description="Mi reserva sin pagar que lo tiene apartado")


class FilaDato(BaseModel):
    rotulo: str
    valor: str


class PasoLineaTiempo(BaseModel):
    clave: str
    titulo: str
    texto: str
    estado: Literal["hecho", "actual", "pendiente"]
    progreso: dict[str, Any] | None = None
    fecha: datetime | None = Field(default=None, description="Fecha del paso (ISO), cuando la hay")
    en_curso: bool = Field(default=False, description="El paso ya empezó y sigue: «En venta» mientras se vende")


# ---- C4 · Números -------------------------------------------------------------------------------


class Conteos(BaseModel):
    emitidos: int
    disponibles: int
    reservados: int
    vendidos: int
    porcentaje_vendido: int


class Bloque(BaseModel):
    desde: int
    hasta: int
    rango: str  # «0400–0499»
    disponibles: int
    reservados: int
    vendidos: int
    texto: str  # «34 disponibles» o «Sin disponibles»


class NumerosRifa(BaseModel):
    """C4 · disponibilidad. Con `desde`, `hasta` y `tamano_bloque` los bloques bajan de nivel dentro de ese
    rango; sin ellos cubren la rifa entera (100 bloques)."""

    rifa: ResumenRifa
    ventas_abiertas: bool
    rango: str  # «0000 a 0999»
    conteos: Conteos
    disponibles_texto: str
    tamano_bloque: int  # 100 en rifas de hasta 10.000; cantidad/100 en las más grandes
    bloques: list[Bloque]
    bloque_sugerido: Bloque | None = Field(
        default=None, description="Dónde abrir: el primer bloque con números disponibles. null si no queda ninguno"
    )
    mios: list[int]  # mis números: comprados y de mis reservas activas
    max_numeros_por_compra: int
    compra_minima: int = Field(default=1, description="Boletos por compra como mínimo. 1: sin mínimo")
    compra_minima_vigente: int = Field(
        default=1, description="El mínimo que se exige ahora: 1 si quedan menos boletos que `compra_minima`"
    )
    pago_minimo: int = Field(default=0, description="Lo que cuesta la compra mínima, en pesos")
    max_rango: int  # números por consulta en /numeros/rango
    reserva_minutos: int
    desde: int | None = Field(default=None, description="Inicio del rango de los bloques")
    hasta: int | None = Field(default=None, description="Fin del rango de los bloques")


class NumerosAlAzar(BaseModel):
    """C4 · «Elegir al azar»: números libres al azar. NO los reserva: se reservan con POST …/reservas."""

    rifa_codigo: str
    cantidad: int
    numeros: list[int]
    numeros_texto: list[str]
    reservados: bool = Field(default=False, description="Siempre false: elegir al azar no aparta los números")
    mensaje: str | None = None


class ConteosEnVivo(BaseModel):
    """C2 y C4 · disponibilidad en vivo (liviana). `version` cambia cuando cambia algo de los números."""

    rifa_codigo: str
    estado: str
    ventas_abiertas: bool
    emitidos: int
    disponibles: int
    reservados: int
    vendidos: int
    porcentaje_vendido: int
    en_vivo: str | None = Field(description="«En vivo · 12 en reserva ahora»")
    disponibles_texto: str
    version: int = Field(description="Cambia cuando cambia algo (se compara por igualdad; es el ETag)")
    actualizado_en: datetime


class NumerosEnRango(BaseModel):
    """C4 · cuadrícula de un bloque (o cualquier rango de hasta `max_rango` números)."""

    desde: int
    hasta: int
    rango: str
    numeros: list["NumeroConEstado"]


class BusquedaNumero(BaseModel):
    """C4 · buscador: «0427 · Disponible» o «0427 ya se vendió. Cercanos disponibles:»."""

    numero: int
    texto: str
    estado: str
    estado_texto: str
    tuyo: bool
    reserva_id: str | None = Field(default=None, description="Mi reserva sin pagar que lo tiene apartado")
    mensaje: str
    cercanos_disponibles: list[int]
    cercanos_texto: list[str]
    bloque_desde: int  # inicio del bloque donde está, para saltar a él


# ---- C4–C6 · Reservas ---------------------------------------------------------------------------


class ReservaCreada(BaseModel):
    id: str
    estado: str
    rifa_codigo: str
    numeros: list[int]
    numeros_texto: list[str]
    cantidad: int
    precio_unitario: int
    total: int
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    total_texto: str
    expira_en: datetime
    segundos_restantes: int
    token_reserva: str | None = Field(
        default=None, description="Solo en reservas sin sesión. Se entrega una sola vez: guárdalo."
    )
    siguiente_paso: str  # «C5» sin sesión, «C6» con sesión
    creada_en: datetime | None = None


class MedioPago(BaseModel):
    clave: str
    nombre: str
    descripcion: str


class ResumenCompra(BaseModel):
    """C6 · Resumen de compra."""

    rifa: str | None
    rifador: str | None
    sorteo_texto: str | None
    loteria: str | None
    numeros: list[str]
    precio_unitario: int
    precio_texto: str
    cantidad: int
    total: int
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    total_texto: str
    titular_texto: str | None  # «El boleto queda a nombre de Laura Restrepo · C.C. terminada en 4821.»
    boton: str  # «Pagar $ 80.000»


class PagoResumido(BaseModel):
    referencia: str
    estado: str
    medio: str
    monto: int
    creado_en: datetime


class DetalleReserva(BaseModel):
    id: str
    estado: str
    vigente: bool
    rifa: ResumenRifa
    numeros: list[NumeroConEstado]
    precio_unitario: int
    cantidad: int
    total: int
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    total_texto: str
    expira_en: datetime
    segundos_restantes: int
    temporizador_texto: str  # «07:42»
    con_dueno: bool  # ya está asociada a una cuenta
    compra: ResumenCompra
    medios_pago: list[MedioPago]
    pago: PagoResumido | None
    creada_en: datetime | None = None


class ValorRecibido(BaseModel):
    valor: int
    valor_texto: str
    diferencia: int = Field(description="Lo que llegó menos lo que se pidió: negativo si faltó")
    diferencia_texto: str = Field(examples=["Faltaron $ 983"])


class DevolucionTransferencia(BaseModel):
    estado: Literal["falta_llave", "en_tramite", "devuelta"]
    valor: int
    valor_texto: str
    llave: str | None = Field(default=None, description="Tapada, como «300•••567»: a cuál se le devuelve")


class Transferencia(BaseModel):
    """Pagar con la llave Bre-B. `estado`: esperando (falta que transfiera) · buscando (ya avisó) · valor_distinto ·
    vencida · dejada (pagó de otra forma o canceló) · por_devolver · devuelta · pagada."""

    estado: Literal[
        "esperando", "buscando", "valor_distinto", "vencida", "dejada", "por_devolver", "devuelta", "pagada"
    ]
    titulo: str
    textos: list[str]
    llave: str = Field(examples=["@CLOVERPAGOS"])
    titular: str = Field(description="A nombre de quién sale en el banco")
    valor: int = Field(description="Exacto: con otro valor no se reconoce el pago", examples=[159983])
    valor_texto: str
    precio: int = Field(examples=[160000])
    aporte: int = Field(description="Lo que pone Clover: precio menos valor")
    aporte_texto: str
    moneda: str = "COP"
    qr: str | None = Field(default=None, description="Lo que dice el QR del banco, para pintarlo. null: solo la llave")
    vence_en: datetime
    segundos_restantes: int
    avisaste_en: datetime | None = Field(default=None, description="Cuándo tocó «Ya transferí»")
    se_busca_hasta: datetime
    recibido: ValorRecibido | None = None
    devolucion: DevolucionTransferencia | None = None
    puede_avisar: bool = False
    puede_pedir_devolucion: bool = False
    puede_dar_llave: bool = False


class PagoIniciado(BaseModel):
    referencia: str
    monto: int
    moneda: str = Field(default="COP", description="En qué moneda van los montos (ISO)")
    estado: str
    medio: str
    url_pasarela: str = Field(
        description="Vacía si se pagó con `cobro` (se espera el resultado) o con la llave Bre-B (ver `transferencia`)"
    )
    resumen: ResumenCompra
    transferencia: Transferencia | None = Field(default=None, description="Solo con `medio: bre_b`")


class BancoPse(BaseModel):
    codigo: str
    nombre: str


class CodigoPago(BaseModel):
    codigo: str = Field(pattern=r"^\d{6}$", description="El que llegó por mensaje de texto", examples=["123456"])


class FormularioPago(BaseModel):
    """Si el pago se hace en las pantallas de la app, y lo que ellas necesitan."""

    dentro: bool = Field(description="false: se paga en la página de la pasarela (`url_pasarela`)")
    pasarela: str | None = None
    terminos_url: str | None = None
    datos_url: str | None = None
    llave_publica: str | None = Field(default=None, description="Tarjeta: con ella la app le pide el código")
    tarjetas_url: str | None = Field(default=None, description="Tarjeta: a dónde la manda la app")
    bancos: list[BancoPse] = Field(default_factory=list)
    documento: str | None = Field(default=None, description="Daviplata: «C.C. *4821», la cédula que paga")


# ---- C7 · Boleto (talón) ------------------------------------------------------------------------


class Talon(BaseModel):
    id: str
    rifa_codigo: str
    rifa: str | None
    etiqueta: str  # «BOLETO DIGITAL»
    datos: list[FilaDato]  # SORTEO, LOTERÍA, VALOR, TITULAR
    linea_responsable: str
    numero: int
    numero_texto: str
    codigo_verificacion: str
    qr_contenido: str
    estado: str
    codigo_corto: str | None = Field(
        default=None, description="El mismo código (se conserva para las apps que ya lo leen)"
    )
    comprado_en: datetime | None = None
    valor: int | None = Field(default=None, description="Valor pagado por el boleto, en pesos")
    titular: str | None = Field(default=None, description="«Laura R.»")
    es_combo: bool = Field(default=False, description="Quien gana se lleva todos los premios")
    premios: list[PremioBreve] = Field(default_factory=list, description="Los premios, si es un combo; vacía si no")


class ConfirmacionCompra(BaseModel):
    titulo: str
    texto: str
    pie: str


class ResultadoCompra(BaseModel):
    """C7 (pagada), C8 (pago fallido o reserva vencida) o «Estamos confirmando tu pago»."""

    tipo: Literal[
        "boletos_emitidos",
        "confirmando_pago",
        "reserva_activa",
        "pago_fallido",
        "reserva_vencida",
        "reserva_cancelada",
    ]
    reserva_id: str
    rifa_codigo: str
    titulo: str
    textos: list[str]
    confirmacion: ConfirmacionCompra | None = None
    boletos: list[Talon] = Field(default_factory=list)
    numeros: list[NumeroConEstado] = Field(default_factory=list)
    aviso_numeros: str | None = None
    referencia_intento: str | None = None
    referencia_texto: str | None = None
    url_banco: str | None = Field(
        default=None, description="PSE y Bancolombia: la página del banco donde se aprueba el pago"
    )
    transferencia: Transferencia | None = Field(default=None, description="Si se está pagando con la llave Bre-B")
    pide_codigo: bool = Field(
        default=False, description="Daviplata: falta el código del mensaje (`POST /reservas/{id}/pagos/codigo`)"
    )
    hubo_cobro: bool = False
    cobro_texto: str | None = None
    reclamo: str | None = None
    accion: str | None = None


# ---- C9 · Mis boletos ---------------------------------------------------------------------------


class BoletoCompacto(BaseModel):
    id: str
    numero: int
    numero_texto: str
    ganador: bool
    codigo_verificacion: str | None = None
    codigo_corto: str | None = None
    comprado_en: datetime | None = None
    precio_pagado: int | None = None
    titular: str | None = None
    estado: str | None = None  # vigente | ganador | no_ganador


class Progreso(BaseModel):
    vendidos: int
    emitidos: int
    porcentaje: int
    texto: str


class GrupoBoletos(BaseModel):
    seccion: Literal["requiere_accion", "proximos", "realizados"]
    rifa: ResumenRifa
    estado: Literal["en_venta", "sorteo_pendiente", "ganador", "no_ganador", "otro"]
    estado_texto: str
    sorteo_texto: str | None
    segundos_para_sorteo: int | None
    cuenta_regresiva: str | None
    progreso: Progreso | None
    resultado_texto: str | None
    boletos: list[BoletoCompacto]
    accion: str | None


class MisBoletos(Pagina[GrupoBoletos]):
    """Paginación uniforme (un item por rifa, ya ordenados por sección) más el resumen de C9."""

    resumen: str  # «4 rifas · 4 boletos»
    filtro: str
    vacio: bool
    mensaje_filtro: str | None


# ---- C10 · Detalle de boleto --------------------------------------------------------------------


class EstadoBoleto(BaseModel):
    clave: str
    texto: str
    cuenta_regresiva: str | None
    segundos_para_sorteo: int | None
    sorteo_texto: str | None
    resultado_texto: str | None


class DetalleBoleto(BaseModel):
    talon: Talon
    estado: EstadoBoleto
    tus_numeros: list[NumeroConEstado]
    datos_compra: list[FilaDato]  # Titular, Comprado el, Pagaste
    titular_texto: str  # «Laura Restrepo · C.C. terminada en 4821»
    como_se_elige: list[str]
    cifras: int
    linea_tiempo: list[PasoLineaTiempo]
    datos_rifa: list[FilaDato]
    rifador_verificado: bool
    nivel_garantias: str | None = Field(default=None, description="«verificada» o «cinco_garantias»")
    sello: dict[str, Any]
    acciones: list[str]
    ayuda_verificar: str
    comprado_en: datetime | None = None
    valor: int | None = None
    rifador_id: str | None = None


# ---- C15 · Verificador público ------------------------------------------------------------------


class ResultadoSorteoPublico(BaseModel):
    numero_premio_mayor: str | None
    serie: str | None
    numero_ganador: int | None
    numero_ganador_texto: str | None
    confirmado_en: datetime | None


class Verificacion(BaseModel):
    resultado: Literal["valido", "anulado"]
    titulo: str  # «Boleto válido» o «Boleto anulado»
    codigo: str
    consultado_en: datetime
    consultado_texto: str
    rifa: str | None
    numero: int
    numero_texto: str
    titular: str | None  # solo «Laura R.»; nunca en anulados
    estado_boleto: str
    estado_boleto_texto: str
    estado_rifa: str
    estado_rifa_texto: str
    sorteo_texto: str | None
    rifador: str | None
    rifador_verificado: bool
    autorizacion: str | None = Field(description="null en «verificada»: nunca un número de relleno")
    nivel_garantias: str | None = Field(default=None, description="«verificada» o «cinco_garantias»")
    sello: dict[str, Any]
    historial: list[PasoLineaTiempo]
    anulado_en: datetime | None = None
    anulado_texto: str | None = None
    motivo_anulacion: str | None = None
    texto: str | None = None
    # Segunda ronda (aditivos): datos para la app sin leer textos.
    codigo_corto: str | None = Field(
        default=None, description="El mismo código (se conserva para las apps que ya lo leen)"
    )
    rifa_codigo: str | None = None
    es_combo: bool = Field(default=False, description="Quien gana se lleva todos los premios")
    premios: list[PremioBreve] = Field(default_factory=list, description="Los premios, si es un combo; vacía si no")
    cantidad_boletos: int | None = None
    vendidos: int | None = None
    cierre_ventas_en: datetime | None = None
    fecha_sorteo: datetime | None = None
    tipo_sorteo: str = Field(default="loteria", description="«loteria» o «gna» (número aleatorio)")
    loteria: str | None = None
    regla: str | None = Field(default=None, description="«las 3 últimas cifras del número del premio mayor»")
    cifras: int | None = Field(default=None, description="Cifras que cuentan para ganar")
    ancho_numero: int | None = Field(default=None, description="Cifras con que se muestra el número (0427 → 4)")
    usa_serie: bool | None = None
    resultado_sorteo: ResultadoSorteoPublico | None = Field(
        default=None, description="Resultado confirmado (`resultado` ya es «valido» o «anulado»)"
    )
    comprado_en: datetime | None = None
    rifador_id: str | None = None
