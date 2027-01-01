"""Cámara inventada → sala propia → mezcla → Mux (señal gratis de prueba) → pantalla, y qué pasa cuando algo se cae.

Desde `backend/`, con las llaves de Mux en su `.env`:

    .venv/Scripts/python ../video/pruebas/medir.py normal   # demora, procesador y 20 s sin internet
    .venv/Scripts/python ../video/pruebas/medir.py sala     # se apaga la sala: sigue en una de repuesto, también local
    .venv/Scripts/python ../video/pruebas/medir.py mezcla   # se apaga la mezcla de golpe
    .venv/Scripts/python ../video/pruebas/medir.py dos      # la misma mezcla a dos direcciones
    .venv/Scripts/python ../video/pruebas/medir.py directa  # sin Chrome: la cámara sola, para comparar procesador

Levanta lo suyo con llaves nuevas y al terminar cierra las señales y los contenedores. La sala de LiveKit en la nube
nunca se usa. Cada corrida dura unos 3 minutos; la señal gratis se corta a los 5.
"""

import itertools
import json
import os
import secrets
import statistics
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

AQUI = Path(__file__).resolve().parent
sys.path[:0] = [str(Path.cwd()), str(AQUI)]
PROYECTO, REPUESTO = "clover-video", "clover-video-repuesto"
INTENTO, LATIDO, VIGILAR = 4, 8, 30  # cada cuánto insiste y avisa `transmision.ts`, y mira el trabajo
T0 = time.time()


def di(*que: Any) -> None:
    print(f"{time.time() - T0:6.1f} s ", *que, flush=True)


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


def llaves(ip: str) -> dict[str, str]:
    return {
        "CLOVER_SALA_IP": ip,
        "CLOVER_SALA_URL": f"ws://{ip}:7880",
        "CLOVER_SALA_URL_INTERNA": f"http://{ip}:7880",
        "CLOVER_SALA_LLAVE": f"ensayo{secrets.token_hex(4)}",
        "CLOVER_SALA_SECRETO": secrets.token_hex(32),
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
    sala = f"{PROYECTO}-sala-1"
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


class Ensayo:
    def __init__(self, estudio: Any, navegador: Any) -> None:
        self.e, self.n = estudio, navegador
        self.datos: dict[str, Any] = {}
        self.camara, self.pantalla = navegador.abrir("/camara"), None

    def entrar(self) -> None:
        self.quien = f"r-{secrets.token_hex(6)}"
        p = self.e.permiso(self.datos, self.quien)
        self.camara.js(f"entrar({json.dumps(p['url'])}, {json.dumps(p['permiso'])})")

    def cuidar(self) -> dict[str, Any]:
        cambio = self.e.cuidar(self.datos)
        self.datos |= cambio
        return dict(cambio)

    def al_aire(self, minutos: int = 0) -> None:
        self.datos = self.e.abrir()
        self.entrar()
        di("la cámara está en la sala", self.datos["donde"])
        t = time.time()
        self.datos = self.e.salir(self.datos, minutos)
        di(f"la mezcla aceptó en {time.time() - t:.1f} s")
        self.esperar_llegada(t)
        self.pantalla = self.n.abrir("/pantalla")
        self.pantalla.js(f"ver({json.dumps(self.e.video(self.datos))})")
        while not (primero := self.pantalla.js("cuadros.length && estado.primero")):
            if time.time() - t > 110:
                raise RuntimeError(f"La pantalla no mostró nada: {self.pantalla.js('JSON.stringify(estado)')}")
            time.sleep(0.5)
        di(f"primer cuadro {(primero - self.pantalla.js('pedido')) / 1000:.1f} s después de abrir la página")

    def esperar_llegada(self, t: float, tope: float = 100) -> None:
        conectada = False
        while time.time() - t < tope:
            s = self.e._reparto.senal(self.datos["senal"])
            if s["conectada"] and not conectada:
                conectada = True
                di(f"Mux empezó a recibir a los {time.time() - t:.1f} s")
            if s["estado"] == "active" and conectada:
                return di(f"Mux la dio por activa a los {time.time() - t:.1f} s")
            time.sleep(0.5)
        raise RuntimeError("A Mux no le llegó nada.")

    def mirar(self, segundos: float, gasto: Gasto | None = None) -> None:
        desde, fin = time.time() * 1000, time.time() + segundos
        while time.time() < fin:
            if gasto:
                gasto.mirar()
            time.sleep(min(3, max(0, fin - time.time())))
        demoras = sorted(v - c for c, v in self.pantalla.js("cuadros") if v >= desde)
        if not demoras:
            return di("la pantalla no mostró cuadros nuevos")
        di(
            f"cámara → pantalla: {statistics.median(demoras) / 1000:.1f} s (de {demoras[0] / 1000:.1f} a "
            f"{demoras[-1] / 1000:.1f}), {len(demoras) / segundos:.0f} cuadros por segundo; el reproductor va "
            f"{self.pantalla.js('hls.latency'):.1f} s detrás de lo último que le dio Mux"
        )

    def latir(self) -> None:
        """Cada latido del rifador mira si ya llega; cuando llega, la página de la gente monta otra vez el video."""
        for _ in range(12):
            if self.cuidar().get("llega"):
                di("el servidor ya sabe que llega; la página monta otra vez el video")
                self.pantalla.js(f"ver({json.dumps(self.e.video(self.datos))})")
                return
            time.sleep(LATIDO)

    def volvio(self, corte: float, tope: float = 110) -> None:
        """Cuánto estuvo la gente sin ver nada nuevo desde `corte`, y cuándo vio lo que la cámara dio después."""
        fin = time.time() + tope
        while time.time() < fin:
            cuadros = self.pantalla.js("cuadros")
            # Lo de antes del corte sigue saliendo unos segundos: se busca el salto en la hora de la cámara.
            for (c1, v1), (c2, v2) in itertools.pairwise(cuadros):
                if c2 > corte * 1000 and c2 - c1 > 10_000:
                    time.sleep(6)
                    ultimo = self.pantalla.js("cuadros.at(-1)")
                    di(
                        f"la gente volvió a ver a los {v2 / 1000 - corte:.1f} s del corte; la imagen estuvo quieta "
                        f"{(v2 - v1) / 1000:.1f} s y se perdieron {(c2 - c1) / 1000:.1f} s de cámara; "
                        f"va {(ultimo[1] - ultimo[0]) / 1000:.1f} s detrás"
                    )
                    return
            time.sleep(1)
        di("la gente NO volvió a ver:", self.pantalla.js("JSON.stringify(estado)"))

    def evento(self, *nombres: str, desde: float, tope: float = 60) -> str:
        fin = time.time() + tope
        while time.time() < fin:
            for nombre, cuando in self.camara.js("eventos"):
                if nombre in nombres and cuando >= desde * 1000:
                    return str(nombre)
            time.sleep(0.2)
        return ""


def normal(x: Ensayo) -> None:
    gasto = Gasto(f"{PROYECTO}-sala-1", f"{PROYECTO}-mezcla-1")
    x.mirar(60, gasto)
    gasto.decir()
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


def sala(x: Ensayo) -> None:
    x.mirar(15)
    antes = dict(x.datos)
    corte = matar(f"{PROYECTO}-sala-1")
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
    x.volvio(corte)
    x.mirar(20)
    compose(PROYECTO, x.propias, "up", "-d")  # type: ignore[attr-defined]
    time.sleep(8)
    di("la sala propia volvió:", x.cuidar(), "| lo que quedó atrás:", x.datos.get("anterior"))
    x.mirar(10)


def mezcla(x: Ensayo) -> None:
    x.mirar(10)
    corte = matar(f"{PROYECTO}-mezcla-1")
    di(f"la mezcla se apagó hace {time.time() - corte:.1f} s")
    compose(PROYECTO, x.propias, "up", "-d")  # type: ignore[attr-defined]  # Docker o Amazon la vuelven a prender
    time.sleep(max(0, VIGILAR - (time.time() - corte)))
    di("pasa el trabajo de la API:", {k: v for k, v in x.cuidar().items() if k != "anterior"})
    time.sleep(LATIDO)
    x.latir()
    x.volvio(corte)
    x.mirar(10)
    di(x.cuidar())


def dos(x: Ensayo) -> None:
    for s in x.senales:  # type: ignore[attr-defined]
        for _ in range(30):
            visto = x.e._reparto.senal(s)
            if visto["estado"] == "active":
                break
            time.sleep(1)
        di("señal", visto)
    gasto = Gasto(f"{PROYECTO}-mezcla-1")
    x.mirar(20, gasto)
    gasto.decir()


def directa(x: Ensayo) -> None:
    normal(x)


def sin_chrome(x: Ensayo, e: Any) -> None:
    propia = e._salas["propia"]

    def transmitir(sala: str, destinos: list[str]) -> str:
        cuerpo = {
            "room_name": sala,
            "identity": x.quien,
            "preset": "PORTRAIT_H264_720P_30",
            "stream_outputs": [{"protocol": "RTMP", "urls": destinos}],
        }
        return str(propia._llamar("Egress", "StartParticipantEgress", cuerpo, {"roomRecord": True})["egress_id"])

    propia.transmitir = transmitir


def main() -> int:
    cual = {f.__name__: f for f in (normal, sala, mezcla, dos, directa)}.get(sys.argv[1] if len(sys.argv) > 1 else "")
    if cual is None:
        print(__doc__)
        return 2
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
        compose(PROYECTO, propias, "up", "-d", "--wait")
        if cual is sala:
            compose(REPUESTO, otras, "up", "-d", "--wait")
        time.sleep(6)
        with Navegador() as n:
            x = Ensayo(e, n)
            x.propias, x.senales = propias, []  # type: ignore[attr-defined]
            if cual is dos:
                # Directo, sin `crear_senal`: esa también reparte a las redes de Clover.
                pedido = {"playback_policies": ["public"], "test": True, "max_continuous_duration": 300}
                otra = e._reparto._llamar("POST", "/live-streams", pedido)["id"]
                x.senales.append(otra)  # type: ignore[attr-defined]
                una = e._destinos
                e._destinos = lambda s: [*una(s), *una(otra)]  # type: ignore[method-assign]
            if cual is directa:
                sin_chrome(x, e)
            x.al_aire()
            x.senales.append(x.datos["senal"])  # type: ignore[attr-defined]
            cual(x)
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
                di("señal", e._reparto.senal(x.datos["senal"])["estado"], "| grabaciones:", dadas)
        for p, ll in ((REPUESTO, otras), (PROYECTO, propias)):
            compose(p, ll, "down", "--volumes")
        di("todo apagado")
    return 0


if __name__ == "__main__":
    sys.exit(main())
