"""La dirección de una foto que puede cambiar (la de una persona o la de un grupo).

Lleva una versión que sale de la foto misma: al cambiarla cambia la dirección, y ninguna app ni navegador se queda
mostrando la anterior. La versión no deja ver la referencia del archivo.
"""

import hashlib

from app.modulos.archivos.servicio import PREFIJO_REFERENCIA


def con_version(ruta: str, ref: str | None) -> str | None:
    """`/perfiles/US-1/foto?v=1a2b3c4d`; nada si no hay una foto que se pueda abrir."""
    if not ref or not ref.startswith(PREFIJO_REFERENCIA):
        return None
    return f"{ruta}?v={hashlib.sha256(ref.encode()).hexdigest()[:8]}"


def foto_perfil(codigo: str, ref: str | None) -> str | None:
    return con_version(f"/perfiles/{codigo}/foto", ref)


def foto_grupo(codigo: str, ref: str | None) -> str | None:
    return con_version(f"/grupos/{codigo}/foto", ref)
