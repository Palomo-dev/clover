"""La pasarela de pagos vista desde Clover: qué se le puede pedir, sin decir quién es.

    pasarela() -> PasarelaPagos       la configurada; en producción, 503 mientras no haya una real

Cada proveedor traduce lo suyo a estos tipos. El resultado que diga entra siempre por `pagos.servicio`
(`procesar_notificacion` o `aplicar_resultado`), nunca se aplica aquí.
"""

from dataclasses import dataclass
from typing import ClassVar, Protocol

from app.core.config import obtener_settings
from app.core.errores import ErrorClover


@dataclass(frozen=True)
class EstadoCobro:
    resultado: str  # pendiente | aprobado | rechazado
    monto: int | None = None  # pesos que de verdad cobró; obligatorio si está aprobado
    moneda: str = "COP"
    referencia_pasarela: str | None = None
    motivo: str | None = None


class PasarelaPagos(Protocol):
    nombre: str

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        """Cómo va un cobro, con nuestra referencia y la suya si ya la dio. Lanza si no se pudo preguntar."""


class PasarelaSimulada:
    """Local y ensayo. No sabe nada de un pago hasta que alguien decide su resultado (o una prueba lo pone aquí)."""

    nombre = "simulada"
    estados: ClassVar[dict[str, EstadoCobro]] = {}

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        return self.estados.get(referencia, EstadoCobro("pendiente"))


class PasarelaNoConfigurada:
    nombre = "no_configurada"

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        raise ErrorClover("PASARELA_NO_CONFIGURADA", "Todavía no hay pasarela de pagos real configurada.", 503)


def pasarela() -> PasarelaPagos:
    if obtener_settings().es_produccion:
        return PasarelaNoConfigurada()
    return PasarelaSimulada()
