"""Máquinas de estados explícitas.

Cada entidad con estados (rifa, reserva, pago, boleto, verificación, sorteo) declara su tabla de
transiciones con `MaquinaEstados`. Cambiar de estado SIEMPRE pasa por `maquina.validar(desde, hacia)`:
una transición que no está en la tabla lanza `TransicionNoPermitida` (HTTP 409), nunca se cuela.
"""

from collections.abc import Iterable
from enum import StrEnum

from app.core.errores import TransicionNoPermitida


class MaquinaEstados[E: StrEnum]:
    def __init__(self, entidad: str, transiciones: dict[E, Iterable[E]]) -> None:
        self.entidad = entidad
        self._transiciones: dict[E, frozenset[E]] = {k: frozenset(v) for k, v in transiciones.items()}

    def permitidas(self, desde: E) -> frozenset[E]:
        return self._transiciones.get(desde, frozenset())

    def puede(self, desde: E | str, hacia: E | str) -> bool:
        return any(str(h) == str(hacia) for h in self.permitidas(self._normalizar(desde)))

    def validar(self, desde: E | str, hacia: E | str) -> None:
        if not self.puede(desde, hacia):
            raise TransicionNoPermitida(self.entidad, str(desde), str(hacia))

    def estados(self) -> set[E]:
        todos: set[E] = set(self._transiciones)
        for destinos in self._transiciones.values():
            todos |= destinos
        return todos

    def finales(self) -> set[E]:
        return {e for e in self.estados() if not self._transiciones.get(e)}

    def _normalizar(self, valor: E | str) -> E:
        for e in self.estados():
            if str(e) == str(valor):
                return e
        raise TransicionNoPermitida(self.entidad, str(valor), "?")
