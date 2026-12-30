"""Abrir la foto y medir si sirve. Trabaja en memoria: aquí no se escribe nada en disco."""

import io
from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image, ImageOps

from app.core.errores import ErrorClover

PUNTOS_MAXIMO = 60_000_000  # más que la cámara de un celular; evita imágenes hechas para agotar la memoria
LADO_MAXIMO = 4200

Foto = np.ndarray  # BGR, 8 bits


def abrir(contenido: bytes, formatos: tuple[str, ...] = ("JPEG", "PNG")) -> Foto:
    """La foto derecha (según la cámara) y en color. 422 si no se puede abrir."""
    try:
        with Image.open(io.BytesIO(contenido), formats=formatos) as img:
            if img.width * img.height > PUNTOS_MAXIMO:
                raise ErrorClover("FOTO_MUY_GRANDE", "La foto es demasiado grande. Toma otra.", 422)
            rgb = ImageOps.exif_transpose(img).convert("RGB")
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as e:
        raise ErrorClover("FOTO_NO_ABRE", "No pudimos abrir la foto. Toma otra.", 422) from e
    foto = cv2.cvtColor(np.asarray(rgb), cv2.COLOR_RGB2BGR)
    return reducir(foto, LADO_MAXIMO)


def reducir(foto: Foto, lado: int) -> Foto:
    alto, ancho = foto.shape[:2]
    escala = lado / max(alto, ancho)
    if escala >= 1:
        return foto
    return cv2.resize(foto, (round(ancho * escala), round(alto * escala)), interpolation=cv2.INTER_AREA)


def recortar(foto: Foto, caja: tuple[float, float, float, float], margen: float = 0.0) -> Foto:
    """`caja`: x1, y1, x2, y2 en puntos. `margen`: parte del ancho y del alto que se agrega por cada lado."""
    alto, ancho = foto.shape[:2]
    x1, y1, x2, y2 = caja
    mx, my = (x2 - x1) * margen, (y2 - y1) * margen
    a, b = max(0, int(y1 - my)), min(alto, int(y2 + my) + 1)
    c, d = max(0, int(x1 - mx)), min(ancho, int(x2 + mx) + 1)
    return foto[a:b, c:d]


@dataclass(frozen=True)
class Calidad:
    nitidez: float  # cuánto detalle fino hay; una foto movida o desenfocada queda baja
    luz: float  # 0 a 255
    reflejo: float  # parte de la zona quemada en blanco, 0 a 1
    color: float  # saturación media, 0 a 255: una fotocopia queda casi en cero


def medir(foto: Foto) -> Calidad:
    """Siempre sobre el mismo tamaño: así el resultado no depende de los megapíxeles de la cámara."""
    gris = cv2.cvtColor(foto, cv2.COLOR_BGR2GRAY)
    chica = cv2.resize(gris, (900, max(1, round(900 * gris.shape[0] / gris.shape[1]))), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(reducir(foto, 700), cv2.COLOR_BGR2HSV)
    # Solo cuentan las manchas grandes: las letras claras y el borde del plástico no son un reflejo.
    blanco = cv2.morphologyEx((chica >= 252).astype(np.uint8), cv2.MORPH_OPEN, np.ones((25, 25), np.uint8))
    return Calidad(
        nitidez=float(cv2.Laplacian(chica, cv2.CV_64F).var()),
        luz=float(gris.mean()),
        reflejo=float(blanco.mean()),
        color=float(hsv[..., 1].mean()),
    )
