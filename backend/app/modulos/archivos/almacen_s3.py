"""Almacén de archivos compatible con la API de S3 (AWS S3, Cloudflare R2, almacenamiento de Supabase, MinIO).

Archivo nuevo del piloto: no cambia `almacen.py`. Se elige con `CLOVER_ALMACEN=s3` (el núcleo lo conecta en
`almacen_actual()`: ver infra/PEDIDOS.md, pedido N3).

Mismas reglas que `AlmacenLocal`:
- El nombre lo genera el servidor (`AAAA/MM/DD/<uuid>.<ext>`), solo con las extensiones permitidas.
- Al abrir, borrar o firmar se exige el mismo patrón estricto de ruta (nada de `..`, rutas absolutas ni otras
  llaves del balde). Todo vive bajo `CLOVER_S3_PREFIJO`.
- `url_firmada(ruta, segundos)` da un enlace de descarga firmado y corto (máximo 15 minutos).

Credenciales: con `CLOVER_S3_ACCESS_KEY_ID` y `CLOVER_S3_SECRET_ACCESS_KEY` se usan esas llaves (R2, Supabase,
MinIO). Sin ellas, en ECS se usa el rol de la tarea (temporales, se renuevan solas: `credenciales_aws.py`).

Firma AWS Signature V4 hecha aquí, con la biblioteca estándar: sin boto3 ni dependencias nuevas. El secreto
nunca sale del proceso (solo viaja la firma) y nunca va en errores ni registros.
"""

from __future__ import annotations

import hashlib
import hmac
import io
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any, BinaryIO

import structlog
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.archivos.almacen import (
    _PATRON_RUTA,
    EXTENSIONES_PERMITIDAS,
    RutaAlmacenInvalida,
    ruta_reducida,
    rutas_reducidas,
)
from app.modulos.archivos.credenciales_aws import (
    Credenciales,
    CredencialesFijas,
    credenciales_de_tarea,
    hay_rol_de_tarea,
)

log = structlog.get_logger("clover.almacen")

URL_MAXIMO_SEGUNDOS = 900
TIPOS_CONTENIDO = {
    "pdf": "application/pdf",
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "mp4": "video/mp4",
    "mov": "video/quicktime",
}
_VACIO = hashlib.sha256(b"").hexdigest()


class ConfigAlmacen(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore")

    almacen: str = "local"  # local | s3
    # AWS: https://s3.us-east-1.amazonaws.com · R2: https://<cuenta>.r2.cloudflarestorage.com
    # Supabase: https://<proyecto>.supabase.co/storage/v1/s3
    s3_endpoint: str = ""
    s3_region: str = "auto"  # R2: auto · AWS y Supabase: la región del balde
    s3_bucket: str = ""
    s3_access_key_id: str = ""
    s3_secret_access_key: SecretStr = SecretStr("")
    s3_prefijo: str = "clover/"
    s3_estilo_ruta: bool = True  # https://endpoint/balde/llave (R2, Supabase, MinIO). AWS acepta ambos.
    s3_url_segundos: int = 300
    s3_timeout_segundos: float = 30.0

    @property
    def usa_s3(self) -> bool:
        return self.almacen == "s3"

    @property
    def usa_rol_de_tarea(self) -> bool:
        """Sin llaves configuradas y dentro de ECS: firma el rol de la tarea."""
        return not self.s3_access_key_id and not self.s3_secret_access_key.get_secret_value() and hay_rol_de_tarea()

    def faltantes(self) -> list[str]:
        faltan = []
        rol = self.usa_rol_de_tarea
        if not self.s3_endpoint.startswith("https://"):
            faltan.append("CLOVER_S3_ENDPOINT")
        for nombre, valor in (
            ("CLOVER_S3_BUCKET", self.s3_bucket),
            ("CLOVER_S3_REGION", self.s3_region),
            ("CLOVER_S3_ACCESS_KEY_ID", rol or self.s3_access_key_id),
            ("CLOVER_S3_SECRET_ACCESS_KEY", rol or self.s3_secret_access_key.get_secret_value()),
        ):
            if not valor:
                faltan.append(nombre)
        return faltan


@lru_cache
def config_almacen() -> ConfigAlmacen:
    return ConfigAlmacen()


# ---- firma AWS Signature V4 ------------------------------------------------------------------------------------


def _hmac(llave: bytes, texto: str) -> bytes:
    return hmac.new(llave, texto.encode("utf-8"), hashlib.sha256).digest()


def _q(texto: str, seguro: str = "-_.~") -> str:
    return urllib.parse.quote(texto, safe=seguro)


class FirmadorV4:
    def __init__(self, llave_id: str, secreto: str, region: str, servicio: str = "s3", token: str = "") -> None:
        self.llave_id = llave_id
        self._secreto = secreto
        self._token = token  # solo con credenciales temporales (rol de la tarea)
        self.region = region
        self.servicio = servicio

    def __repr__(self) -> str:
        return f"FirmadorV4(llave_id={self.llave_id[:4]}…, region={self.region!r})"

    def _alcance(self, fecha: str) -> str:
        return f"{fecha}/{self.region}/{self.servicio}/aws4_request"

    def _firma(self, fecha: str, texto_a_firmar: str) -> str:
        k = _hmac(("AWS4" + self._secreto).encode("utf-8"), fecha)
        for parte in (self.region, self.servicio, "aws4_request"):
            k = _hmac(k, parte)
        return hmac.new(k, texto_a_firmar.encode("utf-8"), hashlib.sha256).hexdigest()

    @staticmethod
    def _canonica(
        metodo: str, url: str, cabeceras: dict[str, str], consulta: dict[str, str], carga_huella: str
    ) -> tuple[str, str]:
        partes = urllib.parse.urlsplit(url)
        ruta = _q(urllib.parse.unquote(partes.path or "/"), "/-_.~")
        cq = "&".join(f"{_q(k)}={_q(v)}" for k, v in sorted(consulta.items()))
        nombres = sorted(k.lower() for k in cabeceras)
        bajas = {k.lower(): " ".join(str(v).strip().split()) for k, v in cabeceras.items()}
        cc = "".join(f"{n}:{bajas[n]}\n" for n in nombres)
        firmadas = ";".join(nombres)
        return f"{metodo}\n{ruta}\n{cq}\n{cc}\n{firmadas}\n{carga_huella}", firmadas

    def firmar_cabeceras(
        self, metodo: str, url: str, cabeceras: dict[str, str], carga_huella: str, ahora: datetime
    ) -> dict[str, str]:
        amz = ahora.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
        fecha = amz[:8]
        host = urllib.parse.urlsplit(url).netloc
        todas = {**cabeceras, "host": host, "x-amz-date": amz, "x-amz-content-sha256": carga_huella}
        if self._token:
            todas["x-amz-security-token"] = self._token
        consulta = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(url).query, keep_blank_values=True))
        canonica, firmadas = self._canonica(metodo, url, todas, consulta, carga_huella)
        texto = f"AWS4-HMAC-SHA256\n{amz}\n{self._alcance(fecha)}\n{hashlib.sha256(canonica.encode()).hexdigest()}"
        todas["Authorization"] = (
            f"AWS4-HMAC-SHA256 Credential={self.llave_id}/{self._alcance(fecha)}, "
            f"SignedHeaders={firmadas}, Signature={self._firma(fecha, texto)}"
        )
        todas.pop("host")
        return todas

    def url_prefirmada(self, metodo: str, url: str, segundos: int, ahora: datetime) -> str:
        amz = ahora.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
        fecha = amz[:8]
        partes = urllib.parse.urlsplit(url)
        consulta = {
            "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
            "X-Amz-Credential": f"{self.llave_id}/{self._alcance(fecha)}",
            "X-Amz-Date": amz,
            "X-Amz-Expires": str(int(segundos)),
            "X-Amz-SignedHeaders": "host",
        }
        if self._token:
            consulta["X-Amz-Security-Token"] = self._token
        canonica, _ = self._canonica(metodo, url, {"host": partes.netloc}, consulta, "UNSIGNED-PAYLOAD")
        texto = f"AWS4-HMAC-SHA256\n{amz}\n{self._alcance(fecha)}\n{hashlib.sha256(canonica.encode()).hexdigest()}"
        consulta["X-Amz-Signature"] = self._firma(fecha, texto)
        cq = "&".join(f"{_q(k)}={_q(v)}" for k, v in sorted(consulta.items()))
        return urllib.parse.urlunsplit((partes.scheme, partes.netloc, partes.path, cq, ""))


# ---- transporte HTTP (inyectable en pruebas) --------------------------------------------------------------------


@dataclass
class RespuestaS3:
    estado: int
    flujo: Any = None  # BinaryIO con el cuerpo (quien lo pide lo cierra)
    cabeceras: dict[str, str] = field(default_factory=dict)


TransporteS3 = Callable[[str, str, dict[str, str], "bytes | BinaryIO | None", float], RespuestaS3]


def transporte_urllib(
    metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes | BinaryIO | None, timeout: float
) -> RespuestaS3:
    if not url.startswith("https://"):
        raise ValueError("solo https")
    peticion = urllib.request.Request(url, data=cuerpo, headers=cabeceras, method=metodo)  # noqa: S310
    try:
        r = urllib.request.urlopen(peticion, timeout=timeout)  # noqa: S310 (solo https)
    except urllib.error.HTTPError as e:
        e.read()
        e.close()
        return RespuestaS3(e.code)
    return RespuestaS3(r.status, r, {k.lower(): v for k, v in r.headers.items()})


# ---- almacén -------------------------------------------------------------------------------------------------


def _no_disponible() -> ErrorClover:
    return ErrorClover(
        "ALMACEN_NO_DISPONIBLE", "No pudimos guardar ni leer el archivo ahora. Inténtalo más tarde.", 503
    )


class FlujoS3(io.RawIOBase):
    """El cuerpo de una descarga del balde, que además se puede adelantar.

    La respuesta HTTP no sabe hacer `seek`. Al moverse se cierra la que venía y se pide otra desde ese punto (`Range`):
    así un video se puede adelantar sin bajar lo que hay antes. Del final solo se sabe si el balde dijo el tamaño."""

    def __init__(self, almacen: AlmacenS3, ruta_interna: str, respuesta: RespuestaS3) -> None:
        super().__init__()
        self._almacen, self._ruta = almacen, ruta_interna
        self._cuerpo = respuesta.flujo
        self._en_cuerpo = 0  # hasta dónde va leído el cuerpo abierto
        self._posicion = 0
        largo = respuesta.cabeceras.get("content-length", "")
        self._total = int(largo) if largo.isdigit() else None

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self._posicion

    def seek(self, a: int, desde: int = io.SEEK_SET) -> int:
        if desde == io.SEEK_CUR:
            a += self._posicion
        elif desde == io.SEEK_END:
            if self._total is None:
                raise io.UnsupportedOperation("no se sabe el tamaño")
            a += self._total
        if a < 0:
            raise ValueError("posición negativa")
        self._posicion = a
        return a

    def read(self, cuantos: int | None = -1) -> bytes:
        if cuantos == 0 or (self._total is not None and self._posicion >= self._total):
            return b""
        if self._posicion != self._en_cuerpo:
            self._cuerpo.close()
            self._cuerpo = self._almacen._abrir_desde(self._ruta, self._posicion)
            self._en_cuerpo = self._posicion
        parte = self._cuerpo.read() if cuantos is None or cuantos < 0 else self._cuerpo.read(cuantos)
        self._en_cuerpo = self._posicion = self._posicion + len(parte)
        return parte

    def readall(self) -> bytes:
        return self.read()

    def readinto(self, destino: Any) -> int:
        parte = self.read(len(destino))
        destino[: len(parte)] = parte
        return len(parte)

    def close(self) -> None:
        if not self.closed:
            self._cuerpo.close()
        super().close()


class AlmacenS3:
    def __init__(
        self,
        config: ConfigAlmacen,
        transporte: TransporteS3 = transporte_urllib,
        ahora: Callable[[], datetime] | None = None,
        credenciales: Credenciales | None = None,
    ) -> None:
        self.config = config
        self._credenciales = credenciales or CredencialesFijas(
            config.s3_access_key_id, config.s3_secret_access_key.get_secret_value()
        )
        self._transporte = transporte
        self._ahora = ahora or (lambda: datetime.now(UTC))  # la firma usa la hora real, no el reloj de ensayo
        prefijo = config.s3_prefijo.strip("/")
        self._prefijo = f"{prefijo}/" if prefijo else ""

    def __repr__(self) -> str:
        return f"AlmacenS3(balde={self.config.s3_bucket!r})"

    def _firmador(self) -> FirmadorV4:
        try:
            c = self._credenciales.obtener()
        except Exception as exc:
            log.error("almacen_sin_credenciales", tipo=type(exc).__name__)
            raise _no_disponible() from None
        return FirmadorV4(c.llave_id, c.secreto, self.config.s3_region, token=c.token)

    # --- rutas -----------------------------------------------------------------------------------------------
    @staticmethod
    def _validar(ruta_interna: str) -> str:
        if not isinstance(ruta_interna, str) or not _PATRON_RUTA.fullmatch(ruta_interna):
            raise RutaAlmacenInvalida("ruta interna con forma inválida")
        return ruta_interna

    def _url(self, ruta_interna: str) -> str:
        llave = _q(self._prefijo + ruta_interna, "/-_.~")
        base = urllib.parse.urlsplit(self.config.s3_endpoint.rstrip("/"))
        if self.config.s3_estilo_ruta:
            ruta = f"{base.path}/{_q(self.config.s3_bucket)}/{llave}"
            return urllib.parse.urlunsplit((base.scheme, base.netloc, ruta, "", ""))
        return urllib.parse.urlunsplit(
            (base.scheme, f"{self.config.s3_bucket}.{base.netloc}", f"{base.path}/{llave}", "", "")
        )

    def _pedir(self, metodo: str, url: str, cuerpo: bytes | BinaryIO | None = None, **extra: str) -> RespuestaS3:
        carga = extra.pop("carga_huella", _VACIO)
        cabeceras = self._firmador().firmar_cabeceras(metodo, url, extra, carga, self._ahora())
        try:
            return self._transporte(metodo, url, cabeceras, cuerpo, self.config.s3_timeout_segundos)
        except Exception as exc:
            log.warning("almacen_red", metodo=metodo, tipo=type(exc).__name__)
            raise _no_disponible() from None

    # --- escritura -------------------------------------------------------------------------------------------
    def guardar(self, contenido: bytes, extension: str) -> str:
        return self.guardar_partes([contenido], extension)

    def guardar_partes(self, partes: Iterable[bytes], extension: str) -> str:
        ext = extension.lower().lstrip(".")
        if ext not in EXTENSIONES_PERMITIDAS:
            raise RutaAlmacenInvalida("extensión no permitida")
        hoy = reloj.hoy_bogota()
        ruta = f"{hoy:%Y}/{hoy:%m}/{hoy:%d}/{uuid.uuid4().hex}.{ext}"
        self._subir(ruta, partes)
        return ruta

    def guardar_reducida(self, ruta_interna: str, ancho: int, contenido: bytes) -> str:
        ruta = self._validar(ruta_reducida(self._validar(ruta_interna), ancho))
        self._subir(ruta, [contenido])
        return ruta

    def _subir(self, ruta: str, partes: Iterable[bytes]) -> None:
        huella = hashlib.sha256()
        tamano = 0
        with tempfile.SpooledTemporaryFile(max_size=8 * 1024 * 1024) as tmp:
            for parte in partes:
                huella.update(parte)
                tamano += len(parte)
                tmp.write(parte)
            tmp.seek(0)
            r = self._pedir(
                "PUT",
                self._url(ruta),
                tmp,  # type: ignore[arg-type]
                carga_huella=huella.hexdigest(),
                **{"content-length": str(tamano), "content-type": TIPOS_CONTENIDO[ruta.rsplit(".", 1)[-1]]},
            )
        self._cerrar(r)
        if not 200 <= r.estado < 300:
            log.warning("almacen_no_guardo", estado=r.estado)
            raise _no_disponible()

    # --- lectura, borrado y enlaces -------------------------------------------------------------------------
    def abrir(self, ruta_interna: str) -> BinaryIO:
        r = self._pedir("GET", self._url(self._validar(ruta_interna)))
        if r.estado == 404:
            self._cerrar(r)
            raise FileNotFoundError(ruta_interna)
        if r.estado != 200 or r.flujo is None:
            self._cerrar(r)
            log.warning("almacen_no_abrio", estado=r.estado)
            raise _no_disponible()
        return FlujoS3(self, ruta_interna, r)  # type: ignore[return-value]

    def _abrir_desde(self, ruta_interna: str, inicio: int) -> Any:
        r = self._pedir("GET", self._url(self._validar(ruta_interna)), range=f"bytes={inicio}-")
        if r.estado != 206 or r.flujo is None:
            self._cerrar(r)
            log.warning("almacen_no_abrio", estado=r.estado)
            raise _no_disponible()
        return r.flujo

    def borrar(self, ruta_interna: str) -> None:
        # La original de última: si algo falla a la mitad, se puede repetir y las reducidas no quedan sueltas.
        for una in (*rutas_reducidas(self._validar(ruta_interna)), ruta_interna):
            r = self._pedir("DELETE", self._url(una))
            self._cerrar(r)
            if r.estado not in (200, 202, 204, 404):
                log.warning("almacen_no_borro", estado=r.estado)
                raise _no_disponible()

    def url_firmada(self, ruta_interna: str, segundos: int | None = None) -> str:
        """Enlace GET firmado, entre 30 s y 15 min. Quien lo recibe descarga directo del balde."""
        s = segundos or self.config.s3_url_segundos
        s = max(30, min(int(s), URL_MAXIMO_SEGUNDOS))
        return self._firmador().url_prefirmada("GET", self._url(self._validar(ruta_interna)), s, self._ahora())

    @staticmethod
    def _cerrar(r: RespuestaS3) -> None:
        if r.flujo is not None and hasattr(r.flujo, "close"):
            r.flujo.close()


@lru_cache
def _almacen() -> AlmacenS3:
    c = config_almacen()
    return AlmacenS3(c, credenciales=credenciales_de_tarea() if c.usa_rol_de_tarea else None)


def almacen_s3() -> AlmacenS3:
    """Lo que el núcleo devuelve en `almacen_actual()` cuando `CLOVER_ALMACEN=s3` (pedido N3)."""
    c = config_almacen()
    if c.faltantes():
        raise ErrorClover(
            "ALMACEN_NO_CONFIGURADO", "Todavía no podemos recibir ni entregar archivos. Inténtalo más tarde.", 503
        )
    return _almacen()
