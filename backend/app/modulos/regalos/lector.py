"""Lee la foto o el comprobante que sube el rifador: cuánto dice, qué fecha tiene y a dónde llegó.

El de verdad abre el archivo con el lector propio (`identidad/comprobante.py`), en nuestro servidor. Lo que no se
alcanza a leer queda en None y lo mira una persona. El simulado es solo para las pruebas y los datos de ejemplo. Lo que
dice el comprobante no se guarda ni sale en registros ni eventos: solo los datos de `Lectura`.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, Protocol

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import Archivo
from app.modulos.identidad import comprobante

PROPOSITO = "prueba_regalo"


@dataclass(frozen=True)
class Esperado:
    tipo: str
    valor: int | None  # None: la prueba no tiene por qué mostrar un valor (un producto)
    destino: str | None  # como se muestra, tapado
    datos: dict[str, Any] | None  # a dónde pidió quien ganó que se lo mandaran


@dataclass(frozen=True)
class Lectura:
    legible_pb: int
    valor: int | None = None
    fecha: datetime | None = None  # con su hora
    destino: str | None = None  # None: no se ve que haya llegado a donde era
    dia: date | None = None  # cuando el comprobante trae el día y no la hora
    referencia: str | None = None
    sin_terminar: bool = False

    @property
    def cuando(self) -> date | None:
        return self.dia or (reloj.en_zona(self.fecha).date() if self.fecha else None)  # type: ignore[union-attr]


class Lector(Protocol):
    def leer(self, db: Session, referencia: str, archivo: Archivo | None, esperado: Esperado) -> Lectura | None: ...


class LectorPropio:
    def leer(self, db: Session, referencia: str, archivo: Archivo | None, esperado: Esperado) -> Lectura | None:
        if archivo is None or es_video(archivo):
            return None
        contenido = archivos.contenido_propio(db, referencia, archivo.propietario_id, {PROPOSITO})
        assert contenido is not None
        try:
            d = comprobante.leer(contenido, reloj.hoy_bogota())
        except ErrorClover:  # no abre, tiene clave o no hay nada escrito
            return None
        if esperado.tipo == "producto" and not d.es_guia:  # una foto cualquiera no dice que se entregó
            return None
        return Lectura(
            d.legible_pb,
            d.valor if esperado.valor is not None else None,
            reloj.en_bogota(d.dia, d.hora) if d.dia and d.hora else None,
            esperado.destino if comprobante.llego(d, esperado.tipo, esperado.datos or {}) else None,
            d.dia,
            d.referencia,
            d.sin_terminar,
        )


class LectorSimulado:
    """Todo coincide, salvo lo que se fije con `fijar(referencia, Lectura | None)`."""

    def __init__(self) -> None:
        self._fijas: dict[str, Lectura | None] = {}

    def fijar(self, referencia: str, lectura: Lectura | None) -> None:
        self._fijas[referencia] = lectura

    def limpiar(self) -> None:
        self._fijas.clear()

    def leer(self, db: Session, referencia: str, archivo: Archivo | None, esperado: Esperado) -> Lectura | None:
        if referencia in self._fijas:
            return self._fijas[referencia]
        return Lectura(9_600, esperado.valor, reloj.ahora(), esperado.destino)


simulado = LectorSimulado()
_propio = LectorPropio()
_de_ejemplo = False


@contextmanager
def de_ejemplo() -> Iterator[None]:
    """Mientras se siembran los datos de ejemplo, que no traen archivos. En producción no se siembran."""
    global _de_ejemplo
    _de_ejemplo = True
    try:
        yield
    finally:
        _de_ejemplo = False


def es_video(archivo: Archivo | None) -> bool:
    return archivo is not None and archivo.tipo_contenido.startswith("video/")


def lector() -> Lector:
    s = obtener_settings()
    if s.es_produccion or (s.lector_documento == "propio" and not _de_ejemplo):
        return _propio
    return simulado
