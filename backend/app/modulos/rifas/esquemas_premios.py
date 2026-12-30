"""Esquemas de los premios de una rifa y de los combos (rifador, panel y compradores)."""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.modulos.rifadores.esquemas import LecturaPapel

TIPO_PREMIO = Literal["vivienda", "vehiculo", "articulo"]
ESTADO_PREMIO = Literal["por_revisar", "aprobado", "devuelto"]
QUIEN_PAGA = Literal["rifador", "ganador"]


# ---- Entradas -----------------------------------------------------------------------------------------------


class ModoPremioEntrada(BaseModel):
    """Paso 1 · «Un solo premio» o «Un combo: de 2 a 5 premios para una sola persona»."""

    es_combo: bool


class DatosPremioEntrada(BaseModel):
    """Lo propio de cada tipo de premio. Lo que no aplica se deja vacío."""

    model_config = ConfigDict(extra="forbid")

    # Vivienda
    area_m2: int | None = Field(default=None, gt=0, le=1_000_000)
    habitaciones: int | None = Field(default=None, ge=0, le=50)
    barrio: str | None = Field(default=None, max_length=80)
    ciudad: str | None = Field(default=None, max_length=80)
    matricula_inmobiliaria: str | None = Field(default=None, max_length=30, description="No la ven los compradores")
    sin_deudas: bool | None = Field(default=None, description="«No tiene hipoteca, embargos ni deudas»")
    sin_administracion: bool | None = Field(default=None, description="No paga administración: solo pide el predial")
    # Carros, motos y lo demás
    color: str | None = Field(default=None, max_length=30)
    nuevo: bool | None = Field(default=None, description="Los premios son nuevos: false no se acepta")
    incluye: list[Literal["matricula", "soat", "impuesto_rodamiento"]] | None = Field(default=None, max_length=3)


class PremioPlanEntrada(BaseModel):
    """Un premio del combo. Con `?parcial=true` se guarda lo que llegue."""

    nombre: str | None = Field(default=None, max_length=60, examples=["Renault Kwid 2027"])
    categoria: str | None = Field(default=None, max_length=60, examples=["Carros"])
    descripcion: str | None = Field(default=None, max_length=600)
    valor: int | None = Field(default=None, description="En pesos", examples=[62_000_000])
    datos: DatosPremioEntrada | None = None
    fotos: list[str] | None = Field(default=None, max_length=8, description="Referencias de 3 a 8 fotos")


class OrdenPremiosEntrada(BaseModel):
    """El orden de los premios. El primero es la portada."""

    premios: list[str] = Field(min_length=1, max_length=10, description="Los `id` de todos los premios, en orden")


class GastosEntrada(BaseModel):
    quien_paga: QUIEN_PAGA


class EvidenciaPremioEntrada(BaseModel):
    """Un papel de un premio. `datos` según el tipo: factura (a_nombre_de, valor, fecha, numero_factura), serial (vin
    de 17 caracteres en carros y motos; serial o imei en lo demás), tradicion (fecha, a_nombre_de, sin_limitaciones),
    avaluo (fecha, valor, registro_avaluador) y paz_y_salvo (cubre: administracion, predial; vigente_hasta)."""

    tipo: Literal["factura", "serial", "propiedad", "tradicion", "avaluo", "paz_y_salvo"]
    archivo_ref: str = Field(min_length=1, max_length=160)
    datos: dict[str, Any] = Field(default_factory=dict)


class DevolverPremiosEntrada(BaseModel):
    """A4 · «Devolver un premio»: el rifador corrige solo esos. Motivos de la lista `devolver_rifa`."""

    premios: list[str] = Field(min_length=1, max_length=10, description="Los `id` de los premios que se devuelven")
    motivos: list[str] = Field(min_length=1, max_length=10, examples=[["avaluo_vencido"]])
    motivo_detalle: str = Field(max_length=2000, description="El mensaje para el rifador")


class ComprobacionPremioEntrada(BaseModel):
    clave: str = Field(max_length=40, examples=["premio_valor:2"])
    confirmado: bool = False
    nota: str | None = Field(default=None, max_length=500)


class AprobarPremioEntrada(BaseModel):
    comprobaciones: list[ComprobacionPremioEntrada] | None = Field(
        default=None, max_length=20, description="Obligatorias en una rifa «verificada»: las de ese premio"
    )
    explicacion: str | None = Field(
        default=None, max_length=500, description="Obligatoria (20 caracteres) si la revisión automática lo frenó"
    )


class AceptarPapelEntrada(BaseModel):
    """A4 · Aceptar un papel que no cumple su regla. Queda a nombre de quien lo pide y otra persona lo confirma.
    Motivos de la lista `aceptar_papel_premio`."""

    regla: str = Field(max_length=40, examples=["avaluo_vigente"])
    motivo_codigo: str | None = Field(default=None, max_length=48, examples=["vencido_hace_poco"])
    motivo_detalle: str | None = Field(default=None, max_length=2000, description="«Explica por qué»")


# ---- Salidas ------------------------------------------------------------------------------------------------


class PremioBreve(BaseModel):
    """Un premio en una lista: ficha, tarjeta, boleto, pago y resultado."""

    id: str
    orden: int = Field(description="1 es la portada")
    nombre: str | None
    detalle: str | None = Field(description="«48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT»")
    categoria: str | None
    categoria_codigo: str | None
    valor: int | None
    valor_texto: str | None
    portada_url: str | None = Field(default=None, description="Ruta de su primera foto; null si no tiene")


class PremioPublico(PremioBreve):
    """Un premio para quien compra."""

    tipo: TIPO_PREMIO
    descripcion: str | None
    datos: dict[str, Any] = Field(description="Área, habitaciones, barrio, ciudad, color y qué incluye")
    fotos: list[str]
    portada: str | None
    fotos_url: list[str] = Field(default_factory=list, description="Ruta de cada foto, en el orden de `fotos`")
    revisado: bool
    papeles_revisados: list[str]
    entrega_dias: int
    entrega_texto: str


class ReglaPremio(BaseModel):
    clave: str
    papel: str | None = Field(description="Tipo de evidencia de la que sale")
    regla: str
    dato: str
    cumple: bool
    aceptada: bool = Field(description="No cumplía y se aceptó con doble aprobación")
    aceptable: bool = Field(description="Se puede pedir que se acepte aunque no cumpla")
    por_confirmar: bool = Field(default=False, description="No se alcanzó a leer: lo confirma una persona")


class LecturaFactura(BaseModel):
    """Lo que dice la factura. `revisiones`: comprador, valor, producto y serial frente a lo que escribiste."""

    numero: str | None
    fecha: date | None
    vendedor: str | None
    vendedor_nit: str | None
    total: int | None
    serial: str | None = Field(description="El que trae la factura, para no copiarlo a mano. null si no es claro")
    motor: str | None
    enlace_dian: str | None = Field(description="Para comprobarla en la página de la DIAN, con su CUFE")
    revisiones: list[LecturaPapel]
    motivo: str | None = Field(default=None, description="Por qué no se pudo leer; null si se leyó")


class PapelPremio(BaseModel):
    """Un documento del premio."""

    tipo: str
    nombre: str
    listo: bool
    id: str | None
    archivo_ref: str | None
    datos: dict[str, Any]
    lectura: LecturaFactura | None = Field(default=None, description="Solo en la factura. null: nadie la ha leído")
    subido_en: datetime | None


class PremioPlan(PremioBreve):
    """Un premio con todo lo suyo: datos, papeles, reglas y revisión."""

    tipo: TIPO_PREMIO
    descripcion: str | None
    datos: dict[str, Any]
    fotos: list[str]
    portada: str | None
    papeles: list[PapelPremio]
    papeles_texto: str = Field(description="«Listo», «Falta el paz y salvo» o «2 de 3»")
    listo: bool = Field(description="Nada de este premio impide enviar la rifa")
    estado: ESTADO_PREMIO
    estado_texto: str
    revisado_en: datetime | None
    motivos: list[str]
    observacion: str | None = Field(description="Qué debe corregir el rifador en este premio")
    puede_editar: bool
    chequeo: list[ReglaPremio]
    cumple: bool = Field(description="Todas sus reglas cumplen o se aceptaron")
    plazo_dias: int = Field(description="Días para entregarlo desde que se verifica a quien ganó")


class GastoFila(BaseModel):
    clave: Literal["impuesto", "escritura", "traspasos"]
    titulo: str
    detalle: str
    monto: int | None


class GastosSalida(BaseModel):
    quien_paga: QUIEN_PAGA | None
    impuesto_pb: int
    impuesto: int
    filas: list[GastoFila]
    texto: str | None = Field(
        description="«Los paga el rifador: escritura, registro, traspasos e impuesto del premio.»"
    )
    nota: str


class ArregloSalida(BaseModel):
    clave: Literal["bajar_precio", "agregar_premio", "menos_boletos"]
    texto: str
    valor: int


class PlanPremios(BaseModel):
    """Los premios de la rifa. En una de un solo premio, `premios` trae ese."""

    es_combo: bool
    nombre: str | None
    nombre_automatico: bool
    minimo: int
    maximo: int
    cuantos: int
    suma: int
    suma_texto: str | None = Field(description="«3 premios por $ 220.000.000»")
    listos_texto: str = Field(description="«2 de 3 premios con todo listo»")
    cumplen_texto: str = Field(description="«2 de 3 cumplen»")
    premios: list[PremioPlan]
    gastos: GastosSalida
    arreglos: list[ArregloSalida] = Field(description="Qué cambiar si los premios no llegan al mínimo")
    entrega_texto: str | None


class RevisionPremioSalida(BaseModel):
    """Resultado de aprobar o devolver premios."""

    codigo: str
    estado: str
    mensaje: str
    plan_premios: PlanPremios


class CambioFechaPublico(BaseModel):
    """El sorteo pasó a otro día: la fecha que decía y por qué cambió."""

    antes: datetime
    motivo: str
    enlace: str | None = Field(description="El aviso de la lotería, si lo hay")
