"""Corre dentro del contenedor del empaque: lee la hora que la cámara pintó en el video, al entrar la señal y en cada
trozo ya escrito. Una línea por dato, en milisegundos: `cuadro <cámara> <llegó>` o `trozo <cámara> <escrito>`."""

import pathlib
import subprocess
import sys
import threading
import time

sys.path.insert(0, "/app")
from empaque.entrada import transmitiendo

ANCHO, ALTO, LADO = 180, 320, 20
SALIDA = ["-an", "-vf", f"scale={ANCHO}:{ALTO},format=gray", "-fps_mode", "passthrough", "-flush_packets", "1"]


def hora(d: bytes) -> int:
    def bit(i: int) -> int:
        return int(d[(100 + i // 8 * LADO) * ANCHO + 20 + i % 8 * LADO] > 127)

    b = [int("".join(str(bit(k * 8 + j)) for j in range(8)), 2) for k in range(7)]
    bien = b[0] ^ b[1] ^ b[2] ^ b[3] ^ b[4] ^ b[5] == b[6]
    return int.from_bytes(bytes(b[:6]), "big") if bien else 0


def orden(antes: list[str], entrada: str, *despues: str) -> list[str]:
    fijo = ["ffmpeg", "-loglevel", "error", *antes, "-threads", "1", "-i", entrada, *SALIDA, *despues]
    return [*fijo, "-f", "rawvideo", "-"]


def trozos() -> None:
    vistos = set(pathlib.Path("/datos/v").glob("*/baja/t*.m4s"))
    while True:
        for t in set(pathlib.Path("/datos/v").glob("*/baja/t*.m4s")) - vistos:
            vistos.add(t)
            inicio = max(t.parent.glob("i*.mp4"), key=lambda x: int(x.stem[1:]))
            datos = inicio.read_bytes() + t.read_bytes()
            # Con `input` no importa que ffmpeg cierre la entrada apenas saca el primer cuadro.
            r = subprocess.run(orden([], "pipe:0", "-frames:v", "1"), input=datos, capture_output=True)  # noqa: S603
            if len(r.stdout) >= ANCHO * ALTO:
                print("trozo", hora(r.stdout), int(t.stat().st_mtime * 1000), flush=True)
        time.sleep(0.5)


print("reloj", int(time.time() * 1000), flush=True)
threading.Thread(target=trozos, daemon=True).start()
entrada = f"rtmp://127.0.0.1:1935/vivo/{next(iter(transmitiendo()))}"
with subprocess.Popen(orden(["-probesize", "500k", "-analyzeduration", "1M"], entrada), stdout=subprocess.PIPE) as p:  # noqa: S603
    desde = time.time() + 6  # al entrar le dan de golpe lo que había desde el último cuadro clave
    while p.stdout and len(d := p.stdout.read(ANCHO * ALTO)) == ANCHO * ALTO:
        if time.time() < desde:
            continue
        print("cuadro", hora(d), int(time.time() * 1000), flush=True)
