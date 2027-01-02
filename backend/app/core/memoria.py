"""Lo que se arma una vez y sirve para muchas personas (la lista de rifas de quien mira sin cuenta, un PDF público).

Vive en este proceso. Si lo piden muchas a la vez, lo arma una sola y las demás esperan ese mismo resultado. Aquí nunca
va nada de una persona ni lo que decide una compra: los números se confirman siempre en la base al apartarlos.
"""

import threading
import time
from collections import OrderedDict
from collections.abc import Callable, Hashable


class Memoria[T]:
    def __init__(self, maximo: int, segundos: float | None = None) -> None:
        """`segundos` None: sirve hasta que lo saquen otros más nuevos (la clave dice de qué contenido es)."""
        self._maximo = maximo
        self._segundos = segundos
        self._candado = threading.Lock()
        self._listo: OrderedDict[Hashable, tuple[float, T]] = OrderedDict()
        self._armando: dict[Hashable, threading.Lock] = {}

    def dar(self, clave: Hashable, hacer: Callable[[], T]) -> T:
        with self._candado:
            if (hay := self._vigente(clave)) is not None:
                return hay[1]
            turno = self._armando.setdefault(clave, threading.Lock())
        with turno:
            with self._candado:
                if (hay := self._vigente(clave)) is not None:
                    return hay[1]
            try:
                valor = hacer()
                with self._candado:
                    self._listo[clave] = (time.monotonic(), valor)
                    while len(self._listo) > self._maximo:
                        self._listo.popitem(last=False)
            finally:
                with self._candado:
                    self._armando.pop(clave, None)
        return valor

    def si_hay(self, clave: Hashable) -> T | None:
        """Lo guardado, sin armarlo ni esperar a quien lo arma."""
        with self._candado:
            hay = self._vigente(clave)
            return hay[1] if hay is not None else None

    def lo_ultimo(self, clave: Hashable) -> tuple[T, float] | None:
        """Lo que se supo de último, aunque ya haya que volverlo a mirar, y hace cuántos segundos se supo."""
        with self._candado:
            hay = self._listo.get(clave)
            return (hay[1], time.monotonic() - hay[0]) if hay is not None else None

    def olvidar(self) -> None:
        with self._candado:
            self._listo.clear()

    def quitar(self, clave: Hashable) -> None:
        with self._candado:
            self._listo.pop(clave, None)

    def _vigente(self, clave: Hashable) -> tuple[float, T] | None:
        hay = self._listo.get(clave)
        if hay is None or (self._segundos is not None and time.monotonic() - hay[0] >= self._segundos):
            return None
        self._listo.move_to_end(clave)
        return hay
