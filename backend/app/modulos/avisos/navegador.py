"""Notificaciones del navegador (Web Push): las dos webs las reciben aunque no estén abiertas. No hay que contratar a
nadie: cada navegador trae su propio servicio de entrega y Clover le escribe con su llave (RFC 8030, 8291 y 8292).

    llave_publica()                 la que pide el navegador para suscribirse; None si no hay llave configurada
    leer(token) -> Suscripcion      lo que guardó `POST /usuarios/yo/dispositivos` con plataforma «web»
    PushNavegador().enviar(...)     cifra el aviso para ese navegador: su servicio de entrega no lo puede leer

El token es el JSON `{"u": dirección, "p": llave, "a": secreto, "app": "compradores" | "rifadores"}` en base64 para
direcciones, así cabe en `DELETE /usuarios/yo/dispositivos/{token}`.
"""

import hashlib
import hmac
import json
import secrets
import time
from base64 import urlsafe_b64decode, urlsafe_b64encode
from dataclasses import dataclass
from functools import lru_cache
from typing import Any
from urllib.parse import urlsplit

from Cryptodome.Cipher import AES
from Cryptodome.Hash import SHA256
from Cryptodome.PublicKey import ECC
from Cryptodome.Signature import DSS
from sqlalchemy.orm import Session

from app.modulos.acceso.notificador_correo import Transporte, transporte_urllib
from app.modulos.avisos.errores import ErrorCanal
from app.modulos.avisos.proveedores import ESPERA_SEGUNDOS, ConfigCelular, config_celular

# Los servicios de entrega de Chrome y los suyos, Firefox, Edge y Safari. La dirección la manda el navegador de la
# persona: a cualquier otra no se le escribe, o serviría para tocar equipos de adentro.
SERVICIOS = ("fcm.googleapis.com", "push.services.mozilla.com", "notify.windows.com", "push.apple.com")
VIVE_SEGUNDOS = 12 * 3600
_CURVA = "P-256"


def _b64(datos: bytes) -> str:
    return urlsafe_b64encode(datos).rstrip(b"=").decode()


def _de_b64(texto: str) -> bytes:
    return urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


@dataclass(frozen=True)
class Suscripcion:
    direccion: str
    llave: bytes  # el punto público del navegador, 65 bytes
    secreto: bytes  # 16 bytes
    app: str


def _permitida(direccion: str) -> bool:
    try:
        u = urlsplit(direccion)
        puerto = u.port
    except ValueError:
        return False
    equipo = (u.hostname or "").lower()
    return (
        u.scheme == "https"
        and puerto in (None, 443)
        and u.username is None
        and any(equipo == s or equipo.endswith(f".{s}") for s in SERVICIOS)
    )


def leer(token: str) -> Suscripcion | None:
    """None: no es de un navegador que Clover reconozca."""
    try:
        d = json.loads(_de_b64(token))
        s = Suscripcion(str(d["u"]), _de_b64(str(d["p"])), _de_b64(str(d["a"])), str(d["app"]))
        ECC.import_key(s.llave, curve_name=_CURVA)
    except (ValueError, KeyError, TypeError):
        return None
    bien = _permitida(s.direccion) and len(s.secreto) == 16 and s.app in ("compradores", "rifadores")
    return s if bien else None


@lru_cache
def _llave(privada: str) -> ECC.EccKey:
    return ECC.construct(curve=_CURVA, d=int.from_bytes(_de_b64(privada), "big"))


def _punto(llave: ECC.EccKey) -> bytes:
    return bytes(llave.public_key().export_key(format="raw"))


def generar_llave() -> str:
    """Una llave nueva para `CLOVER_WEB_PUSH_LLAVE`. Si se cambia, los navegadores tienen que volver a activar."""
    return _b64(int(ECC.generate(curve=_CURVA).d).to_bytes(32, "big"))


def llave_publica(config: ConfigCelular | None = None) -> str | None:
    privada = (config or config_celular()).web_push_llave.get_secret_value()
    return _b64(_punto(_llave(privada))) if privada else None


def _hmac(llave: bytes, datos: bytes) -> bytes:
    return hmac.new(llave, datos, hashlib.sha256).digest()


def cifrar(s: Suscripcion, texto: bytes, sal: bytes | None = None, efimera: ECC.EccKey | None = None) -> bytes:
    """RFC 8291 (aes128gcm). `sal` y `efimera` solo se pasan en las pruebas: nunca se repiten."""
    sal = sal or secrets.token_bytes(16)
    efimera = efimera or ECC.generate(curve=_CURVA)
    suyo = ECC.import_key(s.llave, curve_name=_CURVA)
    compartido = int((suyo.pointQ * efimera.d).x).to_bytes(32, "big")
    nuestro = _punto(efimera)
    ikm = _hmac(_hmac(s.secreto, compartido), b"WebPush: info\0" + s.llave + nuestro + b"\x01")
    prk = _hmac(sal, ikm)
    cek = _hmac(prk, b"Content-Encoding: aes128gcm\0\x01")[:16]
    unico = _hmac(prk, b"Content-Encoding: nonce\0\x01")[:12]
    cifrado, sello = AES.new(cek, AES.MODE_GCM, nonce=unico).encrypt_and_digest(texto + b"\x02")
    return sal + (4096).to_bytes(4, "big") + bytes([len(nuestro)]) + nuestro + cifrado + sello


class PushNavegador:
    nombre = "navegador"
    real = True

    def __init__(self, config: ConfigCelular | None = None, transporte: Transporte = transporte_urllib) -> None:
        self._c = config or config_celular()
        self._transporte = transporte

    def enviar(
        self, db: Session, token: str, plataforma: str, titulo: str, cuerpo: str, datos: dict[str, Any], clave: str
    ) -> str:
        s = leer(token)
        if s is None:
            raise ErrorCanal("no_registrado", destino_invalido=True)
        aviso = {"titulo": titulo, "cuerpo": cuerpo, "clave": clave, **datos}
        cabeceras = {
            "Authorization": self._firma(s.direccion),
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            "TTL": str(VIVE_SEGUNDOS),
            "Urgency": "high",
        }
        contenido = cifrar(s, json.dumps(aviso, ensure_ascii=False, default=str).encode())
        try:
            r = self._transporte("POST", s.direccion, cabeceras, contenido, ESPERA_SEGUNDOS)
        except OSError as e:
            raise ErrorCanal("sin_respuesta") from e
        if r.estado in (200, 201, 202, 204):
            return f"navegador-{clave}"
        if r.estado in (404, 410):  # la persona quitó el permiso o borró los datos del navegador
            raise ErrorCanal("no_registrado", destino_invalido=True)
        raise ErrorCanal(f"http_{r.estado}", reintentable=r.estado == 429 or r.estado >= 500)

    def _firma(self, direccion: str) -> str:
        """Quién manda (VAPID): un permiso corto, firmado, que solo sirve para ese servicio de entrega."""
        llave = _llave(self._c.web_push_llave.get_secret_value())
        u = urlsplit(direccion)
        dice = {
            "aud": f"{u.scheme}://{u.netloc}",
            "exp": int(time.time()) + VIVE_SEGUNDOS,
            "sub": self._c.web_push_contacto,
        }
        partes = [_b64(json.dumps(p, separators=(",", ":")).encode()) for p in ({"typ": "JWT", "alg": "ES256"}, dice)]
        firmado = ".".join(partes)
        sello = DSS.new(llave, "fips-186-3").sign(SHA256.new(firmado.encode()))
        return f"vapid t={firmado}.{_b64(sello)}, k={_b64(_punto(llave))}"
