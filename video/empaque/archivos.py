"""En local hace de red: sirve la carpeta pública del almacén. En internet esto lo hace R2 con su red.

Va en su propio contenedor: si el empaque se apaga, lo que ya estaba se sigue viendo.
"""

import http.server
import os
from pathlib import Path
from typing import Any

from .almacen import RUTA, TIPOS, duracion_en_red
from .config import Config


def servidor(carpeta: str, donde: tuple[str, int]) -> http.server.ThreadingHTTPServer:
    base = Path(carpeta)

    class Archivos(http.server.BaseHTTPRequestHandler):
        protocol_version, timeout = "HTTP/1.1", 60

        def do_GET(self) -> None:
            ruta = self.path.split("?", 1)[0].lstrip("/")
            try:
                if not RUTA.fullmatch(ruta):
                    raise FileNotFoundError
                datos = (base / ruta).read_bytes()
            except OSError:
                self._cabeza(404, 0, "no-store", "text/plain")
                return
            terminada = (base / "/".join(ruta.split("/")[:2]) / ".terminada").exists()
            self._cabeza(200, len(datos), duracion_en_red(ruta, terminada), TIPOS[ruta.rsplit(".", 1)[-1]])
            if self.command == "GET":
                self.wfile.write(datos)

        do_HEAD = do_GET

        def _cabeza(self, estado: int, largo: int, dura: str, tipo: str) -> None:
            self.send_response(estado)
            self.send_header("Content-Type", tipo)
            self.send_header("Content-Length", str(largo))
            self.send_header("Cache-Control", dura)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()

        def log_message(self, *_: Any) -> None:
            return None

    return http.server.ThreadingHTTPServer(donde, Archivos)


if __name__ == "__main__":
    servidor(Config().carpeta, ("0.0.0.0", int(os.environ.get("CLOVER_VIDEO_PUERTO_VER", "8091")))).serve_forever()  # noqa: S104
