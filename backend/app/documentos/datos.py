"""Lo que un documento necesita saber, sin depender de la base: cada módulo arma estos datos y pide el PDF."""

from dataclasses import dataclass, field
from datetime import date, datetime

from app.core import reloj
from app.core.dinero import formato_pesos

SIN_AUTORIZACION = "Esta rifa no tiene todavía autorización de operador."
WEB = "goclover.app"


def pesos(v: int | None, moneda: str | None = None) -> str:
    return "—" if v is None else formato_pesos(v, moneda)


def miles(v: int) -> str:
    return f"{v:,}".replace(",", ".")


def porcentaje(v: float) -> str:
    return f"{v:.2f}".rstrip("0").rstrip(".").replace(".", ",") + " %"


def _local(v: datetime) -> datetime:
    return v.astimezone(reloj.ZONA_NEGOCIO) if v.tzinfo else v


def fecha(v: date | datetime | None) -> str:
    if v is None:
        return "—"
    return (_local(v) if isinstance(v, datetime) else v).strftime("%d/%m/%Y")


def fecha_hora(v: datetime | None, segundos: bool = False) -> str:
    return "—" if v is None else _local(v).strftime("%d/%m/%Y · %H:%M:%S" if segundos else "%d/%m/%Y · %H:%M")


@dataclass
class Premio:
    nombre: str
    valor: int
    detalle: str = ""


@dataclass
class Rifa:
    codigo: str
    nombre: str
    rifador: str
    nit: str
    domicilio: str
    precio: int
    boletos: int
    premios: list[Premio]
    sorteo: datetime
    cierre: datetime
    cifras: int
    loteria: str | None = None  # None: número aleatorio
    autorizacion: str | None = None
    autorizacion_fecha: date | None = None
    autorizacion_de_muestra: bool = False  # la dio el operador simulado: el papel lo dice
    moneda: str = "COP"
    lugar: str = "Todo el país"
    autoriza: str | None = None  # a quién le corresponde autorizarla; nunca en una «verificada»
    representante: str = ""
    respaldo: str | None = None
    enlace: str = ""
    compra_minima: int | None = None
    entrega_dias: int = 30
    publicada: date | None = None
    rotulo_documento: str = "NIT"  # «C.C.» si quien rifa es una persona
    regla: str | None = None  # cómo sale el ganador, si no son solo las últimas cifras del número

    @property
    def valor_premio(self) -> int:
        return sum(p.valor for p in self.premios)

    @property
    def emitido(self) -> int:
        return self.precio * self.boletos

    @property
    def nivel(self) -> str:
        return "5 garantías" if self.autorizacion else "Verificada por Clover"

    @property
    def autorizacion_texto(self) -> str:
        if not self.autorizacion:
            return SIN_AUTORIZACION
        t = self.autorizacion + (f" · {fecha(self.autorizacion_fecha)}" if self.autorizacion_fecha else "")
        return f"{t} (de muestra, sin validez)" if self.autorizacion_de_muestra else t

    @property
    def identificacion(self) -> str:
        return f"{self.rotulo_documento} {self.nit}"

    @property
    def como_sale(self) -> str:
        if self.regla:
            return self.regla
        if self.loteria:
            return f"Cuentan las {self.cifras} últimas cifras del premio mayor de la {self.loteria}."
        return f"Un número al azar, pedido a un servicio externo. Cuentan sus {self.cifras} últimas cifras."

    @property
    def vence(self) -> date:
        s = _local(self.sorteo).date()
        try:
            return s.replace(year=s.year + 1)
        except ValueError:  # 29 de febrero
            return s.replace(year=s.year + 1, day=28)


@dataclass
class Boleto:
    numero: str
    codigo: str
    titular: str
    documento: str
    valor: int
    comprado: datetime
    medio: str
    referencia: str
    lugar: str
    huella: str
    estado: str = "Pagado"
    sellado: datetime | None = None
    bloque: int | None = None
    transaccion: str | None = None


@dataclass
class Paso:
    titulo: str
    detalle: str = ""
    hecho: bool = True


@dataclass
class Entrega:
    acta: str
    premio: str
    serial: str
    recibe: str
    recibe_documento: str
    entrega: str
    entrega_documento: str
    cuando: datetime | None  # None: todavía no hay acta (solo en la declaración para firmar)
    lugar: str
    boleto: str
    fotos: list[tuple[str, str | None]] = field(default_factory=list)
    declaracion_hasta: date | None = None
