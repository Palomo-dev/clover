"""Puerta del lector para el resto del servidor: leer la cédula o revisar un solo lado.

Cada lado se revisa apenas se toma la foto y otra vez al leer los dos: lo leído se recuerda unos minutos en la memoria
del proceso (nunca en disco ni en la base) para no hacer esperar dos veces.
"""

import hashlib
import threading
import time
from collections import OrderedDict
from datetime import date

from app.modulos.identidad import cedula, imagen
from app.modulos.identidad.cedula import Cara, Cedula
from app.modulos.identidad.rechazos import Lado, Motivo, rechazar

RECUERDA_SEGUNDOS = 300
RECUERDA_MAXIMO = 40
_leidas: OrderedDict[str, tuple[float, Cara]] = OrderedDict()
_candado = threading.Lock()


def _cara(contenido: bytes, lado: Lado, hoy: date) -> Cara:
    clave = f"{lado}:{hoy}:{hashlib.sha256(contenido).hexdigest()}"
    ahora = time.monotonic()
    with _candado:
        for vieja in [k for k, (cuando, _) in _leidas.items() if ahora - cuando > RECUERDA_SEGUNDOS]:
            del _leidas[vieja]
        if clave in _leidas:
            return _leidas[clave][1]
    foto = imagen.abrir(contenido)
    cara = cedula.leer_frente(foto) if lado == Lado.FRENTE else cedula.leer_respaldo(foto, hoy)
    with _candado:
        _leidas[clave] = (ahora, cara)
        while len(_leidas) > RECUERDA_MAXIMO:
            _leidas.popitem(last=False)
    return cara


def revisar(contenido: bytes, lado: str, hoy: date) -> Cara:
    return _cara(contenido, Lado(lado), hoy)


def leer(fotos: list[bytes], hoy: date) -> Cedula:
    """Frente y respaldo, en ese orden. Lanza `DOCUMENTO_NO_SIRVE` con el motivo si algo no cuadra."""
    frente = _cara(fotos[0], Lado.FRENTE, hoy)
    if len(fotos) < 2:
        rechazar(Motivo.FALTA_RESPALDO, Lado.RESPALDO)
    return cedula.unir(frente, _cara(fotos[1], Lado.RESPALDO, hoy), hoy)


def olvidar() -> None:
    with _candado:
        _leidas.clear()
