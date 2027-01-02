"""ffmpeg: de la señal que llega, las cuatro calidades. La alta es la misma que manda la mezcla, sin rehacerla."""

import contextlib
import os
import queue
import signal
import subprocess
import threading
from collections import deque
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from typing import Any

from .listas import CALIDADES
from .mp4 import Inicio, Pedazo, leer

TOPE = {"audio": 300}  # pedazos en fila: un minuto. En las demás calidades cada pedazo es de un segundo
TOPE_VIDEO = 60
LLENA = 5.0  # segundos que se espera con la fila llena; si no baja, ese ffmpeg se mata
ESPERA_AUDIO = 1.5  # segundos: el video no se detiene por un audio que no llega
LARGO = 1.45
DE_ANTES = 2.0  # segundos entre cuadros clave que pedía la API de antes: esa señal también sirve
MINIMO = 0.9  # segundos: un trozo se cierra en el primer cuadro clave después de esto
MEDIAS = {"media": (480, 854, 900, 2), "baja": (360, 640, 400, 1)}  # ancho, alto, kbps, hilos
AUDIO = {"alta": 96, "media": 96, "baja": 64, "audio": 64}


def orden(entrada: str, salidas: dict[str, int]) -> list[str]:
    """`salidas`: por cuál tubo sale cada calidad."""
    gira = "scale='if(gt(iw,ih),{1},{0})':'if(gt(iw,ih),{0},{1})':flags=bilinear"
    filtro = "[0:v]split=2[a][b];" + ";".join(
        f"[{de}]{gira.format(*MEDIAS[c])}[{c}]" for de, c in zip("ab", MEDIAS, strict=True)
    )
    r = ["ffmpeg", "-hide_banner", "-nostdin", "-nostats", "-loglevel", "warning"]
    r += ["-probesize", "5M", "-analyzeduration", "6M", "-fpsprobesize", "0", "-threads", "1"]
    r += ["-rw_timeout", "15000000", "-i", entrada, "-filter_complex_threads", "1", "-filter_complex", filtro]
    for c in CALIDADES:
        if c in MEDIAS:
            _, _, kbps, hilos = MEDIAS[c]
            r += ["-map", f"[{c}]", "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-bf", "0"]
            # Los cuadros clave, donde los trae la señal: así las calidades se cortan en el mismo punto.
            r += ["-force_key_frames", "source", "-x264-params", "scenecut=0:keyint=600:rc-lookahead=5"]
            r += ["-b:v", f"{kbps}k", "-maxrate", f"{kbps * 11 // 10}k", "-bufsize", f"{kbps}k", "-threads", str(hilos)]
            r += ["-fps_mode", "passthrough", "-enc_time_base", "demux"]
        elif c == "alta":
            r += ["-map", "0:v", "-c:v", "copy"]
        r += ["-map", "0:a", "-c:a", "aac", "-ac", "2", "-ar", "48000", "-b:a", f"{AUDIO[c]}k"]
        corte = ["-frag_duration", "200000"] if c == "audio" else []
        banderas = "empty_moov+default_base_moof" + ("" if c == "audio" else "+frag_keyframe")
        r += [
            "-max_interleave_delta",
            "1000000",
            *corte,
            "-movflags",
            banderas,
            "-flush_packets",
            "1",
            "-f",
            "mp4",
            f"pipe:{salidas[c]}",
        ]
    return r


@dataclass
class Fila:
    """Un trozo en todas las calidades."""

    empieza: float
    dura: float
    audio: float
    datos: dict[str, bytes]


def armar(pedir: Callable[[str], Pedazo | None], minimo: float = MINIMO) -> Iterator[Fila]:
    """Junta las calidades por la hora de la señal. `pedir(calidad)` espera el siguiente pedazo; `None` si se
    acabó, o si el audio no llegó a tiempo.

    Un pedazo que no tiene pareja en las otras se descarta: más vale un salto que calidades corridas.
    """
    videos = [c for c in CALIDADES if c != "audio"]
    primero = True
    suelto: Pedazo | None = None  # el primero de audio que ya es del trozo siguiente
    while True:
        juntos: dict[str, bytes] = dict.fromkeys(CALIDADES, b"")
        empieza = dura = 0.0
        while dura < minimo:
            frente = {c: pedir(c) for c in videos}
            while all(frente.values()):
                horas = {c: p.tiempos["vide"][0] for c, p in frente.items() if p}
                if max(horas.values()) - min(horas.values()) < 0.1:
                    break
                atrasada = min(horas, key=lambda c: horas[c])
                frente[atrasada] = pedir(atrasada)
            if not all(frente.values()):
                return
            t, d = frente["alta"].tiempos["vide"]  # type: ignore[union-attr]
            if dura and abs(t - (empieza + dura)) > 0.1:  # se descartó algo en la mitad
                juntos, dura = dict.fromkeys(CALIDADES, b""), 0.0
            empieza = empieza if dura else t
            for c, p in frente.items():
                juntos[c] += p.datos  # type: ignore[union-attr]
            dura = t + d - empieza
            if primero and d > LARGO and abs(d - DE_ANTES) > 0.05:
                # Se entró a la mitad: ffmpeg estira el primer cuadro hasta el siguiente cuadro clave. Un trozo largo
                # alejaría a todos del en vivo; se empieza en el que sigue.
                juntos, dura = dict.fromkeys(CALIDADES, b""), 0.0
            primero = False
        audio = 0.0
        while True:
            p, suelto = suelto or pedir("audio"), None
            if p is None:
                break
            t, d = p.tiempos["soun"]
            if t >= empieza + dura - 0.1:
                suelto = p
                break
            if t >= empieza - 0.15:
                juntos["audio"] += p.datos
                audio += d
        yield Fila(empieza, dura, audio, juntos)  # sin audio a tiempo, sale igual: la lista lo marca como hueco


class Codificador:
    """Un ffmpeg, de que llega la señal a que se va. Llama a `al_empezar` una vez y a `al_salir` con cada trozo."""

    def __init__(self, entrada: str, al_empezar: Callable[[dict[str, Inicio]], None], al_salir: Callable[[Fila], None]):
        self._empezar, self._salir = al_empezar, al_salir
        self.avisos: deque[str] = deque(maxlen=20)
        tubos = {c: os.pipe() for c in CALIDADES}
        try:
            self._p = subprocess.Popen(  # noqa: S603
                orden(entrada, {c: w for c, (_, w) in tubos.items()}),
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
                pass_fds=[w for _, w in tubos.values()],
            )
        except OSError:
            for r, _ in tubos.values():
                os.close(r)
            raise
        finally:
            for _, w in tubos.values():
                os.close(w)
        self._colas: dict[str, queue.Queue[Any]] = {c: queue.Queue(TOPE.get(c, TOPE_VIDEO)) for c in CALIDADES}
        for c, (r, _) in tubos.items():
            threading.Thread(target=self._leer, args=(c, r), daemon=True).start()
        threading.Thread(target=self._oir, daemon=True).start()
        self._hilo = threading.Thread(target=self._armar, daemon=True)
        self._hilo.start()

    def _leer(self, c: str, tubo: int) -> None:
        with os.fdopen(tubo, "rb", 1 << 16) as f:
            try:
                for x in leer(f.read):
                    if not self._poner(c, x):
                        break
                else:
                    self._poner(c, None)
            except ValueError as e:
                self.avisos.append(str(e))
                self._poner(c, None)
            while f.read(1 << 16):  # que ffmpeg no se quede esperando por un tubo que ya nadie lee
                pass

    def _poner(self, c: str, x: Any) -> bool:
        """Con la fila llena, quien guarda no da abasto: se bota lo que había y se vuelve a empezar con otro ffmpeg."""
        cola = self._colas[c]
        try:
            cola.put(x, timeout=LLENA)
            return True
        except queue.Full:
            self.avisos.append(f"la fila de {c} se llenó")
            self._p.kill()
            with contextlib.suppress(queue.Empty):
                while True:
                    cola.get_nowait()
            cola.put(None)
            return False

    def _oir(self) -> None:
        for linea in self._p.stderr or ():
            self.avisos.append(linea.decode(errors="replace").strip()[:200])

    def _pedir(self, c: str) -> Any:
        try:
            x = self._colas[c].get(timeout=ESPERA_AUDIO if c == "audio" else None)
        except queue.Empty:
            return None
        if x is None:
            self._colas[c].put(None)
        return x

    def _armar(self) -> None:
        try:
            inicios = {c: self._colas[c].get() for c in CALIDADES}
            if all(inicios.values()):
                self._empezar(inicios)
                for fila in armar(self._pedir):
                    self._salir(fila)
        except Exception as e:  # queda en los avisos, y `mirar` los anota al prender otro
            self.avisos.append(f"{type(e).__name__}: {e}"[:200])
        finally:
            self.matar()

    @property
    def vivo(self) -> bool:
        return self._hilo.is_alive()

    def soltar(self, espera: float = 5) -> None:
        """Termina con lo que alcanzó a llegar."""
        with contextlib.suppress(ProcessLookupError):
            self._p.send_signal(signal.SIGINT)
        self._hilo.join(espera)
        self.matar()

    def matar(self) -> None:
        self._p.kill()
        self._p.wait(5)
