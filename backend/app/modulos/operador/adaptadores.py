"""Capa de operador: la misma interfaz para los tres modos.

El resto del sistema le pide los seis trámites sin saber quién responde:
registrar al rifador, radicar la rifa, liquidar derechos, reportar la boletería antes del sorteo,
registrar el resultado y registrar la entrega del premio.

- `OperadorSimulado`: desarrollo y ensayo. Responde como un operador, con datos marcadores.
- `OperadorAliado` y `OperadorPropio`: declarados; fallan con un error claro hasta que se integren.
"""

from dataclasses import dataclass, field
from typing import Any, Protocol

from app.core.config import ModoOperador
from app.core.errores import ErrorClover
from app.core.seguridad import codigo_alfanumerico


@dataclass
class RespuestaOperador:
    aprobado: bool
    radicado: str | None = None
    numero_autorizacion: str | None = None
    mensaje: str | None = None
    datos: dict[str, Any] = field(default_factory=dict)
    # True: el operador recibió el trámite (hay radicado) pero todavía no responde (A5 «Esperando respuesta»).
    pendiente: bool = False


class Operador(Protocol):
    modo: str

    def registrar_rifador(self, datos: dict[str, Any]) -> RespuestaOperador: ...
    def radicar_rifa(self, datos: dict[str, Any]) -> RespuestaOperador: ...
    def liquidar_derechos(self, datos: dict[str, Any]) -> RespuestaOperador: ...
    def reportar_boleteria(self, datos: dict[str, Any]) -> RespuestaOperador: ...
    def registrar_resultado(self, datos: dict[str, Any]) -> RespuestaOperador: ...
    def registrar_entrega(self, datos: dict[str, Any]) -> RespuestaOperador: ...


class OperadorSimulado:
    """Radica al instante y devuelve un número de autorización marcador («Res. 0000 de 2026»)."""

    modo = ModoOperador.SIMULADO.value

    def __init__(self, escenario: str = "autoriza") -> None:
        self.escenario = escenario

    def _radicado(self) -> str:
        return f"RAD-SIM-{codigo_alfanumerico(8)}"

    def registrar_rifador(self, datos: dict[str, Any]) -> RespuestaOperador:
        return RespuestaOperador(True, radicado=self._radicado(), mensaje="Gestor registrado (simulado).")

    def radicar_rifa(self, datos: dict[str, Any]) -> RespuestaOperador:
        radicado = self._radicado()
        if datos.get("esperar_respuesta"):
            return RespuestaOperador(
                False,
                radicado=radicado,
                mensaje="Radicada ante el operador simulado. Responde cuando lo pidas desde el ensayo.",
                pendiente=True,
            )
        if self.escenario == "rechaza":
            return RespuestaOperador(
                False,
                radicado=radicado,
                mensaje="El operador simulado rechazó la rifa (escenario «rechaza»).",
            )
        anio = str(datos.get("anio") or "2026")
        return RespuestaOperador(
            True,
            radicado=radicado,
            numero_autorizacion=f"Res. 0000 de {anio}",
            mensaje="Autorizada por el operador simulado. Número de resolución marcador.",
        )

    def liquidar_derechos(self, datos: dict[str, Any]) -> RespuestaOperador:
        return RespuestaOperador(True, radicado=self._radicado(), mensaje="Liquidación recibida (simulado).")

    def reportar_boleteria(self, datos: dict[str, Any]) -> RespuestaOperador:
        return RespuestaOperador(True, radicado=self._radicado(), mensaje="Reporte de boletería recibido (simulado).")

    def registrar_resultado(self, datos: dict[str, Any]) -> RespuestaOperador:
        return RespuestaOperador(True, radicado=self._radicado(), mensaje="Resultado registrado (simulado).")

    def registrar_entrega(self, datos: dict[str, Any]) -> RespuestaOperador:
        return RespuestaOperador(True, radicado=self._radicado(), mensaje="Entrega registrada (simulado).")


class _OperadorNoDisponible:
    modo = ""
    _razon = ""

    def _falla(self, *_: Any) -> RespuestaOperador:
        raise ErrorClover(
            "OPERADOR_NO_DISPONIBLE",
            f"El modo de operador «{self.modo}» todavía no está integrado. {self._razon}",
            503,
            detalles={"modo": self.modo},
        )

    registrar_rifador = radicar_rifa = liquidar_derechos = _falla
    reportar_boleteria = registrar_resultado = registrar_entrega = _falla


class OperadorAliado(_OperadorNoDisponible):
    modo = ModoOperador.ALIADO.value
    _razon = "Falta cerrar la alianza con un operador autorizado y conocer su API o su trámite manual."


class OperadorPropio(_OperadorNoDisponible):
    modo = ModoOperador.PROPIO.value
    _razon = "Falta la autorización propia ante la autoridad y la certificación de la plataforma."


def operador_para(modo: str, escenario_simulado: str = "autoriza") -> Operador:
    if modo == ModoOperador.SIMULADO:
        return OperadorSimulado(escenario_simulado)
    if modo == ModoOperador.ALIADO:
        return OperadorAliado()
    if modo == ModoOperador.PROPIO:
        return OperadorPropio()
    raise ErrorClover("MODO_OPERADOR_INVALIDO", f"Modo de operador desconocido: {modo}.", 500)
