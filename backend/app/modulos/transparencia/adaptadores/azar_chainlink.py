"""Generador real con Chainlink VRF v2.5 (norma §8.1 y §8.2). DECLARADO, SIN IMPLEMENTAR.

Es la fase 3 de PLAN-transparencia y NO está aprobada: depende de que Coljuegos diga qué red acepta, porque ninguna red
donde funciona Chainlink VRF declara hoy más de 80.000 transacciones por segundo (DUDAS D-07), y de si el GNA es
obligatorio con lotería (D-05). Además exige contrato consumidor auditado (§8.1), dirección y ABI (§8.2), saldo de la
suscripción y laboratorio (§17). Qué falta y qué cuentas pide: docs/numero-aleatorio-en-produccion.md.

La interfaz es la misma del simulado: `info`, `solicitar`, `reenviar`, `consultar`, `verificar`, `url_transaccion`.
"""

from typing import Any, NoReturn

from app.core.errores import ErrorClover


def _no_implementado() -> NoReturn:
    raise ErrorClover(
        "ADAPTADOR_NO_IMPLEMENTADO",
        "El sorteo con Chainlink VRF real no está construido: es la fase 3, que espera la respuesta de Coljuegos "
        "sobre la red (D-07). Usa CLOVER_TRN_GENERADOR=simulado.",
        501,
    )


class GeneradorChainlinkVRF:
    nombre = "chainlink_vrf"
    servicio = "Chainlink VRF v2.5"
    es_real = True
    listo = False  # fase 3: declarado, sin construir

    def info(self, ajustes: dict[str, Any]) -> dict[str, Any]:
        _no_implementado()

    def solicitar(self, semilla: str, ajustes: dict[str, Any]) -> Any:
        _no_implementado()

    def reenviar(self, ref: str, ajustes: dict[str, Any]) -> Any:
        _no_implementado()

    def consultar(self, ref: str, semilla: str, base: Any, ajustes: dict[str, Any]) -> Any:
        _no_implementado()

    def verificar(self, numero: int, prueba: dict[str, Any]) -> bool:
        _no_implementado()

    def url_transaccion(self, ref: str | None, ajustes: dict[str, Any]) -> str | None:
        _no_implementado()
