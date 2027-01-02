"""La pasarela de pagos vista desde Clover: qué se le puede pedir, sin decir quién es.

    activas() -> [Pasarela]       las de `CLOVER_PASARELA`, separadas por comas: se reparten los pagos nuevos.
                                  «mercadopago:3,wompi:1»: de cada cuatro, tres; sin número vale 1
    para_cobrar(medio, menos)     una de las activas que acepte ese medio, al azar; 503 mientras no haya una real
    en_turno(medio, menos)        todas las que sirven, en el orden en que les tocó. `reparto`: cuánto le toca a cada
                                  una en ese medio, si Finanzas lo cambió; si no, lo de `CLOVER_PASARELA`
    de(nombre) -> Pasarela        la que cobró un pago (`pagos.pasarela`), aunque ya no esté entre las activas
    leer_aviso(cuerpo, cabeceras) quién mandó un aviso y qué dice: todas usan la misma dirección

Cada pago queda con la pasarela que lo abrió: solo ella lo aprueba, lo devuelve y responde sus contracargos.

Agregar una: escribir una clase con lo que pide `Pasarela`, ponerla en `PROVEEDORES` y darle su banco de pruebas en
`tests/proveedores/` (sin él, la suite falla). En `DIRECTAS` van las que no son un tercero que cobra por Clover (la
llave Bre-B): no se reparten ni mandan avisos, pero sus pagos también tienen reporte y devoluciones. Lo que diga entra
siempre por `pagos.servicio` o por
`dinero_entrega.avisos`, nunca se aplica aquí.

Se paga de dos maneras: en la página de la pasarela (`crear_cobro`) o en las pantallas de Clover (`formulario` y
`cobrar`), si ella lo permite. Clover nunca ve datos de tarjeta: el teléfono se los da a la pasarela y aquí solo llega
el código de un solo uso con que ella responde.
"""

import hashlib
import re
import secrets
from collections.abc import Callable, Collection, Iterator, Mapping
from dataclasses import dataclass, field, replace
from datetime import datetime
from typing import Any, ClassVar, Protocol

import structlog
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover
from app.core.externos import Aviso, FirmaInvalida, OrdenRechazada, elegir, leer_firmado
from app.core.seguridad import codigo_alfanumerico

MONEDA = "COP"  # la única en que se cobra hoy

log = structlog.get_logger("clover.pagos")


@dataclass(frozen=True)
class Cobro:
    referencia: str  # la nuestra (PG-…): repetirla no abre otro cobro
    monto: int  # pesos enteros
    medio: str
    descripcion: str
    moneda: str = MONEDA
    vence: datetime | None = None  # después ya no se puede pagar: los números quedan libres
    volver_a: str | None = None  # a dónde manda a la persona cuando termina


@dataclass(frozen=True)
class CobroAbierto:
    url: str  # donde la persona paga
    referencia_pasarela: str | None = None


@dataclass(frozen=True)
class Direccion:
    """Por partes, como la piden algunas pasarelas. Lo que no se sepa queda vacío: nunca se inventa."""

    calle: str = ""
    numero: str = ""
    barrio: str = ""
    ciudad: str = ""
    departamento: str = ""
    codigo_postal: str = ""


@dataclass(frozen=True)
class Pagador:
    nombre: str
    correo: str | None
    celular: str | None  # +573000000000
    tipo_documento: str | None
    documento: str | None = field(default=None, repr=False)
    nombres: str = ""
    apellidos: str = ""
    direccion: Direccion | None = field(default=None, repr=False)


@dataclass(frozen=True)
class Formulario:
    """Lo que necesitan las pantallas de Clover para cobrar con esa pasarela sin salir de ellas."""

    terminos_url: str  # lo que la persona acepta al pagar, en el sitio de la pasarela
    datos_url: str
    llave_publica: str | None = None  # con ella el teléfono cambia la tarjeta por un código
    tarjetas_url: str | None = None
    bancos: list[dict[str, str]] = field(default_factory=list)  # {codigo, nombre}
    documento: str | None = None  # «C.C. *4821»: la de quien paga, si la pasarela cobra con ella


@dataclass(frozen=True)
class DatosDeCobro:
    """Lo que la persona puso en la pantalla de pago. No se guarda ni se escribe en los registros."""

    token: str | None = field(default=None, repr=False)  # la tarjeta, ya cambiada por un código de un solo uso
    cuotas: int = 1
    celular: str | None = field(default=None, repr=False)  # 3001234567
    banco: str | None = None
    persona: str = "natural"  # natural | juridica
    ip: str | None = field(default=None, repr=False)  # desde dónde paga


# Se aprueban con un código que la pasarela manda por mensaje de texto y la persona escribe en Clover (`codigo.py`).
CON_CODIGO = frozenset({"daviplata"})


@dataclass(frozen=True)
class RespuestaCodigo:
    """Qué hizo la pasarela con el código. Si el pago pasó o no, se le pregunta después."""

    recibido: bool  # False: ese código no es, y el pago lo sigue esperando
    agotado: bool = False  # ya no recibe más intentos con ese código: hay que pedir otro
    quedan: int | None = None  # intentos, si lo dice


class CobroDesconocido(LookupError):
    """La pasarela respondió, y no tiene ningún cobro con esa referencia."""


class NoSeCobro(Exception):
    """Falló antes de pedir el cobro: es seguro que no se cobró."""


@dataclass(frozen=True)
class EstadoCobro:
    resultado: str  # pendiente | aprobado | rechazado
    monto: int | None = None  # pesos que de verdad cobró; obligatorio si está aprobado
    moneda: str = MONEDA
    referencia_pasarela: str | None = None
    motivo: str | None = None
    url: str | None = None  # la página del banco, si la persona tiene que pasar por ella


@dataclass(frozen=True)
class OrdenDevolucion:
    referencia: str  # la nuestra (DV-…)
    pago_referencia: str | None
    valor: int
    pago_referencia_pasarela: str | None = None


@dataclass(frozen=True)
class LineaReporte:
    tipo: str  # cobro | devolucion | contracargo
    referencia_pago: str  # la nuestra
    referencia_pasarela: str
    monto: int
    ocurrido_en: datetime
    costo: int | None = None  # lo que cobró la pasarela por este movimiento, si lo dice
    moneda: str = MONEDA


@dataclass(frozen=True)
class RespuestaContracargo:
    referencia_contracargo: str  # la de la pasarela
    pago_referencia: str
    pago_referencia_pasarela: str | None
    valor: int
    evidencias: list[dict[str, Any]] = field(default_factory=list)  # {codigo, titulo, detalle}


class Pasarela(Protocol):
    nombre: str
    real: bool  # False: no mueve dinero ni le avisa a nadie
    medios: frozenset[str] | None  # los de `MedioPago` que sabe cobrar; None: todos

    def exigir_listo(self) -> None:
        """Lanza 503 si no hay pasarela. Se pregunta antes de crear un pago o de aprobar una devolución."""

    def crear_cobro(self, cobro: Cobro) -> CobroAbierto:
        """Abre la página de pago. Con una `referencia` que ya conoce, devuelve la misma. Lanza `OrdenRechazada` si no
        acepta el cobro."""

    def formulario(self, medio: str, pagador: Pagador) -> Formulario | None:
        """Lo que se necesita para cobrarle a esa persona en las pantallas de Clover. None: se paga en su página."""

    def cobrar(self, cobro: Cobro, datos: DatosDeCobro, pagador: Pagador) -> EstadoCobro:
        """Cobra con lo que la persona puso en la pantalla de Clover. `OrdenRechazada` si no acepta el cobro y
        `NoSeCobro` si no alcanzó a pedirse; cualquier otro error deja en duda si cobró."""

    # Solo las que cobran medios de `CON_CODIGO`. `llave`: la que devolvió el último `otro_codigo`.

    def revisar_codigo(
        self, referencia: str, referencia_pasarela: str | None, codigo: str, llave: str | None
    ) -> RespuestaCodigo:
        """Le entrega el código que escribió la persona. Cualquier error deja en duda si lo recibió."""

    def otro_codigo(self, referencia: str, referencia_pasarela: str | None, llave: str | None) -> str | None:
        """Manda otro y devuelve la llave para entregarlo. None: ya no manda más para ese cobro."""

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        """Cómo va un cobro, con nuestra referencia y la suya si ya la dio. Lanza si no se pudo preguntar, y
        `CobroDesconocido` si respondió que no lo tiene."""

    def devolver(self, orden: OrdenDevolucion) -> str:
        """Pide devolver al mismo medio de pago. El resultado llega luego por aviso. Con una `referencia` que ya
        recibió, no devuelve de nuevo. Lanza `OrdenRechazada` solo si es seguro que no lo hará."""

    # Solo las que no avisan cómo terminó una devolución.

    def consultar_devolucion(self, orden: OrdenDevolucion, suya: str) -> str:
        """hecha | fallida | pendiente. `suya`: lo que respondió `devolver`."""

    def leer_aviso(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
        """Comprueba la firma y traduce. Le pueden llegar avisos de otra pasarela: PRIMERO la firma, y si no es suya,
        `FirmaInvalida`. `AvisoIlegible` es solo para los suyos. Lo que a Clover no le sirve es `ignorado`, para que la
        pasarela no lo repita. En `datos`:
        pago:                 referencia, resultado (aprobado | rechazado), monto, moneda, referencia_pasarela, motivo
        devolucion:           referencia, resultado (hecha | fallida), motivo
        contracargo:          referencia_contracargo, pago_referencia, monto, motivo, numero
        contracargo_resuelto: referencia_contracargo, resultado (ganado | perdido)"""

    def leer_reporte(self, db: Session, desde: datetime | None, hasta: datetime) -> list[LineaReporte]:
        """Todo lo que movió en ese lapso. Lanza si el reporte no está listo. `db` solo la usa la simulada."""

    def responder_contracargo(self, respuesta: RespuestaContracargo) -> str:
        """Entrega la evidencia y devuelve su referencia. Repetirla no la entrega dos veces."""


class PasarelaSimulada:
    """Local y ensayo. No sabe nada de un pago hasta que alguien decide su resultado (o una prueba lo pone aquí)."""

    nombre = "simulada"
    real = False
    medios = None
    estados: ClassVar[dict[str, EstadoCobro]] = {}

    def formulario(self, medio: str, pagador: Pagador) -> Formulario | None:
        return None  # la app ya tiene el suyo de muestra: el resultado lo decide quien paga

    def cobrar(self, cobro: Cobro, datos: DatosDeCobro, pagador: Pagador) -> EstadoCobro:
        raise OrdenRechazada("La pasarela simulada no cobra.")

    def exigir_listo(self) -> None:
        return None

    def crear_cobro(self, cobro: Cobro) -> CobroAbierto:
        return CobroAbierto(f"/ensayo/pasarela/{cobro.referencia}")  # no pide datos de tarjeta

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        return self.estados.get(referencia, EstadoCobro("pendiente"))

    def devolver(self, orden: OrdenDevolucion) -> str:
        return f"DEV-SIM-{codigo_alfanumerico(10)}"

    def leer_aviso(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
        firma = cabeceras.get("x-firma-pasarela") or cabeceras.get("x-firma")
        datos = leer_firmado(cuerpo, firma, obtener_settings().pasarela_secreto)
        return Aviso(datos["evento_id"], str(datos.get("tipo") or "pago"), datos)

    def leer_reporte(self, db: Session, desde: datetime | None, hasta: datetime) -> list[LineaReporte]:
        """Lo arma con lo que Clover ya sabe: los pagos de boletos aprobados y los contracargos del lapso."""
        from app.modulos.dinero_entrega.devoluciones import cobrado_de
        from app.modulos.dinero_entrega.modelos import Contracargo
        from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago

        def del_lapso(cuando: Any) -> list[Any]:
            return [cuando < hasta, *([cuando >= desde] if desde else [])]

        cobrados = select(Pago).where(
            Pago.pasarela == self.nombre,
            Pago.tipo == TipoPago.COMPRA_BOLETOS,
            Pago.estado.in_([EstadoPago.APROBADO, EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO]),
            *del_lapso(Pago.resuelto_en),
        )
        lineas = [
            LineaReporte(
                "cobro",
                p.referencia,
                p.referencia_pasarela or f"SIM-{p.referencia}",
                cobrado_de(p),
                p.resuelto_en or hasta,
            )
            for p in db.scalars(cobrados)
        ]
        suyos = (Pago.id == Contracargo.pago_id) & (Pago.pasarela == self.nombre)
        reclamos = select(Contracargo, Pago.referencia).join(Pago, suyos)
        for cc, pago in db.execute(reclamos.where(*del_lapso(Contracargo.recibido_en))):
            lineas.append(LineaReporte("contracargo", pago, cc.referencia_contracargo, cc.valor, cc.recibido_en))
        return lineas

    def responder_contracargo(self, respuesta: RespuestaContracargo) -> str:
        return f"CC-SIM-{codigo_alfanumerico(10)}"


class PasarelaNoConfigurada:
    nombre = "no_configurada"
    real = False
    medios = None

    def exigir_listo(self) -> None:
        raise ErrorClover("PASARELA_NO_CONFIGURADA", "Todavía no hay pasarela de pagos real configurada.", 503)

    def _no_hay(self, *_: Any, **__: Any) -> Any:
        self.exigir_listo()

    def formulario(self, medio: str, pagador: Pagador) -> Formulario | None:
        return None

    crear_cobro = cobrar = consultar_pago = devolver = leer_aviso = leer_reporte = responder_contracargo = _no_hay


def _wompi() -> Pasarela:
    from app.modulos.pagos.wompi import PasarelaWompi

    return PasarelaWompi()


def _mercadopago() -> Pasarela:
    from app.modulos.pagos.mercadopago import PasarelaMercadoPago

    return PasarelaMercadoPago()


PROVEEDORES: dict[str, Callable[[], Pasarela]] = {
    "simulada": PasarelaSimulada,
    "wompi": _wompi,
    "mercadopago": _mercadopago,
}


def pesos(configuradas: str) -> dict[str, int]:
    """Cada una y cuánto le toca. Un número que no va de 1 a 99 no se adivina: queda como un nombre que no existe."""
    salida: dict[str, int] = {}
    for parte in configuradas.split(","):
        nombre, _, peso = (x.strip().lower() for x in parte.partition(":"))
        vale = ":" not in parte or re.fullmatch(r"[1-9]\d?", peso)
        if parte.strip():
            salida.setdefault(nombre if vale else parte.strip().lower(), int(peso) if vale and peso else 1)
    return salida


def nombres(configuradas: str) -> list[str]:
    return list(pesos(configuradas))


def activas() -> list[Pasarela]:
    """Vacía si ninguna sirve. Una mal escrita, o la simulada en producción, no cuenta."""
    todas = [de(nombre) for nombre in nombres(obtener_settings().pasarela)]
    return [p for p in todas if not isinstance(p, PasarelaNoConfigurada)]


def se_paga_afuera() -> bool:
    """La persona paga en la página de la pasarela, no en el formulario de Clover (que solo sirve con la simulada)."""
    return any(p.real for p in activas())


def exigir_alguna() -> list[Pasarela]:
    listas = activas()
    if not listas:
        PasarelaNoConfigurada().exigir_listo()
    return listas


def medios_que_se_cobran(medios: list[str]) -> list[str]:
    """De esos medios, los que alguna activa sabe cobrar. Sin ninguna activa los deja todos: al pagar se dice por qué
    no se puede."""
    listas = activas()
    return [m for m in medios if not listas or any(p.medios is None or m in p.medios for p in listas)]


_al_azar = secrets.choice


def para_cobrar(medio: str, menos: Collection[str] = (), reparto: Mapping[str, int] | None = None) -> Pasarela:
    """La primera en turno."""
    return next(en_turno(medio, menos, reparto))


def en_turno(medio: str, menos: Collection[str] = (), reparto: Mapping[str, int] | None = None) -> Iterator[Pasarela]:
    """Las activas que aceptan ese medio, al azar según su peso. `menos`: las que acaban de fallarle a esa persona, de
    últimas. La que no esté lista le deja el turno a la siguiente; si no hay ninguna, lanza por qué."""
    sirven = [p for p in exigir_alguna() if p.medios is None or medio in p.medios]
    if not sirven:
        raise Conflicto("MEDIO_SIN_PASARELA", "Ese medio de pago no está disponible por ahora. Elige otro.")
    peso = pesos(obtener_settings().pasarela)
    if reparto and any(reparto.get(p.nombre, 0) > 0 for p in sirven):
        # En cero no le toca nada. Si ninguna de las que tienen parte sigue activa, manda la configuración.
        peso = dict(reparto)
        sirven = [p for p in sirven if peso.get(p.nombre, 0) > 0]
    alguna, falla = False, None
    while sirven:
        libres = [p for p in sirven if p.nombre not in menos] or sirven
        elegida = _al_azar([p for p in libres for _ in range(peso.get(p.nombre, 1))])
        sirven.remove(elegida)
        try:
            elegida.exigir_listo()
        except ErrorClover as e:
            log.warning("pasarela_sin_configurar", pasarela=elegida.nombre)
            falla = falla or e
            continue
        alguna = True
        yield elegida
    if falla and not alguna:
        raise falla


def la_elegida(nombre: str, medio: str) -> Pasarela:
    """La que dio el formulario que la persona ya llenó. Si en ese rato dejó de estar activa, se empieza de nuevo."""
    quien = next((p for p in activas() if p.nombre == nombre and (p.medios is None or medio in p.medios)), None)
    if quien is None:
        raise Conflicto("PASARELA_CAMBIO", "Este medio de pago cambió. Vuelve a intentarlo.")
    quien.exigir_listo()
    return quien


def leer_aviso(cuerpo: bytes, cabeceras: Mapping[str, str]) -> tuple[Pasarela, Aviso]:
    """La que firmó el aviso, y lo que dice. También se oye a las reales que ya no están activas: les pueden quedar
    pagos por confirmar, devoluciones y contracargos."""
    listas = exigir_alguna()
    ya = {p.nombre for p in listas}
    for quien in [*listas, *(p for n in PROVEEDORES if n not in ya and (p := de(n)).real)]:
        try:
            aviso = quien.leer_aviso(cuerpo, cabeceras)
        except FirmaInvalida:
            continue
        return quien, replace(aviso, evento_id=_evento(quien, aviso.evento_id)) if quien.real else aviso
    raise FirmaInvalida


def _evento(quien: Pasarela, evento_id: str) -> str:
    """Dos pasarelas pueden numerar igual sus avisos: el de una no puede tapar el de la otra."""
    propio = f"{quien.nombre}:{evento_id}"
    return propio if len(propio) <= 64 else f"{quien.nombre}:{hashlib.sha256(evento_id.encode()).hexdigest()}"[:64]


# Las pone el módulo dueño al iniciar: nombre → quién responde por esos pagos.
DIRECTAS: dict[str, Callable[[], Pasarela]] = {}


def de(nombre: str) -> Pasarela:
    return elegir(nombre, PROVEEDORES if nombre in PROVEEDORES else DIRECTAS, PasarelaNoConfigurada)
