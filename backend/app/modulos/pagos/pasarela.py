"""La pasarela de pagos vista desde Clover: qué se le puede pedir, sin decir quién es.

    pasarela() -> Pasarela        la de `CLOVER_PASARELA`; en producción, 503 mientras no haya una real
    de(nombre) -> Pasarela        la que cobró un pago (`pagos.pasarela`), aunque después se haya cambiado

Agregar una: escribir una clase con lo que pide `Pasarela`, ponerla en `PROVEEDORES` y darle su banco de pruebas en
`tests/proveedores/` (sin él, la suite falla). Lo que diga entra siempre por `pagos.servicio` o por
`dinero_entrega.avisos`, nunca se aplica aquí. Clover nunca ve datos de tarjeta.
"""

from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, ClassVar, Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.externos import Aviso, elegir, leer_firmado
from app.core.seguridad import codigo_alfanumerico

MONEDA = "COP"  # la única en que se cobra hoy


@dataclass(frozen=True)
class Cobro:
    referencia: str  # la nuestra (PG-…): repetirla no abre otro cobro
    monto: int  # pesos enteros
    medio: str
    descripcion: str
    moneda: str = MONEDA


@dataclass(frozen=True)
class CobroAbierto:
    url: str  # donde la persona paga
    referencia_pasarela: str | None = None


@dataclass(frozen=True)
class EstadoCobro:
    resultado: str  # pendiente | aprobado | rechazado
    monto: int | None = None  # pesos que de verdad cobró; obligatorio si está aprobado
    moneda: str = MONEDA
    referencia_pasarela: str | None = None
    motivo: str | None = None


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

    def exigir_listo(self) -> None:
        """Lanza 503 si no hay pasarela. Se pregunta antes de crear un pago o de aprobar una devolución."""

    def crear_cobro(self, cobro: Cobro) -> CobroAbierto:
        """Abre la página de pago. Con una `referencia` que ya conoce, devuelve la misma. Lanza `OrdenRechazada` si no
        acepta el cobro."""

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        """Cómo va un cobro, con nuestra referencia y la suya si ya la dio. Lanza si no se pudo preguntar."""

    def devolver(self, orden: OrdenDevolucion) -> str:
        """Pide devolver al mismo medio de pago. El resultado llega luego por aviso. Con una `referencia` que ya
        recibió, no devuelve de nuevo. Lanza `OrdenRechazada` solo si es seguro que no lo hará."""

    def leer_aviso(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
        """Comprueba la firma y traduce. Lanza `FirmaInvalida` o `AvisoIlegible`. Lo que a Clover no le sirve es
        `ignorado`, para que la pasarela no lo repita. En `datos`:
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
    estados: ClassVar[dict[str, EstadoCobro]] = {}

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
        reclamos = select(Contracargo, Pago.referencia).join(Pago, Pago.id == Contracargo.pago_id)
        for cc, pago in db.execute(reclamos.where(*del_lapso(Contracargo.recibido_en))):
            lineas.append(LineaReporte("contracargo", pago, cc.referencia_contracargo, cc.valor, cc.recibido_en))
        return lineas

    def responder_contracargo(self, respuesta: RespuestaContracargo) -> str:
        return f"CC-SIM-{codigo_alfanumerico(10)}"


class PasarelaNoConfigurada:
    nombre = "no_configurada"
    real = False

    def exigir_listo(self) -> None:
        raise ErrorClover("PASARELA_NO_CONFIGURADA", "Todavía no hay pasarela de pagos real configurada.", 503)

    def _no_hay(self, *_: Any, **__: Any) -> Any:
        self.exigir_listo()

    crear_cobro = consultar_pago = devolver = leer_aviso = leer_reporte = responder_contracargo = _no_hay


PROVEEDORES: dict[str, Callable[[], Pasarela]] = {"simulada": PasarelaSimulada}


def pasarela() -> Pasarela:
    return de(obtener_settings().pasarela)


def de(nombre: str) -> Pasarela:
    return elegir(nombre, PROVEEDORES, PasarelaNoConfigurada)
