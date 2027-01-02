"""Un Chrome sin ventana y sin tarjeta gráfica, y un servidor de archivos mínimo para las dos páginas de ensayo."""

import base64
import http.server
import json
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.request
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from websockets.sync.client import connect

AQUI = Path(__file__).resolve().parent
MODULOS = AQUI.parents[1] / "node_modules"
ARCHIVOS = {
    "/camara": AQUI / "camara.html",
    "/pantalla": AQUI / "pantalla.html",
    "/livekit.js": MODULOS / "livekit-client/dist/livekit-client.umd.js",
    "/hls.js": MODULOS / "hls.js/dist/hls.min.js",
}
CHROME = shutil.which("chrome") or r"C:\Program Files\Google\Chrome\Application\chrome.exe"
NADA = {"latency": 0, "downloadThroughput": -1, "uploadThroughput": 5_000_000}  # 40 Mbps: no frena a nadie
SIN_GRAFICA = ["--disable-gpu", "--disable-accelerated-video-decode", "--disable-accelerated-video-encode"]


def _tipo(ruta: str) -> str:
    return "text/javascript" if ruta.endswith(".js") else "text/html"


class _Archivos(http.server.BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        archivo = ARCHIVOS.get(self.path)
        if archivo is None:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", _tipo(self.path))
        self.end_headers()
        self.wfile.write(archivo.read_bytes())

    def log_message(self, *_: Any) -> None:
        return None


def _libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class Pagina:
    def __init__(self, url_ws: str) -> None:
        self._ws, self._n = connect(url_ws, max_size=None, ping_interval=None), 0
        self._turno = threading.Lock()  # la usan varios hilos: una orden a la vez

    def _mandar(self, metodo: str, **parametros: Any) -> int:
        self._n += 1
        self._ws.send(json.dumps({"id": self._n, "method": metodo, "params": parametros}))
        return self._n

    def cdp(self, metodo: str, espera: float = 30, **parametros: Any) -> dict[str, Any]:
        with self._turno:
            este, limite = self._mandar(metodo, **parametros), time.time() + espera
            while True:
                r = json.loads(self._ws.recv(timeout=max(0.1, limite - time.time())))
                if r.get("method") == "Fetch.requestPaused":
                    self._entregar(r["params"])
                if r.get("id") == este:
                    if "error" in r:
                        raise RuntimeError(f"{metodo}: {r['error']}")
                    return dict(r["result"])

    def _entregar(self, pedido: dict[str, Any]) -> None:
        """Lo que la página le pide a su propia dirección sale de aquí y nunca llega a internet."""
        ruta = urlsplit(pedido["request"]["url"]).path
        archivo = ARCHIVOS.get(ruta)
        self._mandar(
            "Fetch.fulfillRequest",
            requestId=pedido["requestId"],
            responseCode=200 if archivo else 404,
            responseHeaders=[{"name": "Content-Type", "value": _tipo(ruta)}],
            body=base64.b64encode(archivo.read_bytes() if archivo else b"").decode(),
        )

    def internet(self, hay: bool) -> None:
        """Le quita o le devuelve internet a esta página, también al video que manda. Hay que llamarlo una vez antes de
        que se conecte: Chrome no corta las conexiones que ya estaban cuando se le pidió cuidarlas."""
        self.cdp("Network.enable")
        self.cdp("Network.emulateNetworkConditions", offline=not hay, **NADA)

    def js(self, codigo: str, espera: float = 30) -> Any:
        r = self.cdp("Runtime.evaluate", espera, expression=codigo, returnByValue=True, awaitPromise=True)
        if falla := r.get("exceptionDetails"):
            raise RuntimeError(str(falla.get("exception", {}).get("description", falla))[:300])
        return r["result"].get("value")


class Navegador:
    """`with Navegador() as n: n.abrir("/camara")`.

    `origen`: las páginas se abren como si fueran de esa dirección (`https://…`), sin pedirle nada: así la red de afuera
    las trata igual que a las de verdad. `ventana`: se abre a la vista en esa dirección, para que alguien ingrese."""

    def __init__(self, origen: str = "", ventana: str = "") -> None:
        self._origen, self._ventana = origen, ventana

    def __enter__(self) -> "Navegador":
        self._web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Archivos)
        threading.Thread(target=self._web.serve_forever, daemon=True).start()
        self._puerto, self._carpeta = _libre(), tempfile.mkdtemp(prefix="clover-chrome-")
        self._chrome = subprocess.Popen(  # noqa: S603
            [
                CHROME,
                *([] if self._ventana else ["--headless=new"]),
                *SIN_GRAFICA,
                "--autoplay-policy=no-user-gesture-required",
                "--disable-background-timer-throttling",
                "--disable-renderer-backgrounding",
                "--disable-backgrounding-occluded-windows",
                "--no-first-run",
                f"--remote-debugging-port={self._puerto}",
                f"--user-data-dir={self._carpeta}",
                self._ventana or "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        for _ in range(60):
            try:
                self._pedir("/json/version")
                return self
            except OSError:
                time.sleep(0.25)
        raise RuntimeError("Chrome no abrió.")

    def _pedir(self, ruta: str, metodo: str = "GET") -> Any:
        pedido = urllib.request.Request(f"http://127.0.0.1:{self._puerto}{ruta}", method=metodo)
        with urllib.request.urlopen(pedido, timeout=5) as r:  # noqa: S310
            return json.load(r)

    def _mando(self) -> Pagina:
        return Pagina(self._pedir("/json/version")["webSocketDebuggerUrl"])

    def cookies(self) -> list[dict[str, Any]]:
        return list(self._mando().cdp("Storage.getCookies")["cookies"])

    def abrir(self, ruta: str) -> Pagina:
        url = f"{self._origen or f'http://127.0.0.1:{self._web.server_address[1]}'}{ruta}"
        # Cada página en su ventana: en una pestaña tapada Chrome no dibuja el video.
        nueva = {"url": "about:blank" if self._origen else url, "newWindow": True}
        id_ = self._mando().cdp("Target.createTarget", **nueva)["targetId"]
        p = Pagina(f"ws://127.0.0.1:{self._puerto}/devtools/page/{id_}")
        if self._origen:
            p.cdp("Fetch.enable", patterns=[{"urlPattern": f"{self._origen}/*"}])
            p.cdp("Page.navigate", url=url)
        for _ in range(40):
            if p.js("location.href") == url and p.js("document.readyState") == "complete":
                return p
            time.sleep(0.25)
        raise RuntimeError(f"No cargó {ruta}.")

    def __exit__(self, *_: Any) -> None:
        # Con el computador cargado se demora en cerrar; no puede tapar lo que se estaba midiendo.
        self._chrome.kill()
        try:
            self._chrome.wait(30)
        except subprocess.TimeoutExpired:
            print("Chrome no terminó de cerrar.")
        self._web.shutdown()
        time.sleep(0.5)
        shutil.rmtree(self._carpeta, ignore_errors=True)
