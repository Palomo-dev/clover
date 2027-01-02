"""De dónde salen los correos que se reenvían a Clover.

    buzon() -> Buzon | None          según CLOVER_BREB_BUZON: «carpeta:/ruta» o «s3:balde/prefijo»; vacío, ninguno

Amazon SES deja cada correo en `entrada/`. Cuando ya se leyó pasa a `revisados/`, y a los 30 días se borra (en S3 lo
hace la regla del balde; en la carpeta, `purgar`). En el computador se leen los archivos que se pongan en `entrada/`.
"""

import html
import re
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Protocol
from urllib.parse import quote, urlencode

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.archivos.almacen_s3 import FirmadorV4, RespuestaS3, TransporteS3, config_almacen, transporte_urllib
from app.modulos.archivos.credenciales_aws import Credenciales, credenciales_de_tarea
from app.modulos.breb.lector import TOPE

ENTRADA, REVISADOS = "entrada/", "revisados/"
_SEGUNDOS = 20.0
_VACIO = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"


class Buzon(Protocol):
    def pendientes(self, cuantos: int) -> list[str]: ...

    def leer(self, id_: str) -> bytes:
        """A lo sumo un poco más de lo que acepta el lector: uno enorme no llena la memoria."""

    def archivar(self, id_: str) -> None: ...

    def purgar(self, dias: int) -> int: ...


class Carpeta:
    def __init__(self, raiz: str) -> None:
        self.raiz = Path(raiz)

    def pendientes(self, cuantos: int) -> list[str]:
        entrada = self.raiz / ENTRADA
        archivos = [p for p in entrada.iterdir() if p.is_file()] if entrada.is_dir() else []
        return [p.name for p in sorted(archivos, key=lambda p: (p.stat().st_mtime, p.name))[:cuantos]]

    def leer(self, id_: str) -> bytes:
        with (self.raiz / ENTRADA / id_).open("rb") as f:
            return f.read(TOPE + 1)

    def archivar(self, id_: str) -> None:
        destino = self.raiz / REVISADOS
        destino.mkdir(parents=True, exist_ok=True)
        (self.raiz / ENTRADA / id_).replace(destino / id_)

    def purgar(self, dias: int) -> int:
        limite = (reloj.ahora() - timedelta(days=dias)).timestamp()
        viejos = [p for c in (ENTRADA, REVISADOS) for p in (self.raiz / c).glob("*") if p.stat().st_mtime < limite]
        for p in viejos:
            p.unlink(missing_ok=True)
        return len(viejos)


class BuzonS3:
    """Con el permiso de la tarea: listar, leer, copiar a `revisados/` y borrar de `entrada/`. Nada más."""

    def __init__(
        self,
        balde: str,
        prefijo: str,
        region: str,
        credenciales: Credenciales,
        transporte: TransporteS3 = transporte_urllib,
    ) -> None:
        self.balde, self.region = balde, region
        self.prefijo = f"{prefijo.strip('/')}/" if prefijo.strip("/") else ""
        self._credenciales, self._transporte = credenciales, transporte

    def _pedir(self, metodo: str, llave: str, consulta: str = "", **cabeceras: str) -> RespuestaS3:
        c = self._credenciales.obtener()
        firmador = FirmadorV4(c.llave_id, c.secreto, self.region, token=c.token)
        url = f"https://{self.balde}.s3.{self.region}.amazonaws.com/{quote(llave, safe='/-_.~')}{consulta}"
        todas = {k.replace("_", "-"): v for k, v in cabeceras.items()}
        firmadas = firmador.firmar_cabeceras(metodo, url, todas, _VACIO, datetime.now(UTC))
        return self._transporte(metodo, url, firmadas, None, _SEGUNDOS)

    @staticmethod
    def _cuerpo(r: RespuestaS3, tope: int) -> bytes:
        if r.estado not in (200, 204):
            raise OSError(f"S3 respondió {r.estado}")
        if r.flujo is None:
            return b""
        try:
            return r.flujo.read(tope)
        finally:
            r.flujo.close()

    def pendientes(self, cuantos: int) -> list[str]:
        raiz = self.prefijo + ENTRADA
        consulta = "?" + urlencode({"list-type": "2", "max-keys": str(cuantos), "prefix": raiz}, quote_via=quote)
        xml = self._cuerpo(self._pedir("GET", "", consulta), 2_000_000).decode("utf-8")
        llaves = [html.unescape(k) for k in re.findall(r"<Key>([^<]+)</Key>", xml)]
        return [k.removeprefix(raiz) for k in llaves if k != raiz]

    def leer(self, id_: str) -> bytes:
        return self._cuerpo(self._pedir("GET", self.prefijo + ENTRADA + id_), TOPE + 1)

    def archivar(self, id_: str) -> None:
        desde = self.prefijo + ENTRADA + id_
        origen = f"/{self.balde}/{quote(desde, safe='/-_.~')}"
        copia = self._cuerpo(
            self._pedir("PUT", self.prefijo + REVISADOS + id_, **{"x-amz-copy-source": origen}), 100_000
        )
        if b"<Error>" in copia:  # una copia puede fallar después de responder 200
            raise OSError("S3 no copió el correo")
        self._cuerpo(self._pedir("DELETE", desde), 10_000)

    def purgar(self, dias: int) -> int:
        return 0


@lru_cache
def _armar(valor: str) -> Buzon | None:
    tipo, _, donde = valor.partition(":")
    if not valor:
        return None
    if tipo == "carpeta" and donde:
        return Carpeta(donde)
    if tipo == "s3" and donde:
        balde, _, prefijo = donde.partition("/")
        return BuzonS3(balde, prefijo, config_almacen().s3_region, credenciales_de_tarea())
    raise RuntimeError("CLOVER_BREB_BUZON debe ser «carpeta:/ruta» o «s3:balde/prefijo».")


def buzon() -> Buzon | None:
    return _armar(obtener_settings().breb_buzon.strip())
