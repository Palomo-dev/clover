"""Los tres adaptadores, elegidos por configuración (variables técnicas de entorno).

| Pieza | Variable | Valores | Por defecto |
| --- | --- | --- | --- |
| Sello | CLOVER_TRN_SELLADOR | simulado, opentimestamps | simulado |
| Número aleatorio | CLOVER_TRN_GENERADOR | simulado, propio, chainlink_vrf (declarado, sin construir) | simulado |
| Transmisión | CLOVER_TRN_TRANSMISION | simulada, mux | simulada |

Las pruebas cambian cualquiera por un doble con `usar(...)` y vuelven con `restablecer()`; nunca tocan la red.
"""

import os
from typing import Any

from app.core.config import Entorno, obtener_settings
from app.core.errores import ErrorClover

_dobles: dict[str, Any] = {}
_cache: dict[str, Any] = {}


def _elegido(variable: str, defecto: str) -> str:
    return os.environ.get(variable, defecto).strip().lower() or defecto


def sellador() -> Any:
    if "sellador" in _dobles:
        return _dobles["sellador"]
    nombre = _elegido("CLOVER_TRN_SELLADOR", "simulado")
    if ("sellador", nombre) not in _cache:
        if nombre == "simulado":
            from app.modulos.transparencia.adaptadores.sello_simulado import SelladorSimulado

            _cache[("sellador", nombre)] = SelladorSimulado()
        elif nombre == "opentimestamps":
            from app.modulos.transparencia.adaptadores.sello_ots import SelladorOpenTimestamps

            _cache[("sellador", nombre)] = SelladorOpenTimestamps()
        else:
            raise ErrorClover("ADAPTADOR_DESCONOCIDO", f"CLOVER_TRN_SELLADOR={nombre} no existe.", 500)
    return _cache[("sellador", nombre)]


GENERADORES = ("simulado", "propio", "chainlink_vrf")


def generador_de(nombre: str | None) -> Any:
    """El generador con el que se armó un sorteo: con ese se pide y se comprueba, aunque después se elija otro."""
    return _generador(nombre if nombre in GENERADORES else None)


def generador() -> Any:
    return _generador(None)


def generador_del_servicio(servicio: str | None) -> Any | None:
    """El que dice llamarse así: con el que se pidió un número se consulta y se comprueba, aunque hoy se use otro."""
    posibles = [generador(), *(_generador(n) for n in GENERADORES if n != "chainlink_vrf")]
    return next((g for g in posibles if g.servicio == servicio), None)


def _generador(nombre: str | None) -> Any:
    if "generador" in _dobles:
        return _dobles["generador"]
    nombre = nombre or _elegido("CLOVER_TRN_GENERADOR", "simulado")
    if ("generador", nombre) not in _cache:
        if nombre == "simulado":
            from app.modulos.transparencia.adaptadores.azar_simulado import GeneradorSimulado

            _cache[("generador", nombre)] = GeneradorSimulado()
        elif nombre == "propio":
            from app.modulos.transparencia.adaptadores.azar_propio import GeneradorPropio

            _cache[("generador", nombre)] = GeneradorPropio()
        elif nombre == "chainlink_vrf":
            from app.modulos.transparencia.adaptadores.azar_chainlink import GeneradorChainlinkVRF

            _cache[("generador", nombre)] = GeneradorChainlinkVRF()
        else:
            raise ErrorClover("ADAPTADOR_DESCONOCIDO", f"CLOVER_TRN_GENERADOR={nombre} no existe.", 500)
    return _cache[("generador", nombre)]


def transmisor() -> Any:
    if "transmisor" in _dobles:
        return _dobles["transmisor"]
    nombre = _elegido("CLOVER_TRN_TRANSMISION", "simulada")
    if ("transmisor", nombre) not in _cache:
        if nombre == "simulada":
            from app.modulos.transparencia.adaptadores.transmision_simulada import TransmisorSimulado

            _cache[("transmisor", nombre)] = TransmisorSimulado()
        elif nombre == "mux":
            from app.modulos.transparencia.adaptadores.transmision_mux import TransmisorMux

            _cache[("transmisor", nombre)] = TransmisorMux()
        else:
            raise ErrorClover("ADAPTADOR_DESCONOCIDO", f"CLOVER_TRN_TRANSMISION={nombre} no existe.", 500)
    return _cache[("transmisor", nombre)]


def _es_produccion() -> bool:
    return obtener_settings().entorno == Entorno.PRODUCCION


def generador_listo(g: Any = None) -> bool:
    """Si el generador elegido puede dar un número que valga aquí: en producción nunca uno simulado, y uno declarado
    pero sin construir (`listo = False`) no vale en ninguna parte."""
    g = g or generador()
    return bool(getattr(g, "listo", True)) and (not _es_produccion() or bool(getattr(g, "es_real", False)))


def exigir_generador(g: Any = None) -> None:
    if not generador_listo(g):
        raise ErrorClover(
            "GENERADOR_NO_DISPONIBLE",
            "El sorteo con número aleatorio no está disponible en este ambiente: falta conectar el generador real, "
            "con prueba pública. No se pide ningún número.",
            503,
        )


def comprobar_produccion() -> None:
    """Al arrancar: en producción no se publica un sello de mentira, ni se arranca sin poder sellar."""
    if not _es_produccion():
        return
    s = sellador()
    if not getattr(s, "es_real", False):
        raise RuntimeError("En producción el sello de los boletos no puede ser simulado: CLOVER_TRN_SELLADOR.")
    if hasattr(s, "comprobar"):
        s.comprobar()  # sin la biblioteca, mejor no arrancar que vender boletos sin sello


def usar(**dobles: Any) -> None:
    """Solo pruebas: `usar(sellador=Doble())`."""
    _dobles.update(dobles)


def restablecer() -> None:
    _dobles.clear()
    for impl in _cache.values():
        if hasattr(impl, "reiniciar"):
            impl.reiniciar()


class ErrorAdaptador(Exception):
    """Falla de un proveedor externo (o simulada): se registra y se reintenta; no rompe la operación."""


class RechazoAdaptador(ErrorAdaptador):
    """El proveedor sí respondió, y dijo que no: repetir lo mismo no sirve. `causa`: `llaves`, `plan` u `otra`."""

    def __init__(self, mensaje: str, causa: str) -> None:
        super().__init__(mensaje)
        self.causa = causa
