"""Lo que la API le pide al empaque, y la pregunta de MediaMTX de si deja entrar a alguien."""

import hmac
import json
import logging
import re
import threading
import time
import urllib.error
import urllib.parse
from concurrent.futures import Future, ThreadPoolExecutor, wait
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from . import entrada
from .almacen import FALLAS, Almacen
from .config import Config
from .senal import Senal

log = logging.getLogger("empaque")
RUTA = re.compile(r"/senales/([a-f0-9]{32})(?:/(cerrar|grabacion|entrada|pulso))?")
LLAVE = re.compile(r"[A-Za-z0-9_-]{16,64}")
MIRAR = 0.25
AGUANTE = 20  # segundos que se le cree a lo último que dijo MediaMTX si deja de responder; si se muere, se apaga todo


class Falla(Exception):
    def __init__(self, estado: int, codigo: str, **mas: Any) -> None:
        super().__init__(codigo)
        self.estado, self.cuerpo = estado, {"error": codigo, **mas}


class Empaque:
    def __init__(self, c: Config, almacen: Almacen, puerta: Any = entrada) -> None:
        self.c, self._a, self._puerta = c, almacen, puerta
        self._candado = threading.Lock()
        self._senales: dict[str, Senal] = {}
        self.recibe = False  # si MediaMTX responde
        self._llegan: dict[str, str] = {}
        self._sin_responder: float | None = None  # desde cuándo
        # Un reloj por señal: si a una se le pega el almacén, las demás siguen.
        self._relojes = ThreadPoolExecutor(32, thread_name_prefix="reloj")
        self._mirando: dict[str, Future[None]] = {}

    def recuperar(self) -> None:
        """Al volver de un apagón: las que seguían abiertas, desde donde iban."""
        for ruta in self._a.anotadas("abiertas"):
            s = Senal.recuperar(self._a, ruta.rsplit("/", 1)[-1])
            if s is None:
                self._a.olvidar(ruta)
                continue
            self._senales[s.id] = s
            if not s.abierta:
                self._terminar(s)
        log.info("empaque_listo", extra={"d": {"recuperadas": len(self._senales)}})

    @property
    def activas(self) -> int:
        return sum(s.abierta for s in self._senales.values())

    def _una(self, id_: str) -> Senal:
        s = self._senales.get(id_) or Senal.recuperar(self._a, id_)
        if s is None:
            raise Falla(404, "NO_EXISTE")
        return s

    def _direccion(self, s: Senal) -> str:
        return f"{self.c.entrada}/vivo/{s.id}?pass={s.clave_nueva()}"

    # ---- lo que pide la API

    def crear(self, cuerpo: dict[str, Any]) -> dict[str, Any]:
        minutos = cuerpo.get("minutos")
        if not isinstance(minutos, int) or not 1 <= minutos <= 720:
            raise Falla(422, "MINUTOS")
        llave = cuerpo.get("llave", "")
        if not isinstance(llave, str) or (llave and not LLAVE.fullmatch(llave)):
            raise Falla(422, "LLAVE")
        with self._candado:
            s = next((x for x in self._senales.values() if llave and x.abierta and x.d.get("llave") == llave), None)
            if s is None:
                if self.activas >= self.c.cupo:
                    raise Falla(503, "SIN_CUPO", activas=self.activas, cupo=self.c.cupo)
                libre = self._a.libre()
                if libre is not None and libre < self.c.espacio_mb * 1_000_000:
                    raise Falla(503, "SIN_ESPACIO", libre_mb=libre // 1_000_000)
                s = Senal.nueva(self._a, minutos, bool(cuerpo.get("grabar", True)), llave)
                self._senales[s.id] = s
        return {"id": s.id, "codigo": s.codigo, "entrada": self._direccion(s), "ver": self._ver(s, "lista")}

    def _ver(self, s: Senal, cual: str) -> str:
        return f"{self.c.publica}/v/{s.codigo}/{cual}.m3u8"

    def entrada(self, id_: str) -> dict[str, Any]:
        """Otra mezcla va a transmitir: clave nueva, y afuera la anterior."""
        s = self._una(id_)
        if not s.abierta:
            raise Falla(409, "CERRADA")
        direccion = self._direccion(s)
        self._puerta.sacar(id_)
        return {"entrada": direccion}

    def cerrar(self, id_: str) -> dict[str, Any]:
        s = self._una(id_)
        s.cerrar()
        return s.estado(time.time())

    def grabacion(self, id_: str) -> dict[str, Any] | None:
        s = self._una(id_)
        g = s.d["grabacion"]
        return {"ver": self._ver(s, "grabacion"), **g} if g else g

    def borrar(self, id_: str) -> None:
        s = self._senales.get(id_) or Senal.recuperar(self._a, id_)
        if s is not None:
            s.borrar()
            self._senales.pop(id_, None)
            self._puerta.sacar(id_)

    def salud(self) -> dict[str, Any]:
        libre = self._a.libre()
        mb = None if libre is None else libre // 1_000_000
        return {"ok": self.recibe, "activas": self.activas, "cupo": self.c.cupo, "libre_mb": mb}

    def atender(self, metodo: str, ruta: str, cuerpo: dict[str, Any]) -> tuple[int, Any]:
        if (metodo, ruta) == ("GET", "/salud"):
            return 200, self.salud()
        if (metodo, ruta) == ("POST", "/senales"):
            return 201, self.crear(cuerpo)
        m = RUTA.fullmatch(ruta)
        if m is None:
            raise Falla(404, "NO_EXISTE")
        id_, que = m[1], m[2] or ""
        match metodo, que:
            case "GET", "":
                return 200, self._una(id_).estado(time.time())
            case "POST", "cerrar":
                return 200, self.cerrar(id_)
            case "POST", "entrada":
                return 201, self.entrada(id_)
            case "GET", "grabacion":
                return 200, self.grabacion(id_)
            case "PUT", "pulso":
                self._una(id_).pulso(cuerpo)
                return 204, None
            case "DELETE", "":
                self.borrar(id_)
                return 204, None
        raise Falla(405, "METODO")

    # ---- lo que pregunta MediaMTX

    def permiso(self, p: dict[str, Any]) -> bool:
        """Transmite quien tenga la clave de esa señal. Leer y mandar, solo este mismo contenedor."""
        id_ = str(p.get("path", "")).removeprefix("vivo/")
        if p.get("action") in ("read", "api"):
            return p.get("ip") in ("127.0.0.1", "::1")
        s = self._senales.get(id_)
        clave = urllib.parse.parse_qs(str(p.get("query", ""))).get("pass", [str(p.get("password") or "")])[0]
        return p.get("action") == "publish" and s is not None and s.deja_entrar(clave)

    # ---- el reloj

    def _terminar(self, s: Senal) -> None:
        """Lo que falta cuando ya cerró: borrar si la cortaron, o armar la grabación. Aparte, porque se demora."""

        def hacer() -> None:
            if not s.por_borrar:
                return s.armar_grabacion()
            try:
                s.borrar()
                self._senales.pop(s.id, None)
            except FALLAS as e:
                log.warning("borrar_fallo", extra={"d": {"senal": s.id[:6], "motivo": str(e)[:200]}})

        threading.Thread(target=hacer, daemon=True).start()

    def mirar(self) -> None:
        ahora = time.time()
        try:
            self._llegan = self._puerta.transmitiendo()
            self.recibe, self._sin_responder = True, None
        except (OSError, ValueError, KeyError) as e:
            if self.recibe:
                log.warning("entrada_no_responde", extra={"d": {"motivo": str(e)[:200]}})
            self.recibe, self._sin_responder = False, self._sin_responder or ahora
            if ahora - self._sin_responder > AGUANTE:
                self._llegan = {}
        self._mirando = {k: f for k, f in self._mirando.items() if not f.done()}
        nuevos = {
            s.id: self._relojes.submit(self._mirar_una, s, self._llegan.get(s.id, ""), ahora)
            for s in list(self._senales.values())
            if s.id not in self._mirando
        }
        self._mirando |= nuevos
        wait(nuevos.values(), timeout=1)

    def _mirar_una(self, s: Senal, fuente: str, ahora: float) -> None:
        try:
            s.mirar(fuente, f"rtmp://127.0.0.1:1935/vivo/{s.id}", ahora)
            if s.vencio(ahora, self.c.espera):
                s.cerrar()
            elif s.abierta or s.terminando:
                return
            elif s.d["grabacion"] is not None and not s.por_borrar:
                self._senales.pop(s.id, None)  # si preguntan por ella, se lee del almacén
            elif ahora - s.armada > 60:  # el almacén falló la primera vez
                self._terminar(s)
        except Exception as e:  # lo de una no apaga el reloj de las demás
            motivo = f"{type(e).__name__}: {e}"[:200]
            log.warning("mirar_fallo", extra={"d": {"senal": s.id[:6], "motivo": motivo}})

    def vigilar(self) -> None:
        while True:
            self.mirar()
            time.sleep(MIRAR)


def _responde(empaque: Empaque, adentro: bool) -> type[BaseHTTPRequestHandler]:
    class Puerta(BaseHTTPRequestHandler):
        protocol_version, timeout = "HTTP/1.1", 30

        def _cuerpo(self) -> dict[str, Any]:
            largo = int(self.headers.get("Content-Length") or 0)
            if largo > 256_000:
                raise Falla(413, "MUY_GRANDE")
            dicho = json.loads(self.rfile.read(largo) or b"{}")
            if not isinstance(dicho, dict):
                raise ValueError
            return dicho

        def _contestar(self, estado: int, cuerpo: Any) -> None:
            datos = b"" if estado in (204, 401) else json.dumps(cuerpo).encode()
            self.send_response(estado)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(datos)))
            self.end_headers()
            self.wfile.write(datos)

        def _atender(self) -> None:
            try:
                cuerpo = self._cuerpo()
                if adentro:
                    return self._contestar(200 if empaque.permiso(cuerpo) else 401, {})
                quien = self.headers.get("Authorization", "")
                if not hmac.compare_digest(quien.encode(), f"Bearer {empaque.c.llave}".encode()):
                    return self._contestar(401, None)
                self._contestar(*empaque.atender(self.command, self.path, cuerpo))
            except Falla as e:
                self._contestar(e.estado, e.cuerpo)
            except ValueError:
                self._contestar(400, {"error": "NO_SE_ENTIENDE"})
            except (*FALLAS, urllib.error.URLError) as e:
                log.warning("fallo", extra={"d": {"motivo": str(e)[:200]}})
                self._contestar(503, {"error": "NO_DISPONIBLE"})

        do_GET = do_POST = do_PUT = do_DELETE = _atender

        def log_message(self, *_: Any) -> None:
            return None

    return Puerta


def servir(empaque: Empaque, donde: tuple[str, int], adentro: bool = False) -> ThreadingHTTPServer:
    s = ThreadingHTTPServer(donde, _responde(empaque, adentro))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s
