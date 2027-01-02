"""Prende la entrada (MediaMTX) y el empaque. Si cualquiera de los dos se cae, se apaga todo y el contenedor vuelve."""

import json
import logging
import signal
import sys
import threading
import time

from . import almacen, entrada, servidor
from .config import Config


class _Linea(logging.Formatter):
    def format(self, r: logging.LogRecord) -> str:
        return json.dumps({"nivel": r.levelname.lower(), "que": r.getMessage(), **getattr(r, "d", {})})


def main() -> int:
    salida = logging.StreamHandler(sys.stdout)
    salida.setFormatter(_Linea())
    logging.basicConfig(level=logging.INFO, handlers=[salida])
    c = Config()
    if c.faltan:
        logging.error("faltan_variables", extra={"d": {"cuales": c.faltan}})
        return 2
    empaque = servidor.Empaque(c, almacen.abrir(c))
    empaque.recuperar()
    servidor.servir(empaque, ("127.0.0.1", entrada.ADENTRO), adentro=True)
    mtx = entrada.prender()
    servidor.servir(empaque, ("0.0.0.0", c.puerto))  # noqa: S104 (dentro de su red; afuera no se publica)
    reloj = threading.Thread(target=empaque.vigilar, daemon=True)
    reloj.start()
    fin = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: fin.set())
    while not fin.wait(0.5) and mtx.poll() is None and reloj.is_alive():
        pass
    mtx.terminate()
    time.sleep(0.2)
    return 0 if fin.is_set() else 1


if __name__ == "__main__":
    sys.exit(main())
