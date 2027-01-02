"""Cámara inventada → sala → mezcla → empaque propio y Mux (señal gratis) → una pantalla por cada camino, y qué pasa
cuando algo se cae.

Desde `backend/`, con las llaves de Mux en su `.env`:

    .venv/Scripts/python ../video/pruebas/medir.py normal   # demora de los dos caminos, por dónde se va, y procesador
    .venv/Scripts/python ../video/pruebas/medir.py internet # el rifador se queda 20 s sin internet
    .venv/Scripts/python ../video/pruebas/medir.py sala     # se apaga la sala: sigue en una de repuesto, también local
    .venv/Scripts/python ../video/pruebas/medir.py mezcla_mux     # se apaga de golpe la mezcla que va a Mux
    .venv/Scripts/python ../video/pruebas/medir.py mezcla_propia  # o la que va al empaque: la otra no se entera
    .venv/Scripts/python ../video/pruebas/medir.py empaque  # se apaga el empaque de golpe
    .venv/Scripts/python ../video/pruebas/medir.py red      # la gente se queda con mala red y después mejora
    .venv/Scripts/python ../video/pruebas/medir.py cortar   # lo corta Clover
    .venv/Scripts/python ../video/pruebas/medir.py dos      # entra una segunda cámara a la imagen
    .venv/Scripts/python ../video/pruebas/medir.py doble    # por qué una sola mezcla con dos destinos se caía completa
    .venv/Scripts/python ../video/pruebas/medir.py directa  # sin Chrome: la cámara sola, para comparar procesador

Con un número al final lo repite y resume cada cifra con su meta: `medir.py empaque 10`. Entre una y otra espera a que
el computador esté por debajo del 70 %, y se detiene si alguna no deja todo apagado.

Levanta lo suyo con llaves nuevas y al terminar cierra las señales y los contenedores. La sala de LiveKit en la nube
nunca se usa. Cada corrida dura de 2 a 4 minutos; la señal gratis se corta a los 5.

Nunca pasa de 6 hilos: los contenedores van en 4 y Chrome, con este programa, en 2. Si `CLOVER_TURNO` dice un archivo,
existe mientras se mide, para que otros esperen.
"""

import base64
import contextlib
import ctypes
import itertools
import json
import os
import re
import secrets
import statistics
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, ClassVar

AQUI = Path(__file__).resolve().parent
sys.path[:0] = [str(Path.cwd()), str(AQUI)]
PROYECTO, REPUESTO = "clover-ensayo", "clover-ensayo-repuesto"
SALA, EMPAQUE, ARCHIVOS, *MEZCLAS = (f"{PROYECTO}-{x}-1" for x in ("sala", "empaque", "archivos", "mezcla", "mezcla2"))
INTENTO, LATIDO = 4, 8  # cada cuánto insiste y avisa `transmision.ts`; en cada aviso la API cuida lo que falte
T0 = time.time()
# Lo que se propone para el reproductor: el propio a 3,5 s, Mux a lo que pide su lista, y que se ponga al día.
PROPUESTA = {"propio": {"liveSyncDurationCount": 3.5, "liveSyncOnStallIncrease": 0, "atraso": 10}, "mux": {"liveSyncDurationCount": None}}
AL_DIA = {"maxLiveSyncPlaybackRate": 1.2}
AVISO = "AVISO:"  # lo que una persona tiene que ver de una vez, aunque se esté repitiendo


def di(*que: Any) -> None:
    print(f"{time.time() - T0:6.1f} s ", *que, flush=True)


RESULTADO: dict[str, tuple[float, float | None]] = {}


def anota(nombre: str, valor: float, meta: float | None = None) -> None:
    """Una cifra para el resumen. `meta`: el máximo que se acepta."""
    RESULTADO[nombre] = (round(valor, 1), meta)


def docker(*a: str, **ambiente: str) -> str:
    r = subprocess.run(  # noqa: S603
        ["docker", *a],  # noqa: S607
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env={**os.environ, **ambiente},
        check=False,
    )
    if r.returncode:
        raise RuntimeError(f"docker {a[:4]}: {r.stderr[-300:]}")
    return r.stdout.strip()


def carga() -> str:
    """Qué tan ocupado está el computador: con otros programas al 100 % todo sale más lento."""
    orden = ["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).LoadPercentage"]
    return subprocess.run(orden, capture_output=True, text=True, check=False).stdout.strip() + " %"  # noqa: S603


def compose(proyecto: str, llaves: dict[str, str], *orden: str) -> None:
    docker("compose", "-p", proyecto, "-f", str(AQUI.parent / "compose.yaml"), *orden, **llaves)


def que_conteste(url: str, tope: float = 60) -> None:
    """La sala no tiene revisión de salud en `compose.yaml`: recién encendida, Docker acepta la llamada y la corta."""
    hasta = time.time() + tope
    while time.time() < hasta:
        with contextlib.suppress(OSError), urllib.request.urlopen(url, timeout=3):
            return
        time.sleep(1)
    raise RuntimeError("La sala no encendió.")


def dijo(contenedor: str, *mas: str) -> str:
    """Sus registros, sin claves de transmisión."""
    r = subprocess.run(["docker", "logs", "-t", *mas, contenedor], capture_output=True, check=False)  # noqa: S603, S607
    dicho = re.sub(r"(rtmps?://[^/\s\"]+/)[^\s\",\]]+", r"\1***", (r.stdout + r.stderr).decode(errors="replace"))
    return re.sub(r"pass=[\w-]+", "pass=***", dicho)


def registros(proyecto: str) -> None:
    """Si `CLOVER_REGISTROS` dice una carpeta, los deja ahí."""
    carpeta = os.environ.get("CLOVER_REGISTROS")
    for c in docker("ps", "-a", "--format", "{{.Names}}", "--filter", f"name=^{proyecto}-").split() if carpeta else []:
        Path(carpeta, f"{c}.log").write_text(dijo(c), encoding="utf-8")


def llaves(ip: str) -> dict[str, str]:
    return {
        "CLOVER_SALA_IP": ip,
        "CLOVER_SALA_URL": f"ws://{ip}:7880",
        "CLOVER_SALA_URL_INTERNA": f"http://{ip}:7880",
        "CLOVER_SALA_LLAVE": f"ensayo{secrets.token_hex(4)}",
        "CLOVER_SALA_SECRETO": secrets.token_hex(32),
        "CLOVER_VIDEO_URL": "http://127.0.0.1:8090",
        "CLOVER_VIDEO_LLAVE": secrets.token_hex(32),
    }


# ---- procesador


class Gasto:
    """Núcleos de verdad (lo que contó el sistema) y, al lado, lo que dice `docker stats`."""

    def __init__(self, *contenedores: str) -> None:
        self.de = contenedores
        self.antes, self.t = {c: self._uso(c) for c in contenedores}, time.time()
        self.vistos: dict[str, list[tuple[float, str]]] = {c: [] for c in contenedores}
        self.cargas = [carga()]

    @staticmethod
    def _uso(c: str) -> float:
        ver = "cat /sys/fs/cgroup/cpuacct/cpuacct.usage 2>/dev/null || cat /sys/fs/cgroup/cpu.stat"
        dicho = docker("exec", c, "sh", "-c", ver).split()
        return int(dicho[0]) / 1e9 if len(dicho) == 1 else int(dicho[1]) / 1e6

    def mirar(self) -> None:
        for linea in docker(
            "stats", "--no-stream", "--format", "{{.Name}} {{.CPUPerc}} {{.MemUsage}}", *self.de
        ).splitlines():
            nombre, cpu, memoria = linea.split(" ", 2)
            self.vistos[nombre].append((float(cpu.rstrip("%")) / 100, memoria.split(" /")[0]))

    def decir(self) -> None:
        di("computador ocupado al empezar y al terminar:", *self.cargas, carga())
        for c in self.de:
            nucleos = (self._uso(c) - self.antes[c]) / (time.time() - self.t)
            muestras = [v[0] for v in self.vistos[c]] or [0]
            di(
                f"{c}: {nucleos:.2f} núcleos en promedio; docker stats {statistics.median(muestras):.2f} "
                f"(máximo {max(muestras):.2f}, {len(muestras)} muestras); memoria {self.vistos[c][-1][1]}"
            )


def sin_internet(segundos: int) -> None:
    """Corta de verdad lo que entra de este computador a la sala. La mezcla, que va por dentro, sigue."""
    sala = SALA
    puerta = docker("inspect", "-f", "{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}", sala)
    nada = f"blackhole {puerta}/32"
    orden = f"ip route add {nada}; sleep {segundos}; ip route del {nada}"
    docker(
        "run", "--rm", "--network", f"container:{sala}", "--cap-add", "NET_ADMIN", "redis:7-alpine", "sh", "-c", orden
    )


def matar(contenedor: str) -> float:
    """De golpe. Devuelve cuándo se apagó: con el computador cargado, la orden se demora en volver."""
    docker("kill", contenedor)
    cuando = docker("inspect", "-f", "{{.State.FinishedAt}}", contenedor)
    return datetime.fromisoformat(cuando).timestamp()


# ---- lo que hace el equipo del rifador y lo que ve la gente


def salto(cuadros: list[list[float]], corte: float) -> tuple[float, float, float] | None:
    """El primer hueco que dejó el corte: cuándo se congeló, cuándo volvió y cuánta cámara se perdió, en segundos. Lo de
    antes del corte sigue saliendo unos segundos: se busca en la hora de la cámara."""
    for (c1, v1), (c2, v2) in itertools.pairwise(cuadros):
        if c2 > corte * 1000 and c2 - c1 > 4_000:
            return v1 / 1000, v2 / 1000, (c2 - c1) / 1000
    return None


def firme(cuadros: list[list[float]], desde: float, calma: float = 10) -> float | None:
    """Desde cuándo la imagen anda de verdad: si antes de `calma` segundos se congela otra vez (2 s o más), no había
    vuelto. `None` si todavía no se sabe."""
    for (_, a), (_, b) in itertools.pairwise(x for x in cuadros if x[1] >= desde * 1000):
        if a / 1000 - desde >= calma:
            break
        if b - a >= 2_000:
            desde = b / 1000
    return desde if cuadros and cuadros[-1][1] / 1000 - desde >= calma else None


class Ensayo:
    HOY: ClassVar[dict[str, dict[str, Any]]] = {}  # lo que cambia el reproductor de hoy en cada camino

    def __init__(self, estudio: Any, navegador: Any) -> None:
        self.e, self.n = estudio, navegador
        self.datos: dict[str, Any] = {}
        self.camara, self.pantallas = navegador.abrir("/camara"), {}

    def entrar(self) -> None:
        self.quien = f"r-{secrets.token_hex(6)}"
        p = self.e.permiso(self.datos, self.quien)
        self.camara.js(f"entrar({json.dumps(p['url'])}, {json.dumps(p['permiso'])})")

    def cuidar(self) -> dict[str, Any]:
        cambio = self.e.cuidar(self.datos)
        self.datos |= cambio
        return dict(cambio)

    def al_aire(self, minutos: int = 0, propuesta: bool = True) -> None:
        self.datos = self.e.abrir()
        self.entrar()
        di("la cámara está en la sala", self.datos["donde"])
        t = time.time()
        self.datos = self.e.salir(self.datos, minutos)
        di(f"la mezcla aceptó en {time.time() - t:.1f} s")
        self.esperar_llegada(t)
        self.abrir_pantallas(propuesta)

    def enlaces(self) -> dict[str, str]:
        return {k: c["video"] for k, c in self.e.caminos(self.datos).items() if c}

    def abrir_pantallas(self, propuesta: bool) -> None:
        for cual, url in self.enlaces().items():
            p = self.pantallas[cual] = self.n.abrir("/pantalla")
            mas = {**PROPUESTA[cual], **AL_DIA} if propuesta else self.HOY.get(cual, {})
            p.js(f"ver({json.dumps(url)}, {json.dumps(mas)})")
            fin = time.time() + 40
            while not (primero := p.js("cuadros.length && estado.primero")):
                if time.time() > fin:
                    raise RuntimeError(f"La pantalla de {cual} no mostró nada: {p.js('JSON.stringify(estado)')}")
                time.sleep(0.2)
            tardo = (primero - p.js("pedido")) / 1000
            di(f"{cual}: primer cuadro {tardo:.1f} s después de abrir la página")
            anota(f"{cual}: primer cuadro", tardo, 2)

    def llegadas(self) -> set[str]:
        s = self.e._reparto.senal(self.datos["senal"])
        hay = {"Mux conectada"} if s["conectada"] else set()
        if s["estado"] == "active" and s["conectada"]:
            hay.add("Mux activa")
        if self.datos.get("propio") and self.e._empaque.senal(self.datos["propio"]["id"])["estado"] == "activa":
            hay.add("propio activo")
        return hay

    def atraso_ms(self) -> int:
        return int(self.e._empaque.senal(self.datos["propio"]["id"])["atraso_ms"])

    def esperar_llegada(self, t: float, tope: float = 100) -> None:
        """Hasta que los dos caminos reciban."""
        vistos: set[str] = set()
        while time.time() - t < tope:
            hay = self.llegadas()
            for cual in hay - vistos:
                di(f"{cual} a los {time.time() - t:.1f} s de pedirla")
            vistos |= hay
            if vistos >= {"Mux activa", "propio activo"}:
                return
            time.sleep(0.5)
        raise RuntimeError(f"No llegó todo: {vistos}")

    def mirar(self, segundos: float, gasto: Gasto | None = None) -> None:
        desde, fin, atrasos = time.time() * 1000, time.time() + segundos, [0]
        while time.time() < fin:
            if gasto:
                gasto.mirar()
            with contextlib.suppress(Exception):
                atrasos.append(self.atraso_ms())
            time.sleep(min(3, max(0, fin - time.time())))
        di(f"atraso que dice el empaque: máximo {max(atrasos) / 1000:.1f} s, último {atrasos[-1] / 1000:.1f} s")
        for cual, p in self.pantallas.items():
            demoras = sorted(v - c for c, v in p.js("cuadros") if v >= desde)
            anota(f"{cual}: cámara a pantalla", statistics.median(demoras) / 1000 if demoras else 999, 10)
            if not demoras:
                di(f"{cual}: la pantalla no mostró cuadros nuevos", p.js("JSON.stringify(estado)")[-300:])
                continue
            di(
                f"{cual}: cámara → pantalla {statistics.median(demoras) / 1000:.1f} s (de {demoras[0] / 1000:.1f} a "
                f"{demoras[-1] / 1000:.1f}), {len(demoras) / segundos:.0f} cuadros por segundo; el reproductor va "
                f"{p.js('hls.latency'):.1f} s detrás de lo último publicado; estuvo quieta "
                f"{p.js('estado.quieta') / 1000:.1f} s en total"
            )

    def asentar(self) -> None:
        """Recién empezada, la API le da tiempo a la mezcla antes de darla por mala: las fallas se prueban después."""
        self.mirar(max(10, self.datos["hasta"] - time.time(), self.datos["propio"]["hasta"] - time.time()))

    def fotos(self, nombre: str = "") -> None:
        """Lo que se ve en cada pantalla, para mirarlo."""
        if donde := os.environ.get("CLOVER_REGISTROS"):
            for cual, p in self.pantallas.items():
                foto = p.cdp("Page.captureScreenshot", format="jpeg", quality=70)["data"]
                Path(donde, f"{cual}{nombre}.jpg").write_bytes(base64.b64decode(foto))

    def por_donde_se_va(self, segundos: float = 24) -> None:
        """Cuánto pone cada pieza: la sala, la mezcla, armar el trozo y el reproductor."""
        quien = self.e.permiso(self.datos, f"v-{secrets.token_hex(4)}")
        dentro = self.n.abrir("/pantalla")
        dentro.js(f"verSala({json.dumps(quien['url'])}, {json.dumps(quien['permiso'])})")
        lineas = entrada(segundos)
        en_sala = [v - c for c, v in dentro.js("cuadros")]
        dentro.cdp("Page.close")
        datos = [x.split() for x in lineas]
        corrido = float(next(x[1] for x in datos if x[0] == "corrido"))
        demora = {
            q: [int(x[2]) + corrido - int(x[1]) for x in datos if x[0] == q and int(x[1])] for q in ("cuadro", "trozo")
        }
        if not demora["cuadro"] or not demora["trozo"] or not en_sala:
            return di("no se pudo leer el reloj por dentro", {k: len(v) for k, v in demora.items()}, len(en_sala))
        sala, entra = statistics.median(en_sala), statistics.median(demora["cuadro"])
        escrito = statistics.median(demora["trozo"])
        total = statistics.median(v - c for c, v in self.pantallas["propio"].js("cuadros.slice(-300)"))
        di(
            f"por dónde se va (propio): sala {sala / 1000:.2f} s; mezcla {(entra - sala) / 1000:.2f} s; empaque "
            f"{(escrito - entra) / 1000:.2f} s (1 es el trozo); reproductor {(total - escrito) / 1000:.2f} s; "
            f"total {total / 1000:.2f} s. Reloj del contenedor corrido {corrido:.0f} ms"
        )

    def latir(self) -> None:
        """Cada latido del rifador mira si ya llega; cuando llega, la página de la gente monta otra vez el video."""
        for _ in range(12):
            self.cuidar()
            if self.datos.get("llega"):
                di("el servidor ya sabe que llega; la página monta otra vez el video")
                for cual, url in self.enlaces().items():
                    self.pantallas[cual].js(f"ver({json.dumps(url)})")
                return
            time.sleep(LATIDO)

    def volvio(self, corte: float, *cuales: str, tope: float = 110, cuidando: bool = False) -> None:
        """Cuánto estuvo la gente sin ver nada nuevo desde `corte`, y cuándo vio lo que la cámara dio después."""
        faltan, fin, toca = set(cuales or self.pantallas), time.time() + tope, corte + LATIDO
        while faltan and time.time() < fin:
            if cuidando and time.time() > toca:
                toca = time.time() + LATIDO
                di("latido:", self.cuidar().get("caminos"))
            for cual in list(faltan):
                cuadros = self.pantallas[cual].js("cuadros")
                if (hueco := salto(cuadros, corte)) and (volvio := firme(cuadros, hueco[1])) is not None:
                    quieta, _, perdido = hueco
                    faltan.discard(cual)
                    anota(f"{cual}: vuelve a ver", volvio - corte, 30)
                    di(
                        f"{cual}: la gente volvió a ver a los {volvio - corte:.1f} s del corte; la imagen "
                        f"estuvo quieta {volvio - quieta:.1f} s y se perdieron {perdido:.1f} s de cámara"
                    )
            time.sleep(1)
        for cual in faltan:
            anota(f"{cual}: vuelve a ver", 999, 30)
            di(f"{cual}: la gente NO volvió a ver:", self.pantallas[cual].js("JSON.stringify(estado)")[-300:])

    def sin_enterarse(self, cual: str, corte: float) -> None:
        """El otro camino: lo más que estuvo quieta su imagen desde `corte`. Si siguió igual, no pasa de un segundo."""
        vistos = [v for _, v in self.pantallas[cual].js("cuadros") if v >= corte * 1000]
        horas = [corte * 1000, *vistos, time.time() * 1000]
        quieta = max(b - a for a, b in itertools.pairwise(horas)) / 1000
        di(f"{cual}: lo más que estuvo quieta desde el corte fue {quieta:.1f} s")
        anota(f"{cual}: quieta mientras falla el otro", quieta, 2)

    def evento(self, *nombres: str, desde: float, tope: float = 60) -> str:
        fin = time.time() + tope
        while time.time() < fin:
            for nombre, cuando in self.camara.js("eventos"):
                if nombre in nombres and cuando >= desde * 1000:
                    return str(nombre)
            time.sleep(0.2)
        return ""


def entrada(segundos: float) -> list[str]:
    """Lo que dice `reloj_entrada.py` desde adentro del empaque. `corrido`: lo que su reloj va detrás del de aquí."""
    orden = ["docker", "exec", "-i", EMPAQUE, "python3", "-u", "-"]
    lineas: list[str] = []
    with subprocess.Popen(orden, stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding="utf-8") as p:  # noqa: S603
        assert p.stdin and p.stdout
        p.stdin.write((AQUI / "reloj_entrada.py").read_text("utf-8"))
        p.stdin.close()
        reloj = threading.Timer(segundos, lambda: docker("exec", EMPAQUE, "pkill", "-f", "rawvideo"))
        reloj.daemon = True
        reloj.start()
        for linea in p.stdout:
            if linea.startswith("reloj"):
                linea = f"corrido {time.time() * 1000 - int(linea.split()[1])}"
            lineas.append(linea)
    return lineas


def normal(x: Ensayo) -> None:
    gasto = Gasto(SALA, *MEZCLAS, EMPAQUE)
    x.mirar(40, gasto)
    gasto.decir()
    x.por_donde_se_va()
    di("más cerca del en vivo: el propio a 3,5 s, Mux a lo que pide su lista")
    for cual, mas in PROPUESTA.items():
        x.pantallas[cual].js(f"estado.quieta = 0; ver({json.dumps(x.enlaces()[cual])}, {json.dumps(mas)})")
    time.sleep(8)
    x.mirar(25)
    x.fotos()
    di("si se atrasa (diez segundos en pausa), ¿se pone al día? El propio acelera hasta 1,2 veces; Mux va como hoy")
    x.pantallas["propio"].js("hls.config.maxLiveSyncPlaybackRate = 1.2")
    al_dia(x)
    di(x.cuidar())


def al_dia(x: Ensayo) -> None:
    """Diez segundos en pausa y, durante un minuto, qué tan atrás va cada pantalla."""
    for p in x.pantallas.values():
        p.js("v.pause()")
    time.sleep(10)
    for p in x.pantallas.values():
        p.js("v.play(), 0")
    for _ in range(5):
        atraso = x.atraso_ms()
        detras = {c: round(p.js("hls.latency"), 1) for c, p in x.pantallas.items()}
        di("   detrás de lo publicado:", detras, "| atraso del empaque:", atraso)
        time.sleep(12)


def internet(x: Ensayo) -> None:
    x.mirar(10)
    corte = time.time()
    sin_internet(20)
    di("el rifador estuvo 20 s sin internet", x.cuidar())
    if x.evento("Reconnected", "Disconnected", desde=corte) != "Reconnected":
        di("la sala no volvió sola: otro permiso", [e[0] for e in x.camara.js("eventos")])
        x.datos |= x.e.volver(x.datos)
        x.entrar()
    di("la cámara volvió a la sala", x.datos["donde"])
    x.volvio(corte)
    x.mirar(10)


def empaque(x: Ensayo) -> None:
    x.asentar()
    antes = publicos(x)
    corte = matar(EMPAQUE)
    docker("start", EMPAQUE)  # en Amazon lo vuelve a prender el servicio
    di(f"el empaque se apagó hace {time.time() - corte:.1f} s y ya se volvió a prender")
    x.volvio(corte, "propio", cuidando=True)
    x.sin_enterarse("mux", corte)
    perdidos = len(antes - publicos(x))
    di(f"de lo que ya estaba escrito se perdieron {perdidos} de {len(antes)} trozos")
    anota("trozos perdidos", perdidos, 0)
    di("caminos:", x.cuidar()["caminos"])
    x.mirar(10)


def publicos(x: Ensayo) -> set[str]:
    donde = x.datos["propio"]["ver"].split("/v/")[1].split("/")[0]
    return set(docker("exec", ARCHIVOS, "ls", f"/datos/v/{donde}/alta").split())


def red(x: Ensayo) -> None:
    p = x.pantallas["propio"]
    for q in x.pantallas.values():  # en una pantalla de celular cabe la alta
        q.cdp("Emulation.setDeviceMetricsOverride", width=720, height=1440, deviceScaleFactor=1, mobile=False)
    x.mirar(15)
    for kbps in (700, 300, 8000):
        for q in x.pantallas.values():
            q.cdp("Network.enable")
            lento = {"latency": 150, "downloadThroughput": kbps * 125, "uploadThroughput": 125_000}
            q.cdp("Network.emulateNetworkConditions", offline=False, **lento)
        antes = {c: q.js("estado.quieta") for c, q in x.pantallas.items()}
        di(f"la red queda en {kbps} kbps")
        x.mirar(30)
        for c, q in x.pantallas.items():
            quieta = (q.js("estado.quieta") - antes[c]) / 1000
            di(f"   {c}: se ve en {q.js('v.videoHeight')}, quieta {quieta:.1f} s en estos 30")
            anota(f"{c}: quieta 30 s a {kbps} kbps", quieta, 3)
    di("cambios de calidad:", [a for a, _ in p.js("estado.calidades")])


def abre(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=5) as r:  # noqa: S310
            return r.status == 200
    except (urllib.error.URLError, OSError):
        return False


def cortar(x: Ensayo) -> None:
    x.mirar(10)
    ver = {c: [u] for c, u in x.enlaces().items()}
    base = ver["propio"][0].rsplit("/", 1)[0]
    ver["propio"] += [f"{base}/alta/lista.m3u8", f"{base}/alta/t1.m4s"]
    with urllib.request.urlopen(ver["mux"][0]) as r:  # noqa: S310
        ver["mux"] += [n for n in r.read().decode().splitlines() if n.startswith("http")][:1]
    t = time.time()
    x.e.cortar(x.datos)
    di(f"cortar respondió en {time.time() - t:.1f} s")
    while ver and time.time() - t < 90:
        for c in list(ver):
            ver[c] = [u for u in ver[c] if abre(u)]
            if not ver[c]:
                del ver[c]
                di(f"{c}: el enlace directo dejó de abrir a los {time.time() - t:.1f} s")
                anota(f"{c}: deja de abrir", time.time() - t, 10)
        time.sleep(0.5)
    for c, quedan in ver.items():
        di(f"{c}: a los 90 s todavía abren {len(quedan)} direcciones")
        anota(f"{c}: deja de abrir", 999, 10)
    for c, p in x.pantallas.items():
        di(f"{c}: la pantalla mostró cuadros hasta {p.js('cuadros.at(-1)[1]') / 1000 - t:.1f} s después")


def sala(x: Ensayo) -> None:
    x.mirar(15)
    antes = dict(x.datos)
    corte = matar(SALA)
    di(f"la sala se apagó hace {time.time() - corte:.1f} s")
    x.evento("SignalReconnecting", "Reconnecting", "Disconnected", desde=corte)
    di("el equipo del rifador se dio cuenta")
    time.sleep(2 * INTENTO)  # la página le da una oportunidad a la sala y después pide otro permiso
    x.camara.js("irse()")
    x.datos |= x.e.volver(x.datos)
    di("la API dio la sala", x.datos["donde"])
    x.cuidar()
    x.entrar()
    di("la cámara está en la otra sala; la misma señal:", x.datos["senal"] == antes["senal"])
    x.latir()
    x.volvio(corte, "mux")  # a la sala de repuesto no le llega el empaque
    x.mirar(20)
    compose(PROYECTO, x.propias, "up", "-d")  # type: ignore[attr-defined]
    time.sleep(8)
    di("la sala propia volvió:", x.cuidar(), "| lo que quedó atrás:", x.datos.get("anterior"))
    x.mirar(10)


def quien_lleva(mezcla: str) -> str:
    """En qué contenedor corre: solo el que la tomó la nombra en sus registros."""
    for c in MEZCLAS:
        if mezcla in dijo(c):
            return c
    raise RuntimeError("Ningún contenedor lleva esa mezcla.")


def _mezcla(x: Ensayo, cual: str) -> None:
    x.asentar()
    otra = {"mux": "propio", "propio": "mux"}[cual]
    lleva = quien_lleva(x.datos["transmision"] if cual == "mux" else x.datos["propio"]["mezcla"])
    corte = matar(lleva)
    docker("start", lleva)  # Docker o Amazon la vuelven a prender
    di(f"la mezcla de {cual} se apagó hace {time.time() - corte:.1f} s")
    x.volvio(corte, cual, cuidando=True)
    x.sin_enterarse(otra, corte)
    x.mirar(10)
    di(x.cuidar())


def mezcla_mux(x: Ensayo) -> None:
    _mezcla(x, "mux")


def mezcla_propia(x: Ensayo) -> None:
    _mezcla(x, "propio")


def dos(x: Ensayo) -> None:
    """La imagen se parte en dos y el reloj cambia de sitio: se mira que siga corriendo y se deja la foto."""
    gasto = Gasto(SALA, *MEZCLAS, EMPAQUE)
    x.mirar(20, gasto)
    di("con una cámara:")
    gasto.decir()
    x.fotos("-una")
    otra = x.n.abrir("/camara")
    p = x.e.permiso(x.datos, f"i-{secrets.token_hex(6)}")
    otra.js(f"entrar({json.dumps(p['url'])}, {json.dumps(p['permiso'])})")
    di("entró la segunda cámara")
    time.sleep(25)  # lo que se demora en verse
    x.fotos("-dos")
    gasto = Gasto(SALA, *MEZCLAS, EMPAQUE)
    dibujados = "v.getVideoPlaybackQuality().totalVideoFrames"
    antes = {c: q.js(dibujados) for c, q in x.pantallas.items()}
    desde = time.time()
    for _ in range(10):
        gasto.mirar()
        time.sleep(2)
    di("con dos cámaras:")
    gasto.decir()
    for c, q in x.pantallas.items():
        por_segundo = (q.js(dibujados) - antes[c]) / (time.time() - desde)
        di(f"{c}: {por_segundo:.0f} cuadros por segundo con dos cámaras")
        anota(f"{c}: cuadros que faltan para 28 por segundo", max(0, 28 - por_segundo), 0)
    di(x.cuidar()["caminos"])
    otra.js("irse()")
    time.sleep(25)
    x.mirar(15)  # el reloj vuelve a su sitio: la imagen quedó completa otra vez


def doble(x: Ensayo) -> None:
    """Una sola mezcla a los dos sitios, como antes. Primero se quita y se repone el empaque por las buenas; después se
    apaga. Si Mux sigue en lo primero y se cae en lo segundo, el daño lo hace reponer la salida sin quitarla."""
    mezcla, empaque_ = x.datos["transmision"], x.e._empaque
    sala_ = x.e._sala(x.datos)

    def mux(durante: float, cual: str) -> None:
        corte, fin = time.time(), time.time() + durante
        while time.time() < fin:
            visto = x.e._reparto.senal(x.datos["senal"])
            if not visto["conectada"]:
                di(f"{cual}: Mux dejó de recibir a los {time.time() - corte:.0f} s")
                anota(f"{cual}: Mux se cayó", 1, 0)
                return
            time.sleep(1)
        di(f"{cual}: Mux siguió recibiendo")
        anota(f"{cual}: Mux se cayó", 0, 0)
        x.sin_enterarse("mux", corte)

    sala_.parar(x.datos["propio"]["mezcla"])
    entra = empaque_.entrada(x.datos["propio"]["id"])
    cambiar = lambda **que: sala_._llamar("Egress", "UpdateStream", {"egress_id": mezcla, **que}, {"roomRecord": True})  # noqa: E731
    cambiar(add_output_urls=[entra])
    di("la misma mezcla va a los dos")
    mux(20, "al agregar")
    di("el empaque dice:", empaque_.senal(x.datos["propio"]["id"])["estado"])
    cambiar(remove_output_urls=[entra])
    mux(20, "al quitar")
    entra = empaque_.entrada(x.datos["propio"]["id"])
    cambiar(add_output_urls=[entra])
    mux(20, "al volver a agregar")
    lleva = quien_lleva(mezcla)
    desde = time.time()
    matar(EMPAQUE)
    docker("start", EMPAQUE)
    mux(60, "al apagar el empaque")
    for linea in dijo(lleva, "--since", str(int(desde))).splitlines():
        if re.search(r"resetting stream|wedged|flvmux|flushing|not-linked|EGRESS_", linea, re.IGNORECASE):
            di("  ", linea[:260])


def directa(x: Ensayo) -> None:
    normal(x)


def sin_chrome(x: Ensayo, e: Any) -> None:
    propia = e._salas["propia"]

    def transmitir(sala: str, destino: str, como: Any = None) -> str:
        cuerpo = {
            "room_name": sala,
            "identity": x.quien,
            "advanced": como,
            "stream_outputs": [{"protocol": "RTMP", "urls": [destino]}],
        }
        return str(propia._llamar("Egress", "StartParticipantEgress", cuerpo, {"roomRecord": True})["egress_id"])

    propia.transmitir = transmitir


def dos_hilos() -> None:
    if os.name == "nt":
        ctypes.windll.kernel32.SetProcessAffinityMask(ctypes.c_void_p(-1), ctypes.c_size_t(0b110000))


def repetir(cual: str, veces: int, *mas: str, programa: str = __file__) -> int:
    """Cada una en su propio proceso. Una que falla cuenta como que no cumplió."""
    todas: list[dict[str, tuple[float, float | None]]] = []
    for n in range(1, veces + 1):
        hasta, seguidas = time.time() + 900, 0
        while seguidas < 2 and time.time() < hasta:
            seguidas = seguidas + 1 if int(re.sub(r"\D", "", carga()) or 100) < 70 else 0
            time.sleep(5)
        if seguidas < 2:
            di(f"el computador lleva 15 minutos ocupado: van {n - 1} de {veces}")
            break
        orden, lineas = [sys.executable, programa, cual, *mas], []
        como: dict[str, Any] = {"stdout": subprocess.PIPE, "stderr": subprocess.STDOUT, "encoding": "utf-8"}
        with subprocess.Popen(orden, errors="replace", **como) as r:  # noqa: S603
            for linea in r.stdout or ():
                lineas.append(linea)
                if AVISO in linea:
                    print(linea, end="", flush=True)
        dicho = "".join(lineas)
        if carpeta := os.environ.get("CLOVER_REGISTROS"):
            Path(carpeta, f"{'-'.join((cual, *mas))}-{n}.txt").write_text(dicho, encoding="utf-8")
        fin = [x.removeprefix("RESULTADO ") for x in dicho.splitlines() if x.startswith("RESULTADO ")]
        todas.append(json.loads(fin[0]) if fin and not r.returncode else {})
        di(f"{n} de {veces}:", {k: v[0] for k, v in todas[-1].items()} or f"falló: {dicho.strip()[-200:]}")
        if "todo apagado" not in dicho:
            di("no quedó todo apagado: se detiene aquí")
            break
    print(f"\n{' '.join((cual, *mas))}, {len(todas)} corridas")
    for nombre in dict.fromkeys(k for uno in todas for k in uno):
        meta = next(uno[nombre][1] for uno in todas if nombre in uno)
        dio = sorted(uno[nombre][0] for uno in todas if nombre in uno)
        bien = "" if meta is None else f"; cumple {sum(v <= meta for v in dio)} de {len(todas)} (meta {meta:g})"
        print(f"  {nombre}: mediana {statistics.median(dio):g}, de {dio[0]:g} a {dio[-1]:g}{bien}")
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    todos = (normal, internet, sala, mezcla_mux, mezcla_propia, empaque, red, cortar, dos, doble, directa)
    cual = {f.__name__: f for f in todos}.get(sys.argv[1] if len(sys.argv) > 1 else "")
    if cual and sys.argv[2:]:
        return repetir(cual.__name__, int(sys.argv[2]))
    if cual is None:
        print(__doc__)
        return 2
    dos_hilos()
    turno = os.environ.get("CLOVER_TURNO")
    propias, otras = llaves("127.0.0.1"), llaves("127.0.0.2")
    os.environ.update(propias, CLOVER_MUX_GRATIS="true")
    from navegador import Navegador

    from app.modulos.en_vivo import estudio
    from app.modulos.transparencia.adaptadores.transmision_mux import config_mux

    def hacia_la_otra(metodo: str, url: str, *resto: Any) -> Any:
        principal = estudio.config_sala
        estudio.config_sala = lambda: config_otra  # type: ignore[assignment]
        try:
            return estudio.transporte_interno(metodo, url, *resto)
        finally:
            estudio.config_sala = principal

    config_otra = estudio.ConfigSala(**{k.removeprefix("CLOVER_").lower(): v for k, v in otras.items()})
    repuesto = estudio.Sala("El repuesto", lambda: config_otra.acceso, hacia_la_otra)
    e = estudio.EstudioPropio(repuesto=repuesto)
    if not config_mux().gratis:
        raise RuntimeError("La señal tiene que ser la gratis.")
    x = None
    try:
        if turno:
            Path(turno).touch()
        compose(PROYECTO, propias, "up", "-d", "--build", "--wait")
        if cual is sala:
            compose(REPUESTO, otras, "up", "-d", "--wait", "redis", "sala", "mezcla")
        que_conteste(propias["CLOVER_SALA_URL_INTERNA"])
        time.sleep(6)
        with Navegador() as n:
            x = Ensayo(e, n)
            x.propias, x.senales = propias, []  # type: ignore[attr-defined]
            if cual is directa:
                sin_chrome(x, e)
            x.al_aire(propuesta=cual is not normal)
            x.senales.append(x.datos["senal"])  # type: ignore[attr-defined]
            cual(x)
            print("RESULTADO", json.dumps(RESULTADO), flush=True)
    finally:
        if x is not None:
            try:
                e.cerrar(x.datos)
            except Exception as falla:
                di("cerrar:", falla)
            for s in x.senales:  # type: ignore[attr-defined]
                e._reparto.cerrar(s)
            if x.datos.get("senal"):
                time.sleep(3)
                dadas = [round(float(a.get("duration") or 0)) for a in e._reparto.grabaciones(x.datos["senal"])]
                di("señal", e._reparto.senal(x.datos["senal"])["estado"], "| grabaciones en Mux:", dadas)
                for p in x.datos.get("propias", []):
                    with contextlib.suppress(Exception):
                        di("grabación propia:", {k: v for k, v in e._empaque.grabacion(p).items() if k != "ver"})
        for p, ll in ((REPUESTO, otras), (PROYECTO, propias)):
            registros(p)
            compose(p, ll, "down", "--volumes")
        if turno:
            Path(turno).unlink(missing_ok=True)
        di("todo apagado")
    return 0


if __name__ == "__main__":
    sys.exit(main())
