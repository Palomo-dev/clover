"""Fotos repartidas a lo largo de un video, con OpenCV. El video se abre desde una copia temporal que se borra."""

import os
import shutil
import tempfile
from collections.abc import Sequence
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
# Con `nitida`, al lado de cada foto se miran otras dos y queda la más nítida: con la mano en movimiento, una de cada
# tantas sale borrosa. Apagado de fábrica (`soc_revisor_foto_nitida`): un cartel es más nítido que una mano, y uno de un
# instante caía tres veces más en las fotos del producto.
AL_LADO = 0.25  # segundos
MAS_NITIDA = 1.15
CAJAS = (b"ftyp", b"moov", b"wide", b"mdat", b"free", b"skip")  # cómo empieza un MP4 o un MOV


class VideoNoAbre(Exception):
    """No es un video, está dañado o viene en un formato que no se puede leer."""


@dataclass(frozen=True)
class Cuadro:
    segundo: float
    foto: Foto
    lugar: int = 0


def sacar(flujo: BinaryIO, cuantos: int = CUANTOS, nitida: bool = False) -> list[Cuadro]:
    """Hasta `cuantos`, a igual distancia. Quien llama cierra `flujo`."""
    comienzo = flujo.read(12)
    if comienzo[4:8] not in CAJAS:
        raise VideoNoAbre("tipo")
    copia = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False)  # noqa: SIM115 — Windows no deja abrirlo dos veces
    try:
        with copia:
            copia.write(comienzo)
            shutil.copyfileobj(flujo, copia, 1024 * 1024)
        return leer(copia.name, cuantos, nitida)
    finally:
        os.unlink(copia.name)


def en(ruta: str | Path, segundos: Sequence[float]) -> list[Cuadro]:
    """Las fotos de esos segundos, en orden. Las que no abren no salen."""
    video = cv2.VideoCapture(str(ruta), cv2.CAP_FFMPEG)
    try:
        salida = []
        for segundo in sorted(segundos):
            video.set(cv2.CAP_PROP_POS_MSEC, segundo * 1000)
            bien, foto = video.read()
            if bien and foto is not None:
                salida.append(Cuadro(segundo, reducir(foto, LADO)))
        return salida
    except cv2.error:
        return []
    finally:
        video.release()


def _nitidez(foto: Foto) -> float:
    gris = cv2.cvtColor(reducir(foto, 320), cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gris, cv2.CV_64F).var())


def _pasar(video: cv2.VideoCapture, va: int, lugares: list[int]) -> tuple[list[tuple[int, Foto]], int]:
    """Pasa el video desde la foto `va` y abre solo las de `lugares`. También dice en cuál quedó."""
    salida = []
    for lugar in lugares:
        while va <= lugar:
            if not video.grab():
                return salida, va
            va += 1
        abrio, foto = video.retrieve()
        if abrio and foto is not None:
            salida.append((lugar, foto))
    return salida, va


def _la_mas_nitida(fotos: list[tuple[int, Foto]], lugar: int) -> tuple[int, Foto]:
    """`fotos`: el número de cada foto del video y la foto."""
    notas = [(_nitidez(f) * (MAS_NITIDA if n == lugar else 1.0), n == lugar) for n, f in fotos]
    return fotos[max(range(len(fotos)), key=notas.__getitem__)]


def leer(ruta: str | Path, cuantos: int = CUANTOS, nitida: bool = False) -> list[Cuadro]:
    video = cv2.VideoCapture(str(ruta), cv2.CAP_FFMPEG)
    try:
        ancho, alto = video.get(cv2.CAP_PROP_FRAME_WIDTH), video.get(cv2.CAP_PROP_FRAME_HEIGHT)
        total, por_segundo = video.get(cv2.CAP_PROP_FRAME_COUNT), video.get(cv2.CAP_PROP_FPS)
        if not video.isOpened() or total < 1 or por_segundo <= 0 or not 0 < max(ancho, alto) <= LADO_MAXIMO:
            raise VideoNoAbre("dañado")
        salida = []
        seguido = max(ancho, alto) <= LADO_SEGUIDO and total / cuantos <= SALTO
        va = 0  # cuántas fotos del video ya pasaron
        paso = min(round(AL_LADO * por_segundo), int(total / cuantos / 3))
        for i in range(cuantos):
            segundo = (i + 0.5) * total / por_segundo / cuantos
            lugar = int(segundo * por_segundo + 0.5)
            lugares = sorted({max(0, lugar - paso), lugar, lugar + paso}) if nitida else [lugar]
            if seguido:
                cerca, va = _pasar(video, va, lugares)
                seguido = bool(cerca) if nitida else va > lugar
            if not seguido:
                video.set(cv2.CAP_PROP_POS_MSEC, (lugares[0] / por_segundo if nitida else segundo) * 1000)
                cerca, _ = _pasar(video, lugares[0], lugares)
            if cerca:
                este, foto = _la_mas_nitida(cerca, lugar) if nitida else cerca[0]
                salida.append(Cuadro(segundo + (este - lugar) / por_segundo, reducir(foto, LADO), i))
        if not salida:
            raise VideoNoAbre("sin fotos")
        return salida
    except cv2.error as e:
        raise VideoNoAbre("dañado") from e
    finally:
        video.release()
