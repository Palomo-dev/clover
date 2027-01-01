"""Fotos repartidas a lo largo de un video, con OpenCV. El video se abre desde una copia temporal que se borra."""

import os
import shutil
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

import cv2

from app.modulos.identidad.imagen import Foto, reducir

# Un video subido puede traer por dentro la dirección de otro: que solo se lea el archivo.
os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "protocol_whitelist;file")

CUANTOS = 12
PARA_CUIDAR = 3 * CUANTOS  # más seguidas; de cada tres, la del medio es una de las `CUANTOS`
LADO = 960
LADO_MAXIMO = 8192
# Saltar a cada foto obliga a empezar de nuevo desde atrás. Pasar el video de corrido da las mismas y tarda la sexta
# parte, salvo que sea muy grande o que las fotos queden muy lejos una de otra.
LADO_SEGUIDO = 1920
SALTO = 120
CAJAS = (b"ftyp", b"moov", b"wide", b"mdat", b"free", b"skip")  # cómo empieza un MP4 o un MOV


class VideoNoAbre(Exception):
    """No es un video, está dañado o viene en un formato que no se puede leer."""


@dataclass(frozen=True)
class Cuadro:
    segundo: float
    foto: Foto
    lugar: int = 0


def sacar(flujo: BinaryIO, cuantos: int = CUANTOS) -> list[Cuadro]:
    """Hasta `cuantos`, a igual distancia. Quien llama cierra `flujo`."""
    comienzo = flujo.read(12)
    if comienzo[4:8] not in CAJAS:
        raise VideoNoAbre("tipo")
    copia = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False)  # noqa: SIM115 — Windows no deja abrirlo dos veces
    try:
        with copia:
            copia.write(comienzo)
            shutil.copyfileobj(flujo, copia, 1024 * 1024)
        return leer(copia.name, cuantos)
    finally:
        os.unlink(copia.name)


def leer(ruta: str | Path, cuantos: int = CUANTOS) -> list[Cuadro]:
    video = cv2.VideoCapture(str(ruta), cv2.CAP_FFMPEG)
    try:
        ancho, alto = video.get(cv2.CAP_PROP_FRAME_WIDTH), video.get(cv2.CAP_PROP_FRAME_HEIGHT)
        total, por_segundo = video.get(cv2.CAP_PROP_FRAME_COUNT), video.get(cv2.CAP_PROP_FPS)
        if not video.isOpened() or total < 1 or por_segundo <= 0 or not 0 < max(ancho, alto) <= LADO_MAXIMO:
            raise VideoNoAbre("dañado")
        salida = []
        seguido = max(ancho, alto) <= LADO_SEGUIDO and total / cuantos <= SALTO
        va = 0  # cuántas fotos del video ya pasaron
        for i in range(cuantos):
            segundo = (i + 0.5) * total / por_segundo / cuantos
            lugar = int(segundo * por_segundo + 0.5)
            while seguido and va <= lugar:
                seguido = video.grab()
                va += 1
            if seguido:
                bien, foto = video.retrieve()
            else:
                video.set(cv2.CAP_PROP_POS_MSEC, segundo * 1000)
                bien, foto = video.read()
            if bien and foto is not None:
                salida.append(Cuadro(segundo, reducir(foto, LADO), i))
        if not salida:
            raise VideoNoAbre("sin fotos")
        return salida
    except cv2.error as e:
        raise VideoNoAbre("dañado") from e
    finally:
        video.release()
