"""Adaptador de almacenamiento del contenido de los archivos.

    Almacen.guardar(contenido: bytes, extension) -> ruta_interna
    Almacen.guardar_partes(partes: Iterable[bytes], extension) -> ruta_interna   (sin cargar todo en memoria)
    Almacen.abrir(ruta_interna) -> BinaryIO   (flujo de lectura; quien lo pide lo cierra)
    Almacen.guardar_reducida(ruta_interna, ancho, contenido) -> ruta     (la foto en WebP, al lado de la original)
    Almacen.borrar(ruta_interna) -> None       (idempotente; con sus reducidas)

- `AlmacenLocal` escribe en `CARPETA_ALMACEN` (local y ensayo). El nombre lo genera el servidor
  (`AAAA/MM/DD/<uuid>.<ext>`): nunca se usa el nombre ni la ruta que manda el usuario. Al abrir o borrar
  se valida la ruta con un patrón estricto y se comprueba que, ya resuelta, queda DENTRO de la carpeta base
  (sin `..`, sin rutas absolutas, sin enlaces simbólicos ni uniones).
- `AlmacenNoConfigurado` (producción): todavía no hay almacenamiento privado real; falla con un error claro.

`almacen_actual()` devuelve el que corresponde al entorno. Lee `CARPETA_ALMACEN` en cada llamada, así que
las pruebas la cambian con monkeypatch.
"""

import contextlib
import os
import re
import uuid
from collections.abc import Iterable
from pathlib import Path, PurePosixPath
from typing import BinaryIO, Protocol

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover

# <backend>/almacen. El integrador la pasa a Settings y al .gitignore.
CARPETA_ALMACEN = Path(obtener_settings().almacen_carpeta or Path(__file__).resolve().parents[3] / "almacen")

EXTENSIONES_PERMITIDAS = frozenset({"pdf", "jpg", "png", "webp", "mp4", "mov"})

# Única forma válida de una ruta interna: la que genera `AlmacenLocal.guardar`.
_PATRON_RUTA = re.compile(r"^\d{4}/\d{2}/\d{2}/[0-9a-f]{32}(-(320|800|1600)\.webp|\.(pdf|jpg|png|webp|mp4|mov))$")
ANCHOS_REDUCIDOS = (320, 800, 1600)


class RutaAlmacenInvalida(ValueError):
    """La ruta interna no tiene la forma que genera el servidor o se sale de la carpeta base.

    No debería pasar nunca desde la API (la ruta la genera el servidor y no sale de él): si pasa, es un
    error interno o un intento de manipulación, y se trata como error 500 sin detalles.
    """


def ruta_reducida(ruta_interna: str, ancho: int) -> str:
    """Dónde vive una foto en ese ancho. Solo depende de la original: no hay que anotarla en la base."""
    return f"{ruta_interna.rsplit('.', 1)[0]}-{ancho}.webp"


def rutas_reducidas(ruta_interna: str) -> list[str]:
    if not isinstance(ruta_interna, str):
        return []
    es_foto = ruta_interna.rsplit(".", 1)[-1] in ("jpg", "png", "webp")
    return [ruta_reducida(ruta_interna, a) for a in ANCHOS_REDUCIDOS] if es_foto else []


class Almacen(Protocol):
    def guardar(self, contenido: bytes, extension: str) -> str: ...

    def guardar_partes(self, partes: Iterable[bytes], extension: str) -> str: ...

    def guardar_reducida(self, ruta_interna: str, ancho: int, contenido: bytes) -> str: ...

    def abrir(self, ruta_interna: str) -> BinaryIO: ...

    def borrar(self, ruta_interna: str) -> None: ...


class AlmacenLocal:
    """Carpeta local. Solo para local y ensayo."""

    def __init__(self, carpeta_base: Path) -> None:
        self.base = Path(carpeta_base)

    # --- escritura ---------------------------------------------------------------------------------------
    def guardar(self, contenido: bytes, extension: str) -> str:
        return self.guardar_partes([contenido], extension)

    def guardar_partes(self, partes: Iterable[bytes], extension: str) -> str:
        ext = extension.lower().lstrip(".")
        if ext not in EXTENSIONES_PERMITIDAS:
            raise RutaAlmacenInvalida("extensión no permitida")
        hoy = reloj.hoy_bogota()
        ruta = f"{hoy:%Y}/{hoy:%m}/{hoy:%d}/{uuid.uuid4().hex}.{ext}"
        self._escribir(ruta, partes)
        return ruta

    def guardar_reducida(self, ruta_interna: str, ancho: int, contenido: bytes) -> str:
        ruta = ruta_reducida(ruta_interna, ancho)
        if not _PATRON_RUTA.fullmatch(ruta):
            raise RutaAlmacenInvalida("ruta interna con forma inválida")
        self._escribir(ruta, [contenido])
        return ruta

    def _escribir(self, ruta: str, partes: Iterable[bytes]) -> None:
        base = self._base_resuelta(crear=True)
        destino = base.joinpath(*PurePosixPath(ruta).parts)
        destino.parent.mkdir(parents=True, exist_ok=True)
        # Se comprueba también la carpeta del día: si alguien la cambió por un enlace, no se escribe.
        if destino.parent.resolve(strict=True) != destino.parent:
            raise RutaAlmacenInvalida("la carpeta del día no está dentro del almacén")
        temporal = destino.with_name(f".{destino.name}.{uuid.uuid4().hex[:8]}.parcial")
        try:
            with open(temporal, "xb") as f:  # «x»: nunca sobreescribe
                for parte in partes:
                    f.write(parte)
                f.flush()
                os.fsync(f.fileno())
            os.replace(temporal, destino)
        except BaseException:
            temporal.unlink(missing_ok=True)
            raise

    # --- lectura y borrado ---------------------------------------------------------------------------------
    def abrir(self, ruta_interna: str) -> BinaryIO:
        # El flujo lo cierra quien lo pide (la descarga lo cierra al terminar de enviarlo).
        return open(self._resolver(ruta_interna), "rb")

    def borrar(self, ruta_interna: str) -> None:
        for una in (ruta_interna, *rutas_reducidas(ruta_interna)):
            with contextlib.suppress(FileNotFoundError):
                self._resolver(una).unlink(missing_ok=True)

    # --- validación de rutas ---------------------------------------------------------------------------------
    def _base_resuelta(self, crear: bool = False) -> Path:
        if crear:
            self.base.mkdir(parents=True, exist_ok=True)
        return self.base.resolve(strict=True)

    def _resolver(self, ruta_interna: str) -> Path:
        """Ruta absoluta del archivo, solo si la ruta interna es de las nuestras y queda dentro de la base."""
        if not isinstance(ruta_interna, str) or not _PATRON_RUTA.fullmatch(ruta_interna):
            raise RutaAlmacenInvalida("ruta interna con forma inválida")
        base = self._base_resuelta()
        candidato = base.joinpath(*PurePosixPath(ruta_interna).parts)
        real = candidato.resolve(strict=True)  # FileNotFoundError si no existe
        # Si algún tramo es un enlace (simbólico o unión), la ruta real no coincide con la literal.
        if real != candidato or not real.is_relative_to(base) or not real.is_file():
            raise RutaAlmacenInvalida("la ruta se sale de la carpeta del almacén")
        return real


class AlmacenNoConfigurado:
    """Producción: todavía no hay almacenamiento privado real (objeto cifrado con URLs firmadas)."""

    def _fallar(self) -> ErrorClover:
        return ErrorClover(
            "ALMACEN_NO_CONFIGURADO",
            "Todavía no podemos recibir ni entregar archivos. Inténtalo más tarde.",
            503,
        )

    def guardar(self, contenido: bytes, extension: str) -> str:
        raise self._fallar()

    def guardar_partes(self, partes: Iterable[bytes], extension: str) -> str:
        raise self._fallar()

    def guardar_reducida(self, ruta_interna: str, ancho: int, contenido: bytes) -> str:
        raise self._fallar()

    def abrir(self, ruta_interna: str) -> BinaryIO:
        raise self._fallar()

    def borrar(self, ruta_interna: str) -> None:
        raise self._fallar()


def almacen_actual() -> Almacen:
    """`CLOVER_ALMACEN=s3` → balde compatible con S3; si no, disco local fuera de producción."""
    if obtener_settings().almacen == "s3":
        from app.modulos.archivos.almacen_s3 import almacen_s3

        return almacen_s3()
    if obtener_settings().es_produccion:
        return AlmacenNoConfigurado()
    return AlmacenLocal(CARPETA_ALMACEN)
