"""Lo mismo que `medir.py`, con el en vivo propio ya montado en internet. La cámara inventada y las pantallas corren
aquí, en Chrome; la sala, la mezcla, el empaque, R2, Cloudflare y Mux son los de verdad. Todo se pide por la API, con la
sesión de un rifador de prueba. Las cifras y las metas son las de `medir.py`.

    python video/pruebas/medir_internet.py sesion rifador  # abre una ventana para ingresar y guarda la sesión
    python video/pruebas/medir_internet.py normal          # demora de los dos caminos, por dónde se va, y la red
    python video/pruebas/medir_internet.py internet        # el rifador se queda 20 s sin internet
    python video/pruebas/medir_internet.py red             # la gente se queda con mala red y después mejora
    python video/pruebas/medir_internet.py cortar          # lo corta Clover desde el panel
    python video/pruebas/medir_internet.py caida mezcla    # o `empaque`, o `sala`: avisa cuándo parar la tarea
    python video/pruebas/medir_internet.py sesion cerrar   # cierra las sesiones guardadas y borra los archivos

Con un número al final lo repite y resume cada cifra con su meta: `medir_internet.py normal 10`.

Variables de ambiente:

- `CLOVER_RIFA`: el código de la rifa de prueba, en venta y del rifador de prueba. La gente la ve mientras se mide.
- `CLOVER_SESION_RIFADOR`: en qué archivo está, o va a quedar, la sesión del rifador. Siempre fuera del repositorio.
- `CLOVER_SESION_PANEL`: solo para `cortar`, la de alguien del panel que pueda cortar. Se vence a los 15 minutos.
- `CLOVER_SESION_REVISOR`: para repetir `cortar`, la de OTRA persona del panel, que levanta el corte. Sin ella, el
  rifador de prueba queda sin poder salir.
- `CLOVER_HORA_CAIDA`: solo para `caida`, el archivo donde se escribe a qué hora paró la tarea. Mientras espera, al lado
  hay otro que termina en `.aviso`.
- `CLOVER_DOMINIO`: `goclover.app` si no se dice otra cosa. `CLOVER_REGISTROS` y `CLOVER_TURNO`: como en `medir.py`.
- `CLOVER_SALA`: el nombre de la sala propia, si no es `sala.` y el dominio. En la copia de ensayo, `sala.goclover.app`.

Las sesiones nunca se escriben en pantalla ni van como argumento. No avisa a los seguidores, esconde la grabación al
terminar y no prende ni apaga nada en Amazon. Cada corrida sale también por Mux, que la cobra.
"""

import contextlib
import json
import os
import statistics
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from collections import Counter
from collections.abc import Callable
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, ClassVar
from urllib.parse import quote, unquote, urljoin, urlsplit

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))

from medir import AVISO, INTENTO, LATIDO, RESULTADO, Ensayo, al_dia, anota, di, dos_hilos, firme, red, repetir, salto  # noqa: E402

DOMINIO = os.environ.get("CLOVER_DOMINIO", "goclover.app")
API, ORIGEN = f"https://api.{DOMINIO}", f"https://{DOMINIO}"
SALA = os.environ.get("CLOVER_SALA") or f"sala.{DOMINIO}"
# Como la web de compradores (`video-en-vivo.tsx`); lo revisa `test_medir_internet.py`.
WEB = {
    "propio": {"maxLiveSyncPlaybackRate": 1.1, "liveSyncDurationCount": 3.5, "liveSyncOnStallIncrease": 0, "atraso": 10},
    "mux": {"maxLiveSyncPlaybackRate": 1.1},
}
ARRANQUE = 75  # lo que la API espera a una mezcla recién empezada antes de darla por mala (`estudio.py`)
CAE = {"empaque": ("propio",), "sala": ("propio", "mux"), "mezcla": ()}  # de la mezcla no se sabe cuál: se mira
COOKIE = {
    "rifador": ("rifadores", "__Host-clover_rifador"),
    "panel": ("panel", "clover_panel_sesion"),
    "revisor": ("panel", "clover_panel_sesion"),
}


# ---- pedir por internet


class Visto:
    """Una respuesta y entre qué horas de este computador llegó."""

    def __init__(self, estado: int, cabeceras: Any, cuerpo: bytes, pedido: float, llego: float) -> None:
        self.estado, self.cabeceras, self.cuerpo, self.pedido, self.llego = estado, cabeceras, cuerpo, pedido, llego

    def hora(self, cual: str) -> float | None:
        try:
            return parsedate_to_datetime(self.cabeceras.get(cual) or "").timestamp()
        except ValueError:
            return None


class _SinDesvios(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_: Any) -> None:
        return None


_CON_SESION = urllib.request.build_opener(_SinDesvios)  # si la mandan a otra dirección, la sesión no va
# Con el origen de la web: la red guarda aparte lo que se pide sin él, y eso no es lo que ve la gente.
_PUBLICAS = {"Origin": ORIGEN, "User-Agent": "Mozilla/5.0 (compatible; clover-ensayo)"}


def pedir(url: str, metodo: str = "GET", token: str = "", cuerpo: Any = None, espera: float = 10) -> Visto:
    cabeceras = {**_PUBLICAS, **({"Authorization": f"Bearer {token}"} if token else {})}
    datos = None if cuerpo is None else json.dumps(cuerpo).encode()
    if datos is not None:
        cabeceras["Content-Type"] = "application/json"
    pedido = urllib.request.Request(url, datos, cabeceras, method=metodo)  # noqa: S310
    abrir, desde = _CON_SESION.open if token else urllib.request.urlopen, time.time()
    try:
        with abrir(pedido, timeout=espera) as r:
            return Visto(r.status, r.headers, r.read(), desde, time.time())
    except urllib.error.HTTPError as e:
        return Visto(e.code, e.headers, e.read(), desde, time.time())


class FallaApi(RuntimeError):
    def __init__(self, ruta: str, visto: Visto) -> None:
        error: dict[str, Any] = {}
        with contextlib.suppress(ValueError, AttributeError, TypeError):
            error = json.loads(visto.cuerpo)["error"]
        self.estado, self.codigo = visto.estado, str(error.get("codigo", ""))
        super().__init__(f"{ruta} respondió {visto.estado} {self.codigo}: {error.get('mensaje', '')}")


class Cuenta:
    """La API con la sesión de una persona. Sin sesión, como cualquiera."""

    def __init__(self, base: str, token: str = "") -> None:
        self._base, self._token = base, token

    def __call__(self, metodo: str, ruta: str, cuerpo: Any = None, espera: float = 40) -> Any:
        v = pedir(self._base + ruta, metodo, self._token, cuerpo, espera)
        if v.estado >= 300:
            raise FallaApi(f"{metodo} {ruta}", v)
        return json.loads(v.cuerpo) if v.cuerpo else None


def archivo_de(variable: str, para: str) -> Path:
    if not os.environ.get(variable):
        raise SystemExit(f"Falta {variable}: {para}.")
    ruta = Path(os.environ[variable]).resolve()
    if ruta.is_relative_to(AQUI.parents[1]):
        raise SystemExit(f"{variable} tiene que quedar fuera del repositorio: una sesión no se puede subir.")
    return ruta


def archivo_sesion(quien: str) -> Path:
    return archivo_de(f"CLOVER_SESION_{quien.upper()}", f"en qué archivo queda la sesión de {quien}")


def cuenta(quien: str, base: str = API) -> Cuenta:
    ruta = archivo_sesion(quien)
    token = ruta.read_text("utf-8").strip() if ruta.exists() else ""
    if not token or not token.isascii() or any(c.isspace() for c in token):
        raise SystemExit(f"No hay una sesión de {quien}. Corre `medir_internet.py sesion {quien}` e ingresa.")
    return Cuenta(base, token)


def sesion(quien: str) -> int:
    """La persona ingresa en la ventana, como siempre; de ahí se toma la sesión. Nadie copia ni pega nada."""
    from navegador import Navegador

    if quien == "cerrar":
        for cual in COOKIE:
            if os.environ.get(f"CLOVER_SESION_{cual.upper()}") and archivo_sesion(cual).exists():
                try:
                    cuenta(cual)("DELETE", "/acceso/sesiones/actual")
                except FallaApi as e:
                    if e.estado != 401:  # 401: ya no servía
                        raise
                archivo_sesion(cual).unlink()
                di(f"sesión de {cual} cerrada")
        return 0
    (sitio, nombre), archivo = COOKIE[quien], archivo_sesion(quien)
    with Navegador(ventana=f"https://{sitio}.{DOMINIO}") as n:
        di(f"ingresa en la ventana que se abrió, con la cuenta de {quien}; se cierra sola (10 minutos)")
        fin = time.time() + 600
        while time.time() < fin:
            time.sleep(2)
            for c in n.cookies():
                if c["name"] != nombre or not c["domain"].lstrip(".").endswith(DOMINIO):
                    continue
                with contextlib.suppress(FallaApi):  # todavía no sirve
                    Cuenta(API, unquote(c["value"]))("GET", "/usuarios/yo")
                    archivo.parent.mkdir(parents=True, exist_ok=True)
                    with open(os.open(archivo, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
                        f.write(unquote(c["value"]))
                    di(f"sesión de {quien} guardada en {archivo}")
                    return 0
    di("nadie ingresó")
    return 1


# ---- el estudio, por la API


class PorLaApi:
    """Lo que `Ensayo` le pide al estudio, pedido como lo pide la web de rifadores."""

    def __init__(self, base: str, rifa: str, rifador: Cuenta, panel: Any = None, revisor: Any = None) -> None:
        self.rifa, self.rifador, self.panel, self.revisor = rifa.strip().upper(), rifador, panel, revisor
        self._gente, self._ruta = Cuenta(base), f"/rifas/{quote(self.rifa)}/en-vivo"
        self._permiso: dict[str, str] | None = None
        self.abierto, self.cortado = False, ""

    def mio(self, metodo: str = "GET", ruta: str = "", cuerpo: Any = None) -> Any:
        return self.rifador(metodo, f"/rifador{self._ruta}{ruta}", cuerpo)

    def exigir_libre(self) -> None:
        """Antes de tocar nada: la rifa no tiene un en vivo de verdad y las sesiones sirven."""
        v = self.mio()
        if v["estado"] != "nada" or not v["puede"]:
            porque = (v["por_que_no"] or {}).get("texto") or f"esa rifa ya tiene un en vivo ({v['estado']})"
            raise SystemExit(f"No se puede medir con {self.rifa}: {porque}")
        if self.panel:
            self.panel("GET", "/admin/en-vivos?filtro=ahora")
        if self.revisor and self.revisor("GET", "/usuarios/yo")["id"] == self.panel("GET", "/usuarios/yo")["id"]:
            raise SystemExit("Quien levanta el corte tiene que ser otra persona, no quien lo hizo.")

    def sala(self) -> dict[str, str]:
        return dict(self.mio("POST", "/sala"))

    def donde(self, permiso: dict[str, str]) -> str:
        return "propia" if urlsplit(permiso["url"]).hostname == SALA else "repuesto"

    def abrir(self) -> dict[str, Any]:
        self.abierto = True  # aunque se pierda la respuesta: al final se mira y se cierra
        self._permiso = self.sala()
        return {"donde": self.donde(self._permiso)}

    def permiso(self, _: dict[str, Any], __: str) -> dict[str, str]:
        listo, self._permiso = self._permiso, None
        return listo or self.sala()

    def salir(self, datos: dict[str, Any], _: int) -> dict[str, Any]:
        self.mio("POST", "/salir", {"avisar": False})
        return datos

    def latido(self) -> str:
        return str(self.mio("POST", "/latido")["estado"])

    def pulso(self) -> dict[str, Any]:
        return dict(self._gente("GET", f"{self._ruta}/pulso", espera=10))

    def caminos(self, _: Any = None) -> dict[str, dict[str, Any] | None]:
        p, salida = self.pulso(), dict.fromkeys(("propio", "mux"))
        for cual in ("video", "video_respaldo"):
            if p.get(cual):
                salida[p[f"{cual}_camino"]] = {"video": p[cual], "llega": p[f"{cual}_llega"]}
        return salida  # type: ignore[return-value]

    def en_el_panel(self) -> str:
        filas = self.panel("GET", "/admin/en-vivos?filtro=ahora&por_pagina=100")["items"]
        return next(str(f["id"]) for f in filas if f["rifa"]["codigo"] == self.rifa)

    def cortar(self, cual: str) -> None:
        self.cortado = cual
        self.panel(
            "POST", f"/admin/en-vivos/{cual}/corte", {"motivo_codigo": "otro", "motivo_detalle": "Ensayo del video"}
        )

    def cerrar(self, espera: float = 2) -> bool:
        """Lo que este ensayo abrió queda cerrado, y la grabación escondida. `False`: no se pudo confirmar."""
        cerrado = not self.abierto
        for _ in range(0 if cerrado else 15):
            try:
                estado = self.mio()["estado"]
                if cerrado := estado in ("nada", "programado"):
                    break
                self.mio(*(("DELETE",) if estado == "en_prueba" else ("POST", "/terminar")))
            except (FallaApi, OSError) as e:
                di("cerrar:", e)
            time.sleep(espera)
        if cerrado and self.abierto and not self.cortado:
            with contextlib.suppress(FallaApi, OSError):  # si no alcanzó a salir, no hay
                self.mio("PUT", "/grabacion", {"visible": False})
        if self.cortado and self.revisor:
            try:
                self.revisor("POST", f"/admin/en-vivos/{self.cortado}/levantar")
                di("otra persona levantó el corte: el rifador de prueba puede volver a salir")
            except (FallaApi, OSError) as e:
                di("no se levantó el corte, hazlo en el panel:", e)
        elif self.cortado:
            di("el rifador de prueba queda sin poder salir hasta que otra persona levante el corte en el panel")
        return cerrado


# ---- lo que corre al lado mientras se mide


class Ronda(threading.Thread):
    """Cada rato da una vuelta. Una que falla no la detiene, pero se dice."""

    cada = 1.0

    def __init__(self) -> None:
        super().__init__(daemon=True)
        self._fin, self._dicho = threading.Event(), ""

    def run(self) -> None:
        while not self._fin.wait(self.cada):
            self.una()

    def una(self) -> None:
        try:
            self.vuelta(time.time())
        except (RuntimeError, OSError, ValueError, KeyError) as e:
            if str(e) != self._dicho:
                self._dicho = str(e)
                di(f"{type(self).__name__.lower()}:", self._dicho[:200])

    def vuelta(self, ahora: float) -> None:
        raise NotImplementedError

    def parar(self) -> None:
        self._fin.set()
        if self.is_alive():
            self.join(60)


class Equipo(Ronda):
    """La página del rifador, con los tiempos de `transmision.ts`: avisa cada 8 segundos y, si pierde la sala, le da una
    oportunidad de volver sola y después pide otro permiso."""

    def __init__(self, e: PorLaApi, camara: Any) -> None:
        super().__init__()
        self.e, self.camara = e, camara
        self.sin_red, self.cierre, self.donde = False, "", ""
        self._caida, self._toca, self._esperas, self._fallos, self._dudosa = False, 0.0, 0, 0, 0.0

    def _cayo(self, cuando: float) -> None:
        self._caida, self._toca, self._esperas = True, cuando, 0

    def vuelta(self, ahora: float) -> None:
        if self.cierre:
            return
        if self.sin_red:
            return self._cayo(0)  # apenas vuelva la red se mira
        estado = self.camara.js("window.sala ? sala.state : 'disconnected'")
        if estado == "connected":
            if self._caida:
                self._caida, self._toca, self._fallos = False, 0, 0
                di("el equipo del rifador está otra vez en la sala", self.donde)
            self._dudosa = 0
            return self._latir(ahora) if ahora >= self._toca else None
        if not self._caida:
            self._dudosa = self._dudosa or ahora
            if estado == "signalReconnecting" and ahora - self._dudosa < 3:
                return None  # un tropiezo
            di("el equipo del rifador perdió la sala")
            return self._cayo(ahora + INTENTO)
        if ahora >= self._toca:
            self._toca = ahora + INTENTO
            self._volver(estado)

    def _latir(self, ahora: float) -> None:
        self._toca = ahora + LATIDO
        try:
            estado = self.e.latido()
            self._fallos = 0
        except (FallaApi, OSError):
            self._fallos += 1
            self._toca = ahora + (INTENTO if self._fallos > 1 else LATIDO)
            raise
        if estado not in ("en_prueba", "en_vivo", "reconectando"):
            self._cerro(estado)

    def _cerro(self, estado: str) -> None:
        self.cierre = estado
        di("el equipo del rifador supo que se cerró:", estado)
        self.camara.js("irse()", 10)

    def _volver(self, estado: str) -> None:
        suyo = self.e.mio()
        if suyo["estado"] not in ("en_prueba", "en_vivo", "reconectando"):
            return self._cerro(suyo["estado"])
        if estado != "disconnected" and self._esperas < 1:
            self._esperas += 1
            return
        with contextlib.suppress(RuntimeError, OSError):
            self.camara.js("irse()", 10)
        p = self.e.sala()
        self.donde = self.e.donde(p)
        di("el equipo del rifador pidió otro permiso; le dieron la sala", self.donde)
        self.camara.js(f"entrar({json.dumps(p['url'])}, {json.dumps(p['permiso'])})")


class Gente(Ronda):
    """La web no se queda mirando una imagen quieta: abre otra vez (`vigia-video.ts` y `esperaReintento`). Aquí siempre
    el mismo camino, para saber cuánto tarda cada uno; la de verdad se pasa al otro."""

    def __init__(self, e: PorLaApi, pantallas: dict[str, Any]) -> None:
        super().__init__()
        self.e, self.pantallas = e, pantallas
        self._visto: dict[str, dict[str, Any]] = {}

    def vuelta(self, ahora: float) -> None:
        for cual, p in self.pantallas.items():
            va, hay, dura = p.js(
                "(() => { const d = window.hls?.levels?.[hls.loadLevel]?.details;"
                " return [v.currentTime, d?.endSN ?? -1, d?.targetduration ?? 0] })()"
            )
            s = self._visto.setdefault(cual, self._nuevo(ahora, 0))
            if va != s["va"]:
                s |= {"va": va, "movio": ahora, "seguidas": s["seguidas"] + 1}
            if hay != s["hay"]:
                s |= {"hay": hay, "llego": ahora}
            sin_nuevo = min(9, max(5, dura * 2.5)) if dura else 9
            quieta = ahora - s["movio"] > (5 if s["seguidas"] > 1 else 10) or ahora - s["llego"] > sin_nuevo
            if not quieta:
                if ahora - s["desde"] > 15:
                    s["fallas"] = 0
            elif not s["toca"]:
                s["toca"] = ahora + min(25, 4 * 2 ** s["fallas"]) * 0.95
            elif ahora >= s["toca"]:
                c = self.e.caminos()[cual]
                if c:
                    p.js(f"ver({json.dumps(c['video'])}, {json.dumps(WEB[cual])})")
                self._visto[cual] = self._nuevo(ahora, s["fallas"] + 1)

    def _nuevo(self, ahora: float, fallas: int) -> dict[str, Any]:
        uno = dict.fromkeys(("movio", "llego", "desde"), ahora)
        return {**uno, "va": -1, "hay": -1, "seguidas": 0, "toca": 0.0, "fallas": fallas}


def hasta_cuando(lista: str) -> float | None:
    """Hasta qué hora llega el video de una lista propia: la última hora anotada más lo que dura lo que sigue."""
    _, hay, resto = lista.rpartition("#EXT-X-PROGRAM-DATE-TIME:")
    if not hay:
        return None
    hora, *lineas = resto.splitlines()
    return datetime.fromisoformat(hora).timestamp() + sum(
        float(x[8:].split(",")[0]) for x in lineas if x.startswith("#EXTINF:")
    )


class Red(Ronda):
    """Otra persona mirando lo propio: pide la lista dos veces por segundo y cada trozo nuevo dos veces. De ahí sale qué
    tan vieja llega la lista y qué sale de la red de Cloudflare sin ir al almacén."""

    cada = 0.5
    SALE = ("HIT", "STALE", "UPDATING")  # los demás le preguntan al almacén
    NO_GUARDA = ("DYNAMIC", "BYPASS", "NADA")

    def __init__(self, ver: str) -> None:
        super().__init__()
        self._base = f"{ver.rsplit('/', 1)[0]}/baja/"
        self._vistos: set[str] = set()
        self._bajo, self._alto, self._menor = float("-inf"), float("inf"), float("inf")
        self.edades: list[float] = []
        self.listas: Counter[str] = Counter()
        self.trozos: tuple[Counter[str], Counter[str]] = (Counter(), Counter())
        self.sin_permiso, self.atraso = 0, 0.0

    def _pedir(self, nombre: str) -> tuple[Visto, str]:
        v = pedir(self._base + nombre, espera=8)
        if v.estado != 200:
            raise RuntimeError(f"{nombre.split('?')[0]} respondió {v.estado}")
        self.sin_permiso += v.cabeceras.get("Access-Control-Allow-Origin") not in ("*", ORIGEN)
        if d := v.hora("Date"):  # viene sin decimales: cada respuesta acerca un poco más la diferencia de relojes
            self._bajo, self._alto = max(self._bajo, v.pedido - d - 1), min(self._alto, v.llego - d)
        return v, (v.cabeceras.get("cf-cache-status") or "NADA").upper()

    @property
    def corrido(self) -> float:
        """Cuánto va el reloj de este computador delante del de internet, en segundos."""
        bien = self._bajo <= self._alto and self._alto < float("inf")
        return (self._bajo + self._alto) / 2 if bien else 0.0

    def vuelta(self, ahora: float) -> None:
        v, de_donde = self._pedir("lista.m3u8")
        self.listas[de_donde] += 1
        escrita, ya = v.hora("Last-Modified"), v.hora("Date")
        if escrita and ya:
            self.edades.append(ya - escrita)
        elif v.cabeceras.get("Age"):
            self.edades.append(float(v.cabeceras["Age"]))
        lista = v.cuerpo.decode()
        if fin := hasta_cuando(lista):
            demora = v.llego - self.corrido - fin
            self._menor = min(self._menor, demora)
            self.atraso = demora - self._menor
        nuevos = [x for x in lista.splitlines() if x.endswith(".m4s") and x not in self._vistos]
        primeros = not self._vistos
        self._vistos.update(nuevos)
        for t in () if primeros else nuevos:
            for cuenta_ in self.trozos:
                cuenta_[self._pedir(t)[1]] += 1

    def decir(self, con_meta: bool = True) -> None:
        primera, segunda = self.trozos
        todos = self.listas + primera + segunda
        if not self.edades or not segunda:
            return di("la red: no se alcanzó a medir", dict(todos))
        salen = 100 * sum(todos[k] for k in self.SALE) / todos.total()
        otra_vez = 100 * (1 - sum(segunda[k] for k in self.SALE) / segunda.total())
        di(
            f"la red: la lista llega con {statistics.median(self.edades):.0f} s (máximo {max(self.edades):.0f}) "
            f"{dict(self.listas)}; trozos, la primera vez {dict(primera)} y la segunda {dict(segunda)}; "
            f"{salen:.0f} % de estos pedidos no llegó al almacén (con más gente sube)"
        )
        if self.sin_permiso:
            di(f"la red: {self.sin_permiso} respuestas no le dan permiso a {ORIGEN} (CORS): la web no las puede abrir")
        if con_meta:
            anota("red: edad de la lista", max(self.edades), 4)
            anota("red: trozos que la segunda vez van al almacén (%)", otra_vez, 1)
            no_guarda = 100 * sum(todos[k] for k in self.NO_GUARDA) / todos.total()
            anota("red: pedidos que no se guardan (%)", no_guarda, 0)


# ---- el ensayo


class EnInternet(Ensayo):
    HOY: ClassVar[dict[str, dict[str, Any]]] = WEB

    def __init__(self, estudio: PorLaApi, navegador: Any, sin_internet: bool = False) -> None:
        super().__init__(estudio, navegador)
        if sin_internet:
            self.camara.internet(True)
        self.equipo = Equipo(estudio, self.camara)
        self.gente = Gente(estudio, self.pantallas)
        self.red: Red | None = None
        self.salio = 0.0

    def entrar(self) -> None:
        super().entrar()
        self.equipo.donde = self.datos["donde"]
        if self.datos["donde"] != "propia":
            raise RuntimeError("La API dio la sala de repuesto: lo propio no está encendido o no responde.")
        self.equipo.start()

    def llegadas(self) -> set[str]:
        self.salio = self.salio or time.time()
        if self.equipo.cierre:
            raise RuntimeError(f"Se cerró antes de llegar: {self.equipo.cierre}")
        c = self.e.caminos()
        return {n for k, n in (("propio", "propio activo"), ("mux", "Mux activa")) if c[k] and c[k]["llega"]}

    def abrir_pantallas(self, propuesta: bool) -> None:
        super().abrir_pantallas(propuesta)
        self.red = Red(self.enlaces()["propio"])
        self.red.start()

    def atraso_ms(self) -> int:
        """Cuánto más tarde que en su mejor momento se está publicando."""
        return round(1000 * self.red.atraso) if self.red else 0

    def cuidar(self) -> dict[str, Any]:
        """De cuidar se encarga `equipo`; aquí solo se mira cómo va."""
        vistos = {k: bool(c and c["llega"]) for k, c in self.e.caminos().items()}
        return {"caminos": vistos, "sala": self.equipo.donde}

    def asentar(self) -> None:
        self.mirar(max(10, self.salio + ARRANQUE - time.time()))

    def por_donde_se_va(self, segundos: float = 15) -> None:
        """Desde afuera se ven tres partes: hasta que entra al empaque, hasta que se puede bajar, y el reproductor."""
        p = self.e.sala()
        dentro = self.n.abrir("/pantalla")
        dentro.js(f"verSala({json.dumps(p['url'])}, {json.dumps(p['permiso'])})")
        muestras, fin = [], time.time() + segundos
        while time.time() < fin:
            # `playingDate`: a qué hora le entró al empaque lo que se está viendo.
            muestras.append(
                self.pantallas["propio"].js(
                    "hls.playingDate ? [Date.now() - hls.playingDate, hls.latency * 1000] : null"
                )
            )
            time.sleep(0.5)
        en_sala = [v - c for c, v in dentro.js("cuadros")]
        dentro.cdp("Page.close")
        total = [v - c for c, v in self.pantallas["propio"].js("cuadros.slice(-300)")]
        muestras = [m for m in muestras if m]
        if not muestras or not en_sala or not total or self.red is None:
            return di("no se pudo saber por dónde se va", len(muestras), len(en_sala), len(total))
        t, s = statistics.median(total) / 1000, statistics.median(en_sala) / 1000
        desde_empaque = statistics.median(m[0] for m in muestras) / 1000 - self.red.corrido
        reproductor = statistics.median(m[1] for m in muestras) / 1000
        di(
            f"por dónde se va (propio): hasta entrar al empaque {t - desde_empaque:.2f} s (ir y volver de la sala son "
            f"{s:.2f}); empaque, R2 y red {desde_empaque - reproductor:.2f} s (1 es el trozo); reproductor "
            f"{reproductor:.2f} s; total {t:.2f} s. Reloj de aquí corrido {self.red.corrido * 1000:.0f} ms"
        )

    def volvieron(self, corte: float, *cuales: str) -> None:
        self.volvio(corte, *cuales, tope=300)
        for cual in cuales:
            cuadros = self.pantallas[cual].js("cuadros")
            if (hueco := salto(cuadros, corte)) and (volvio := firme(cuadros, hueco[1])) is not None:
                anota(f"{cual}: imagen quieta", volvio - hueco[0], 30)

    def los_que_cayeron(self, corte: float, tope: float = 90) -> list[str]:
        """A cuáles se les congeló la imagen: con las mezclas no se sabe de antemano."""
        while True:
            cayeron = []
            for cual, p in self.pantallas.items():
                cuadros = p.js("cuadros")
                if salto(cuadros, corte) or not cuadros or time.time() - cuadros[-1][1] / 1000 > 4:
                    cayeron.append(cual)
            if cayeron or time.time() > corte + tope:
                return cayeron
            time.sleep(1)

    def cerrar(self) -> bool:
        for r in (self.gente, self.red, self.equipo):
            if r:
                r.parar()
        listo = self.e.cerrar()
        with contextlib.suppress(RuntimeError, OSError):
            self.camara.js("irse()", 10)
        return listo


def normal(x: EnInternet) -> None:
    x.mirar(40)
    x.red.decir()  # type: ignore[union-attr]
    x.por_donde_se_va()
    x.fotos()
    di("si se atrasa (diez segundos en pausa), ¿se pone al día?")
    al_dia(x)
    di(x.cuidar())


def internet(x: EnInternet) -> None:
    x.mirar(10)
    x.gente.start()
    corte = time.time()
    x.equipo.sin_red = True
    x.camara.internet(False)
    time.sleep(20)
    x.camara.internet(True)
    x.equipo.sin_red = False
    di("el rifador estuvo 20 s sin internet")
    x.volvieron(corte, *x.pantallas)
    x.mirar(10)
    di(x.cuidar())


def abre(url: str) -> bool:
    """Solo deja de abrir si contestan que no: que a este computador le falle la red no cuenta."""
    try:
        v = pedir(url, espera=5)
    except OSError:
        return True
    return not 400 <= v.estado < 500 or v.estado == 429


def directos(caminos: dict[str, str]) -> dict[str, list[str]]:
    """Las direcciones que alguien pudo copiar: las listas y el último trozo de cada camino. Ya deben abrir."""
    salida = {}
    for cual, url in caminos.items():
        salida[cual] = [url]
        while url:
            v = pedir(url)
            if v.estado != 200:
                raise RuntimeError(f"Antes de cortar, {cual} ya respondía {v.estado}.")
            lineas = (
                [x for x in v.cuerpo.decode().splitlines() if x and not x.startswith("#")] if ".m3u8" in url else []
            )
            url = urljoin(url, lineas[0 if "#EXTINF" not in v.cuerpo.decode() else -1]) if lineas else ""
            salida[cual] += [url] if url else []
    return salida


def hasta_que_no_abran(ver: dict[str, list[str]], t: float, tope: float = 90, quietos: float = 5) -> dict[str, float]:
    """A los cuántos segundos abrió cada camino por última vez. Tiene que pasar un rato sin que vuelva a abrir ninguno
    de sus enlaces: las copias de la red no se borran todas al tiempo."""
    ultima = dict.fromkeys(ver, t)
    while time.time() - t < tope:
        for cual, urls in ver.items():
            if any([abre(u) for u in urls]):
                ultima[cual] = time.time()
        if all(time.time() - u > quietos for u in ultima.values()):
            break
        time.sleep(0.3)
    return {c: u - t if time.time() - u > quietos else 999.0 for c, u in ultima.items()}


def cortar(x: EnInternet) -> None:
    x.mirar(10)
    x.red.decir(con_meta=False)  # type: ignore[union-attr]
    cual, ver = x.e.en_el_panel(), directos(x.enlaces())
    di("se van a probar", {c: len(u) for c, u in ver.items()}, "direcciones")
    t = time.time()
    x.e.cortar(cual)
    di(f"cortar respondió en {time.time() - t:.1f} s")
    for c, tardo in hasta_que_no_abran(ver, t).items():
        di(
            f"{c}: el enlace directo abrió por última vez a los {tardo:.1f} s"
            if tardo < 999
            else f"{c}: sigue abriendo"
        )
        anota(f"{c}: deja de abrir", tardo, 10)
    for c, p in x.pantallas.items():
        di(f"{c}: la pantalla mostró cuadros hasta {p.js('cuadros.at(-1)[1]') / 1000 - t:.1f} s después")


def leer_hora(texto: str) -> float | None:
    """Segundos desde 1970, o como la escribe Amazon: `2027-01-01T21:30:12.123000-05:00`. Sin zona no se acepta."""
    try:
        return float(texto)
    except ValueError:
        pass
    try:
        hora = datetime.fromisoformat(texto.strip())
    except ValueError:
        return None
    return hora.timestamp() if hora.tzinfo else None


def esperar_hora(pieza: str, corrido: Callable[[], float], tope: float = 900, cada: float = 1) -> float:
    """Pide parar la tarea y espera la hora en que paró. Un archivo de antes no cuenta."""
    dicho = os.environ.get("CLOVER_HORA_CAIDA") or str(Path(tempfile.gettempdir(), "clover-hora-caida.txt"))
    archivo, desde = Path(dicho), time.time()
    aviso = archivo.with_name(archivo.name + ".aviso")
    aviso.write_text(pieza, encoding="utf-8")
    di(AVISO, f"para UNA tarea de {pieza} AHORA. Cuando pare, escribe en {archivo} su executionStoppedAt (con la zona)")
    try:
        while time.time() - desde < tope:
            if archivo.exists() and archivo.stat().st_mtime >= desde:
                hora = leer_hora(archivo.read_text("utf-8-sig"))
                if hora is not None:
                    hora += corrido()
                    if not desde - 5 <= hora <= time.time() + 5:
                        raise RuntimeError("La hora del archivo no es la de esta caída.")
                    return hora
            time.sleep(cada)
    finally:
        aviso.unlink(missing_ok=True)
    raise RuntimeError("No llegó la hora de la caída.")


def caida(x: EnInternet, pieza: str) -> None:
    x.asentar()
    x.gente.start()
    corte = esperar_hora(pieza, lambda: x.red.corrido if x.red else 0.0)
    di(f"{pieza}: paró hace {time.time() - corte:.0f} s")
    cayeron = list(CAE[pieza]) or x.los_que_cayeron(corte)
    if cayeron:
        x.volvieron(corte, *cayeron)
    else:
        di("a ninguna pantalla se le congeló la imagen")
    for cual in x.pantallas:
        if cual not in cayeron:
            x.sin_enterarse(cual, corte)
    x.mirar(10)
    di(x.cuidar())


def correr(cual: Callable[..., None], *mas: str) -> int:
    from navegador import Navegador

    corta = cual is cortar
    revisor = cuenta("revisor") if corta and os.environ.get("CLOVER_SESION_REVISOR") else None
    rifa = os.environ.get("CLOVER_RIFA") or ""
    if not rifa:
        raise SystemExit("Falta CLOVER_RIFA: el código de la rifa de prueba.")
    e = PorLaApi(API, rifa, cuenta("rifador"), cuenta("panel") if corta else None, revisor)
    e.exigir_libre()
    turno = os.environ.get("CLOVER_TURNO")
    dos_hilos()
    listo = False
    try:
        if turno:
            Path(turno).touch()
        with Navegador(origen=ORIGEN) as n:
            x = EnInternet(e, n, sin_internet=cual is internet)
            try:
                x.al_aire(propuesta=False)
                cual(x, *mas)
                print("RESULTADO", json.dumps(RESULTADO), flush=True)
            finally:
                listo = x.cerrar()
    finally:
        if turno:
            Path(turno).unlink(missing_ok=True)
        di(
            "todo apagado"
            if listo
            else f"OJO: no se confirmó que el en vivo de {rifa} quedara cerrado; míralo en el panel"
        )
    return 0 if listo else 1


def main(args: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    veces = int(args.pop()) if len(args) > 1 and args[-1].isdigit() else 0
    que, mas = (args[0] if args else ""), args[1:]
    if que == "sesion" and len(mas) == 1 and mas[0] in (*COOKIE, "cerrar"):
        return sesion(mas[0])
    cual = {f.__name__: f for f in (normal, internet, red, cortar, caida)}.get(que)
    if cual is None or (len(mas) != 1 or mas[0] not in CAE if cual is caida else mas):
        print(__doc__)
        return 2
    if not veces:
        return correr(cual, *mas)
    if cual is cortar and veces > 1 and not os.environ.get("CLOVER_SESION_REVISOR"):
        raise SystemExit(
            "Para repetir `cortar` hace falta CLOVER_SESION_REVISOR: después de un corte no se puede salir."
        )
    fin = repetir(que, veces, *mas, programa=__file__)
    di("el en vivo propio sigue prendido en Amazon y se cobra por hora: apágalo con Encender=no si ya terminaste")
    return fin


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
