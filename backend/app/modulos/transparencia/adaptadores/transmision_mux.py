"""Transmisión real con Mux Video + Mux Data (propuesta de PLAN-transparencia §3.3). DECLARADA, SIN IMPLEMENTAR.

Es la fase 4 y NO está aprobada: la transmisión solo es obligatoria con GNA (§2.2 p. 22), que espera a Coljuegos.
Necesita cuenta y contrato con el proveedor, simulcast a YouTube y Facebook, enlace dedicado de fibra de 40 Mbps y
conexión alterna (§2.2 b y c), y estadísticas del reproductor propio (§2.2 g).

Misma interfaz que la simulada: `preparar`, `senales`, `audiencia`, `finalizar`.
"""

from typing import Any, NoReturn

from app.core.errores import ErrorClover


def _no_implementado() -> NoReturn:
    raise ErrorClover(
        "ADAPTADOR_NO_IMPLEMENTADO",
        "La transmisión real no está construida: es la fase 4, que depende del sorteo con número aleatorio real. "
        "Usa CLOVER_TRN_TRANSMISION=simulada.",
        501,
    )


class TransmisorMux:
    nombre = "mux"
    proveedor = "Mux Video + Mux Data"
    es_real = True

    def preparar(self, ref: str, portada: dict[str, Any], destinos: list[dict[str, Any]]) -> dict[str, Any]:
        _no_implementado()

    def senales(self, ref: str, principal: str, alterna: str) -> dict[str, Any]:
        _no_implementado()

    def audiencia(self, ref: str, inicio: Any, ahora: Any, vendidos: int) -> dict[str, Any]:
        _no_implementado()

    def finalizar(self, ref: str, inicio: Any, fin: Any) -> dict[str, Any]:
        _no_implementado()
