"""Dónde quedan los archivos: una carpeta en local, o lo que hable S3 (R2) en internet.

Hay dos sitios: el público (`v/<codigo>/…`, lo que reparte la red) y el privado (`estado/…`, lo que el empaque necesita
para seguir donde iba si se reinicia).
"""

import base64
import hashlib
import hmac
import http.client
import json
import os
import re
import shutil
import threading
import time
import urllib.parse
import xml.etree.ElementTree as ET
from collections.abc import Callable, Iterable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol
from xml.sax.saxutils import escape

from .config import Config
from .listas import CALIDADES

RUTA = re.compile(r"v/[a-z0-9]{20,40}/(?:(?:alta|media|baja|audio)/)?[a-z]+[0-9]*\.(?:m3u8|m4s|mp4|json)")
TIPOS = {
    "m3u8": "application/vnd.apple.mpegurl",
    "m4s": "video/iso.segment",
    "mp4": "video/mp4",
    "json": "application/json",
}
EN_VIVO, LISTA, PULSO, TERMINADO = 300, 1, 2, 31_536_000
PAR = ThreadPoolExecutor(12, thread_name_prefix="almacen")  # solo lo que está al aire
DESPACIO = ThreadPoolExecutor(4, thread_name_prefix="despacio")  # lo que no corre prisa: nunca le quita el turno a PAR
TANDA = 200
LLENO = 200_000_000  # bytes: con menos libres ya no se guarda video, para que quepan las listas y las anotaciones


class ErrorAlmacen(Exception):
    """El almacén no respondió o dijo que no."""


FALLAS = (ErrorAlmacen, OSError)  # a una carpeta se le puede acabar el disco


def duracion_en_red(ruta: str, terminado: bool = False) -> str:
    """El `Cache-Control`. En vivo un trozo dura poco, para poder cortar; lo terminado ya no cambia."""
    if ruta.endswith("pulso.json"):
        return f"public, max-age={PULSO}"
    if ruta.endswith("lista.m3u8") and not terminado:
        return f"public, max-age={LISTA}"
    return f"public, max-age={TERMINADO if terminado else EN_VIVO}, immutable"


class Almacen(Protocol):
    def poner(self, ruta: str, datos: bytes, terminado: bool = False) -> None: ...
    def terminar(self, rutas: list[str]) -> None:
        """Ya no cambian: pueden durar un año en la red."""

    def borrar_todo(self, codigo: str) -> None:
        """Deja de servir todo lo de esa transmisión, también en la red."""

    def anotar(self, ruta: str, datos: Any) -> None: ...
    def leer(self, ruta: str) -> Any: ...
    def anotadas(self, carpeta: str) -> list[str]: ...
    def olvidar(self, ruta: str) -> None: ...
    def libre(self) -> int | None:
        """Bytes que quedan. `None`: no se acaba."""


def varias(que: Callable[[Any], Any], de: Iterable[Any]) -> list[Any]:
    """A la vez. Si una falla, falla todo."""
    return list(PAR.map(que, de))


def por_tandas(que: Callable[[Any], Any], de: list[Any]) -> None:
    """Lo mismo para miles, sin afán: por tandas, para que dos largas se repartan el turno."""
    for n in range(0, len(de), TANDA):
        list(DESPACIO.map(que, de[n : n + TANDA]))


def escribir_pulso(almacen: Almacen, codigo: str, datos: dict[str, Any]) -> None:
    """Lo que cambia mientras está en vivo (comentarios, conectados…). Lo arma la API, máximo una vez por segundo."""
    almacen.poner(f"v/{codigo}/pulso.json", json.dumps(datos, ensure_ascii=False, separators=(",", ":")).encode())


# ---- en local


class Disco:
    """Una carpeta. La sirve `archivos.py`, que decide lo que dura cada cosa al responder."""

    def __init__(self, carpeta: str) -> None:
        self._base = Path(carpeta)
        self._base.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def _escribir(donde: Path, datos: bytes) -> None:
        donde.parent.mkdir(parents=True, exist_ok=True)
        aparte = donde.with_name(f".{donde.name}.{threading.get_ident()}")
        aparte.write_bytes(datos)
        os.replace(aparte, donde)  # o está entero, o no está

    def poner(self, ruta: str, datos: bytes, terminado: bool = False) -> None:
        if ruta.endswith((".m4s", ".mp4")) and self.libre() < LLENO:
            raise ErrorAlmacen("El disco está casi lleno.")
        self._escribir(self._base / ruta, datos)

    def libre(self) -> int:
        return shutil.disk_usage(self._base).free

    def terminar(self, rutas: list[str]) -> None:
        if rutas:
            self._escribir(self._base / "/".join(rutas[0].split("/")[:2]) / ".terminada", b"")

    def borrar_todo(self, codigo: str) -> None:
        carpeta = self._base / "v" / codigo
        if carpeta.exists():
            fuera = carpeta.with_name(f".{codigo}.{time.time_ns()}")
            os.replace(carpeta, fuera)  # deja de servirse de una vez; borrar miles de archivos se demora
            shutil.rmtree(fuera, ignore_errors=True)

    def anotar(self, ruta: str, datos: Any) -> None:
        self._escribir(self._base / "estado" / ruta, json.dumps(datos).encode())

    def leer(self, ruta: str) -> Any:
        try:
            return json.loads((self._base / "estado" / ruta).read_bytes())
        except FileNotFoundError:
            return None

    def anotadas(self, carpeta: str) -> list[str]:
        donde = self._base / "estado" / carpeta
        return sorted(f"{carpeta}/{x.name}" for x in donde.glob("[!.]*")) if donde.is_dir() else []

    def olvidar(self, ruta: str) -> None:
        donde = self._base / "estado" / ruta
        if donde.is_dir():
            shutil.rmtree(donde, ignore_errors=True)
        else:
            donde.unlink(missing_ok=True)


# ---- lo que hable S3


class S3:
    """Firma AWS V4 con la biblioteca estándar, como el almacén de la API."""

    def __init__(self, c: Config, purgar: Callable[[str], None] | None = None) -> None:
        self._c, self._u = c, urllib.parse.urlsplit(c.s3_url)
        if self._u.scheme != "https" and self._u.hostname not in ("127.0.0.1", "localhost"):
            raise ErrorAlmacen("El almacén tiene que ser https.")
        self._hilo = threading.local()
        self._purgar = purgar or (lambda codigo: purgar_cloudflare(c, codigo))

    def _firmar(self, metodo: str, ruta: str, consulta: str, cabeceras: dict[str, str], huella: str) -> dict[str, str]:
        ahora = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        todas = cabeceras | {"host": self._u.netloc, "x-amz-date": ahora, "x-amz-content-sha256": huella}
        nombres = sorted(todas)
        canonica = "\n".join(
            [metodo, ruta, consulta, *(f"{k}:{todas[k]}" for k in nombres), "", ";".join(nombres), huella]
        )
        alcance = f"{ahora[:8]}/{self._c.s3_region}/s3/aws4_request"
        texto = f"AWS4-HMAC-SHA256\n{ahora}\n{alcance}\n{hashlib.sha256(canonica.encode()).hexdigest()}"
        k = ("AWS4" + self._c.s3_secreto).encode()
        for parte in alcance.split("/"):
            k = hmac.new(k, parte.encode(), hashlib.sha256).digest()
        firma = hmac.new(k, texto.encode(), hashlib.sha256).hexdigest()
        quien = f"Credential={self._c.s3_llave}/{alcance}, SignedHeaders={';'.join(nombres)}, Signature={firma}"
        return todas | {"authorization": f"AWS4-HMAC-SHA256 {quien}"}

    def _pedir(
        self,
        metodo: str,
        balde: str,
        llave: str = "",
        datos: bytes = b"",
        cabeceras: dict[str, str] | None = None,
        consulta: dict[str, str] | None = None,
    ) -> tuple[int, bytes]:
        ruta = self._u.path + urllib.parse.quote(f"/{balde}/{llave}" if llave else f"/{balde}")
        q = urllib.parse.urlencode(sorted((consulta or {}).items()), quote_via=urllib.parse.quote)
        huella, falla = hashlib.sha256(datos).hexdigest(), ""
        for intento in range(4):
            if intento:
                time.sleep(0.2 * 2**intento)
            try:
                con = getattr(self._hilo, "con", None)
                if con is None:
                    clase = http.client.HTTPSConnection if self._u.scheme == "https" else http.client.HTTPConnection
                    con = self._hilo.con = clase(self._u.netloc, timeout=5)
                con.request(
                    metodo, f"{ruta}?{q}" if q else ruta, datos, self._firmar(metodo, ruta, q, cabeceras or {}, huella)
                )
                r = con.getresponse()
                cuerpo = r.read()
            except (OSError, http.client.HTTPException) as e:
                self._hilo.con, falla = None, type(e).__name__
                continue
            if r.status < 500 and r.status != 429:
                if r.status < 300 or r.status == 404:
                    return r.status, cuerpo
                raise ErrorAlmacen(f"El almacén respondió {r.status} en {metodo}.")
            falla = str(r.status)
        raise ErrorAlmacen(f"El almacén no respondió ({falla}) en {metodo}.")

    @staticmethod
    def _cabeceras(ruta: str, terminado: bool) -> dict[str, str]:
        return {
            "cache-control": duracion_en_red(ruta, terminado),
            "content-type": TIPOS[ruta.rsplit(".", 1)[-1]],
        }

    def poner(self, ruta: str, datos: bytes, terminado: bool = False) -> None:
        self._pedir("PUT", self._c.s3_balde, ruta, datos, self._cabeceras(ruta, terminado))

    def terminar(self, rutas: list[str]) -> None:
        def una(ruta: str) -> None:
            otra = {"x-amz-copy-source": f"/{self._c.s3_balde}/{ruta}", "x-amz-metadata-directive": "REPLACE"}
            estado, _ = self._pedir("PUT", self._c.s3_balde, ruta, b"", self._cabeceras(ruta, True) | otra)
            if estado == 404:
                raise ErrorAlmacen("Falta un archivo de la grabación.")

        por_tandas(una, rutas)

    def libre(self) -> None:
        return None

    def _listar(self, balde: str, prefijo: str) -> list[str]:
        salida: list[str] = []
        sigue = ""
        while True:
            q = {"list-type": "2", "prefix": prefijo} | ({"continuation-token": sigue} if sigue else {})
            xml = ET.fromstring(self._pedir("GET", balde, consulta=q)[1])  # noqa: S314 (lo responde el almacén propio)
            salida += [x.text or "" for x in xml.iterfind("{*}Contents/{*}Key")]
            sigue = xml.findtext("{*}NextContinuationToken") or ""
            if not sigue:
                return salida

    def borrar_todo(self, codigo: str) -> None:
        # Primero lo que deja seguir viendo, sin averiguar qué más hay: en una larga son miles y se demora.
        donde = [f"v/{codigo}/", *(f"v/{codigo}/{c}/" for c in CALIDADES)]
        self._borrar(self._c.s3_balde, [f"{d}{x}.m3u8" for d in donde for x in ("lista", "grabacion")])
        rutas = self._listar(self._c.s3_balde, f"v/{codigo}/")
        self._borrar(self._c.s3_balde, [r for r in rutas if r.endswith(".m3u8")])
        self._borrar(self._c.s3_balde, [r for r in rutas if not r.endswith(".m3u8")])
        self._purgar(codigo)

    def _borrar(self, balde: str, rutas: list[str]) -> None:
        """Hasta mil en cada pedido."""
        for n in range(0, len(rutas), 1000):
            dentro = "".join(f"<Object><Key>{escape(r)}</Key></Object>" for r in rutas[n : n + 1000])
            datos = f"<Delete><Quiet>true</Quiet>{dentro}</Delete>".encode()
            md5 = base64.b64encode(hashlib.md5(datos, usedforsecurity=False).digest()).decode()  # lo exige S3
            _, dicho = self._pedir("POST", balde, datos=datos, cabeceras={"content-md5": md5}, consulta={"delete": ""})
            if b"<Error>" in dicho:
                raise ErrorAlmacen("El almacén no borró todo.")

    def anotar(self, ruta: str, datos: Any) -> None:
        self._pedir("PUT", self._c.s3_balde_estado, ruta, json.dumps(datos).encode())

    def leer(self, ruta: str) -> Any:
        estado, cuerpo = self._pedir("GET", self._c.s3_balde_estado, ruta)
        return None if estado == 404 else json.loads(cuerpo)

    def anotadas(self, carpeta: str) -> list[str]:
        return sorted(self._listar(self._c.s3_balde_estado, f"{carpeta}/"))

    def olvidar(self, ruta: str) -> None:
        self._borrar(self._c.s3_balde_estado, [ruta, *self.anotadas(ruta)])


def purgar_cloudflare(c: Config, codigo: str, con: Any = None) -> None:
    """Saca de la red lo que quedó guardado de esa transmisión. Sin zona configurada no hay red que purgar."""
    if not c.cf_zona:
        return
    con = con or http.client.HTTPSConnection("api.cloudflare.com", timeout=8)
    cuerpo = json.dumps({"prefixes": [f"{urllib.parse.urlsplit(c.publica).netloc}/v/{codigo}"]})
    try:
        con.request(
            "POST",
            f"/client/v4/zones/{c.cf_zona}/purge_cache",
            cuerpo,
            {"Authorization": f"Bearer {c.cf_llave}", "Content-Type": "application/json"},
        )
        estado = con.getresponse().status
    except (OSError, http.client.HTTPException) as e:
        raise ErrorAlmacen("La red no respondió al purgar.") from e
    if estado != 200:
        raise ErrorAlmacen(f"La red respondió {estado} al purgar.")


def abrir(c: Config) -> Almacen:
    return S3(c) if c.almacen == "s3" else Disco(c.carpeta)
