"""Los datos de verificación que van dentro del PDF del boleto (§7.2: verificar «cargando o arrastrando el boleto en
formato PDF»). El PDF lo dibuja `app/documentos/personas.py`.

En el diccionario de información del archivo van, en base64, el contenido canónico con que se calculó la huella
(`/CloverContenido`) y los datos visibles (`/CloverVisible`). Así el verificador recalcula la huella desde el
archivo y, si no coincide, muestra qué dato cambió (TC2c).
"""

import base64
import json
import re
from typing import Any

from app.modulos.transparencia.comun import canonico

_RE_META = re.compile(rb"/(CloverContenido|CloverVisible|CloverVersion) \(([A-Za-z0-9+/=._-]*)\)")


def datos_ocultos(contenido: dict[str, Any], visible: dict[str, Any], version: str) -> dict[str, str]:
    """Lo que el PDF lleva por dentro para que el verificador recalcule la huella desde el archivo."""
    return {
        "CloverContenido": base64.b64encode(canonico(contenido)).decode(),
        "CloverVisible": base64.b64encode(canonico(visible)).decode(),
        "CloverVersion": version,
    }


def leer(datos: bytes) -> dict[str, Any] | None:
    """Datos de verificación de un PDF de boleto de Clover, o None si no los tiene."""
    if not datos.startswith(b"%PDF"):
        return None
    encontrados: dict[str, bytes] = {}
    for clave, valor in _RE_META.findall(datos):
        encontrados[clave.decode()] = valor
    if "CloverContenido" not in encontrados:
        return None
    try:
        contenido = json.loads(base64.b64decode(encontrados["CloverContenido"], validate=True))
        visible = (
            json.loads(base64.b64decode(encontrados["CloverVisible"], validate=True))
            if "CloverVisible" in encontrados
            else {}
        )
    except (ValueError, json.JSONDecodeError):
        return None
    if not isinstance(contenido, dict):
        return None
    return {
        "contenido": contenido,
        "visible": visible if isinstance(visible, dict) else {},
        "version": encontrados.get("CloverVersion", b"").decode(errors="replace"),
    }
