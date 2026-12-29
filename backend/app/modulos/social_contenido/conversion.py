"""Deja cada video listo para verse en cualquier celular: MP4 vertical H.264 de hasta 720 × 1280, con sonido AAC.

Corre en nuestro servidor con el ffmpeg que trae `imageio-ffmpeg`, en un proceso aparte: ningún video sale a otra
empresa, y uno dañado no tumba la API. El archivo nuevo sale sin los datos del celular (el lugar donde se grabó).
"""

import os
import re
import shutil
import subprocess
import tempfile
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import BinaryIO

import imageio_ffmpeg

ANCHO = 720  # el lado corto; nunca se agranda
HILOS = "2"
ESPERA_LEER = 30
ESPERA_CONVERTIR = 15 * 60
LADO_MAXIMO = 4096  # 4K
CAJAS = (b"ftyp", b"moov", b"wide", b"mdat", b"free", b"skip")  # cómo empieza un MP4 o un MOV
# Un video puede traer por dentro la dirección de otro: que solo se lean archivos, y solo como MP4 o MOV.
ENTRADA = ["-protocol_whitelist", "file", "-f", "mov"]
COLOR_AMPLIO = ("arib-std-b67", "smpte2084")


class VideoNoSirve(Exception):
    """No es un video, está dañado o viene en un formato que no se puede leer."""


class Interrumpida(Exception):
    """El servidor se está apagando: se hace en la próxima vuelta."""


@dataclass(frozen=True)
class Medidas:
    ancho: int  # como se ve, ya girado
    alto: int
    duracion: float
    color_amplio: bool = False


@dataclass(frozen=True)
class Convertido:
    video: Path
    portada: Path
    medidas: Medidas


@contextmanager
def copiar(flujo: BinaryIO) -> Iterator[Path]:
    """Copia temporal que se borra al salir. Quien llama cierra `flujo`."""
    comienzo = flujo.read(12)
    if comienzo[4:8] not in CAJAS:
        raise VideoNoSirve("tipo")
    with tempfile.TemporaryDirectory(prefix="clover-video-") as carpeta:
        ruta = Path(carpeta) / "original.mp4"
        with ruta.open("wb") as copia:
            copia.write(comienzo)
            shutil.copyfileobj(flujo, copia, 1024 * 1024)
        yield ruta


def medir(ruta: Path) -> Medidas:
    """Lo que de verdad trae el archivo, sin decodificarlo."""
    try:
        r = subprocess.run(  # noqa: S603 (nuestro ffmpeg, sobre una copia con nombre fijo)
            [_ffmpeg(), "-nostdin", "-hide_banner", *ENTRADA, "-i", str(ruta)],
            capture_output=True,
            timeout=ESPERA_LEER,
        )
    except subprocess.TimeoutExpired as e:
        raise VideoNoSirve("tarda") from e
    dice = r.stderr.decode("utf-8", "replace")
    duracion = re.search(r"Duration: (\d+):(\d+):(\d+(?:\.\d+)?)", dice)
    imagen = re.search(r"Stream #\S+: Video: .*", dice)
    lados = re.search(r"[ ,](\d{2,5})x(\d{2,5})[ ,]", imagen[0]) if imagen else None
    if duracion is None or imagen is None or lados is None:
        raise VideoNoSirve("dañado")
    ancho, alto = int(lados[1]), int(lados[2])
    if max(ancho, alto) > LADO_MAXIMO:
        raise VideoNoSirve("muy grande")
    giro = re.search(r"rotation of (-?\d+(?:\.\d+)?) degrees", dice)
    if giro and round(float(giro[1])) % 180:
        ancho, alto = alto, ancho
    horas, minutos, segundos = duracion.groups()
    return Medidas(
        ancho,
        alto,
        int(horas) * 3600 + int(minutos) * 60 + float(segundos),
        any(c in imagen[0] for c in COLOR_AMPLIO),
    )


def convertir(
    ruta: Path, medidas: Medidas, maximo: int, portada_segundo: int | None, parar: Callable[[], bool] = lambda: False
) -> Convertido:
    """Deja el video y su portada junto a `ruta`."""
    video, portada = ruta.with_name("video.mp4"), ruta.with_name("portada.jpg")
    filtros = f"scale='min({ANCHO},iw)':-2"
    if medidas.color_amplio:  # el HDR de los iPhone se ve gris en las demás pantallas
        filtros += (
            ",zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv"
        )
    _correr(
        [
            *["-threads", HILOS, *ENTRADA, "-i", str(ruta)],
            *["-map", "0:v:0", "-map", "0:a:0?", "-t", str(maximo + 1)],
            *["-vf", f"{filtros},format=yuv420p", "-fpsmax", "30"],
            *["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "2800k", "-bufsize", "5600k"],
            *["-profile:v", "high", "-level", "4.0", "-g", "60", "-threads", HILOS],
            *["-c:a", "aac", "-b:a", "128k", "-ac", "2", "-ar", "48000"],
            *["-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart", str(video)],
        ],
        parar,
    )
    listo = medir(video)
    segundo = min(1 if portada_segundo is None else portada_segundo, max(0, int(listo.duracion) - 1))
    _correr(["-ss", str(segundo), *ENTRADA, "-i", str(video), "-frames:v", "1", "-q:v", "4", str(portada)], parar)
    if not portada.exists():
        raise VideoNoSirve("sin portada")
    return Convertido(video, portada, listo)


def _correr(argumentos: list[str], parar: Callable[[], bool]) -> None:
    with tempfile.TemporaryFile() as errores:
        proceso = subprocess.Popen(  # noqa: S603 (nuestro ffmpeg, con argumentos armados aquí)
            [_ffmpeg(), "-nostdin", "-hide_banner", "-loglevel", "error", "-y", *argumentos],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=errores,
        )
        hasta = time.monotonic() + ESPERA_CONVERTIR
        try:
            while proceso.poll() is None:
                if parar():
                    raise Interrumpida
                if time.monotonic() > hasta:
                    raise VideoNoSirve("tarda")
                try:
                    proceso.wait(0.5)
                except subprocess.TimeoutExpired:
                    continue
        finally:
            if proceso.poll() is None:
                proceso.kill()
                proceso.wait()
        if proceso.returncode != 0:
            errores.seek(0)
            raise VideoNoSirve(errores.read(300).decode("utf-8", "replace"))


@cache
def _ffmpeg() -> str:
    return os.environ.get("CLOVER_FFMPEG") or imageio_ffmpeg.get_ffmpeg_exe()
