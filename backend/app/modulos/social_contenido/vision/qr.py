"""Códigos QR en una foto: llevan a un teléfono, un enlace o un pago por fuera de Clover sin que se lea en pantalla."""

from urllib.parse import urlsplit

import cv2

from app.core.config import obtener_settings
from app.modulos.identidad.imagen import Foto


def _es_de_clover(dice: str) -> bool:
    s = obtener_settings()
    suyos = {urlsplit(u).hostname for u in (s.url_publica, s.url_verificador)}
    try:
        partes = urlsplit(dice.strip())
    except ValueError:
        return False
    return partes.scheme in ("http", "https") and partes.hostname in suyos and partes.username is None


def ajeno(foto: Foto) -> bool:
    """¿Muestra un código que se deja leer y no es de Clover? Lo que dice no se guarda."""
    try:
        bien, dicen, _, _ = cv2.QRCodeDetector().detectAndDecodeMulti(foto)
    except cv2.error:  # una foto rara no puede dejar el video sin mirar
        return False
    return bool(bien) and any(d and not _es_de_clover(d) for d in dicen)
