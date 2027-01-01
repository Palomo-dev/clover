"""Quienes sí mandan: Expo Push (notificaciones), Twilio e Infobip (SMS). Se eligen con `CLOVER_PUSH` y `CLOVER_SMS`.

Una notificación repetida reemplaza a la anterior en el teléfono (`collapseId` y `tag` con la clave del envío). Los
motivos nunca llevan llaves, números ni textos.

Leído en la documentación de cada uno el 29/12/2026 (ver docs/PROVEEDORES.md).
"""

import json
import time
import unicodedata
from base64 import b64encode
from functools import lru_cache
from typing import Any
from urllib.parse import quote, urlencode

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.orm import Session

from app.modulos.acceso.notificador_correo import Respuesta, Transporte, transporte_urllib
from app.modulos.avisos.errores import ErrorCanal

ESPERA_SEGUNDOS = 10.0
ESPERA_ESTADO = 3.0  # preguntar qué pasó no puede demorar a quien espera su código
PAUSA_ESTADO = 1.0


class ConfigCelular(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore")

    expo_token: SecretStr = SecretStr("")  # solo si en Expo se encendió la seguridad reforzada
    twilio_cuenta: str = ""  # Account SID (AC…)
    twilio_llave: str = ""  # API Key SID (SK…)
    twilio_secreto: SecretStr = SecretStr("")
    twilio_remitente: str = ""  # un número (+1…) o un Messaging Service (MG…)
    infobip_url: str = ""  # la dirección propia de la cuenta: xxxxx.api.infobip.com
    infobip_llave: SecretStr = SecretStr("")
    infobip_remitente: str = ""
    # Notificaciones de las webs (avisos/navegador.py). Vacía: las webs no piden el permiso para esto.
    web_push_llave: SecretStr = SecretStr("")
    web_push_contacto: str = "https://goclover.app"  # a quién le escribe el servicio del navegador si algo anda mal


@lru_cache
def config_celular() -> ConfigCelular:
    return ConfigCelular()


_CAMBIOS = str.maketrans({"«": '"', "»": '"', "“": '"', "”": '"', "’": "'", "…": "...", "–": "-", "—": "-", "·": "-"})
# Lo que cabe en un SMS normal (GSM-7) y se usa en español. Con una sola letra de afuera, como «ó», el mensaje pasa de
# 160 a 70 letras por parte y se cobra doble.
_CABEN = frozenset("éñÑüÜÉ¿¡$€@£¥çÇàèìòùäöÄÖ")


def texto_de_sms(texto: str) -> str:
    """El mismo mensaje sin las letras que lo encarecen: «Tu código» → «Tu codigo»."""
    salida = []
    for letra in " ".join(texto.translate(_CAMBIOS).split()):
        if letra in _CABEN or " " <= letra <= "~":
            salida.append(letra)
        else:
            salida.append("".join(c for c in unicodedata.normalize("NFKD", letra) if " " <= c <= "~"))
    return " ".join("".join(salida).split())


def _pedir(
    transporte: Transporte,
    url: str,
    cabeceras: dict[str, str],
    cuerpo: bytes,
    metodo: str = "POST",
    espera: float = ESPERA_SEGUNDOS,
) -> tuple[int, dict[str, Any]]:
    """(estado, respuesta). Sobrecarga o caída del proveedor: se reintenta más tarde."""
    try:
        r: Respuesta = transporte(metodo, url, {"Accept": "application/json", **cabeceras}, cuerpo, espera)
    except OSError as e:  # sin conexión, o no contestó a tiempo
        raise ErrorCanal("sin_respuesta") from e
    if r.estado == 429 or r.estado >= 500:
        raise ErrorCanal(f"http_{r.estado}")
    try:
        datos = json.loads(r.cuerpo or b"{}")
    except ValueError:
        datos = {}
    return r.estado, datos if isinstance(datos, dict) else {}


def _exigir(**valores: str) -> None:
    faltan = [f"CLOVER_{k.upper()}" for k, v in valores.items() if not v]
    if faltan:
        raise ErrorCanal(f"falta {', '.join(faltan)}")


class PushExpo:
    nombre = "expo"
    real = True
    url = "https://exp.host/--/api/v2/push"

    def __init__(self, config: ConfigCelular | None = None, transporte: Transporte = transporte_urllib) -> None:
        self._c = config or config_celular()
        self._transporte = transporte

    def enviar(
        self, db: Session, token: str, plataforma: str, titulo: str, cuerpo: str, datos: dict[str, Any], clave: str
    ) -> str:
        mensaje = {
            "to": token,
            "title": titulo,
            "body": cuerpo,
            "data": datos,
            "sound": "default",
            "priority": "high",
            "channelId": "avisos",
            "collapseId": clave,
            "tag": clave,
        }
        estado, r = self._llamar("send", mensaje)
        ticket = r.get("data")
        if isinstance(ticket, list):
            ticket = ticket[0] if ticket else None
        if estado != 200 or not isinstance(ticket, dict):
            codigo = next((str(e.get("code")) for e in r.get("errors") or [] if isinstance(e, dict)), f"http_{estado}")
            raise ErrorCanal(codigo, reintentable=codigo == "TOO_MANY_REQUESTS")
        if ticket.get("status") == "ok" and ticket.get("id"):
            return str(ticket["id"])
        self._no_salio(ticket)
        raise AssertionError  # _no_salio siempre lanza

    def recibos(self, ids: list[str]) -> dict[str, str | None]:
        """Qué pasó de verdad, unos 15 minutos después: id → None si llegó a Apple o Google, o el error. Los que
        todavía no tienen recibo no vienen."""
        _, r = self._llamar("getReceipts", {"ids": ids})
        datos = r.get("data")
        if not isinstance(datos, dict):
            return {}
        return {
            k: None if v.get("status") == "ok" else str((v.get("details") or {}).get("error") or "error")
            for k, v in datos.items()
            if isinstance(v, dict)
        }

    def _llamar(self, ruta: str, cuerpo: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        cabeceras = {"Content-Type": "application/json"}
        if llave := self._c.expo_token.get_secret_value():
            cabeceras["Authorization"] = f"Bearer {llave}"
        contenido = json.dumps(cuerpo, ensure_ascii=False, default=str).encode()
        return _pedir(self._transporte, f"{self.url}/{ruta}", cabeceras, contenido)

    @staticmethod
    def _no_salio(ticket: dict[str, Any]) -> None:
        error = str((ticket.get("details") or {}).get("error") or "rechazado")
        if error == "DeviceNotRegistered":
            raise ErrorCanal("no_registrado", destino_invalido=True)
        raise ErrorCanal(error, reintentable=error == "MessageRateExceeded")


class SmsTwilio:
    nombre = "twilio"
    real = True

    def __init__(self, config: ConfigCelular | None = None, transporte: Transporte = transporte_urllib) -> None:
        self._c = config or config_celular()
        self._transporte = transporte

    def enviar(self, db: Session, celular: str, texto: str, clave: str) -> str:
        c, secreto = self._c, self._c.twilio_secreto.get_secret_value()
        _exigir(
            twilio_cuenta=c.twilio_cuenta,
            twilio_llave=c.twilio_llave,
            twilio_secreto=secreto,
            twilio_remitente=c.twilio_remitente,
        )
        quien = "MessagingServiceSid" if c.twilio_remitente.startswith("MG") else "From"
        cuerpo = urlencode({"To": celular, quien: c.twilio_remitente, "Body": texto_de_sms(texto)[:1600]}).encode()
        llave = b64encode(f"{c.twilio_llave}:{secreto}".encode()).decode()
        estado, r = _pedir(
            self._transporte,
            f"https://api.twilio.com/2010-04-01/Accounts/{quote(c.twilio_cuenta, safe='')}/Messages.json",
            {"Authorization": f"Basic {llave}", "Content-Type": "application/x-www-form-urlencoded"},
            cuerpo,
        )
        if estado in (200, 201) and r.get("sid"):
            return str(r["sid"])
        codigo = r.get("code") or f"http_{estado}"
        if codigo in (21211, 21614):  # el número no existe o no recibe SMS
            raise ErrorCanal("no_registrado", destino_invalido=True)
        raise ErrorCanal(f"twilio_{codigo}", reintentable=False)


class SmsInfobip:
    nombre = "infobip"
    real = True

    def __init__(self, config: ConfigCelular | None = None, transporte: Transporte = transporte_urllib) -> None:
        self._c = config or config_celular()
        self._transporte = transporte

    def enviar(self, db: Session, celular: str, texto: str, clave: str) -> str:
        c, llave = self._c, self._c.infobip_llave.get_secret_value()
        _exigir(infobip_url=c.infobip_url, infobip_llave=llave)
        mensaje: dict[str, Any] = {
            "destinations": [{"to": celular.lstrip("+"), "messageId": clave}],
            "content": {"text": texto_de_sms(texto)},
        }
        if c.infobip_remitente:
            mensaje["sender"] = c.infobip_remitente
        estado, r = _pedir(
            self._transporte,
            self._url("messages"),
            {"Authorization": f"App {llave}", "Content-Type": "application/json"},
            json.dumps({"messages": [mensaje]}, ensure_ascii=False).encode(),
        )
        if estado != 200:
            raise ErrorCanal(f"infobip_{r.get('errorCode') or estado}", reintentable=False)
        uno = next((m for m in r.get("messages") or [] if isinstance(m, dict)), {})
        self._exigir_que_siga(uno)
        return str(uno.get("messageId") or clave)

    def confirmar(self, clave: str) -> None:
        """Infobip recibe el mensaje y lo rechaza un instante después (cuenta de prueba, número o texto no permitido).
        Lanza `ErrorCanal` si ya lo rechazó; si no se sabe, sigue: la falta de respuesta no es un rechazo."""
        llave = {"Authorization": f"App {self._c.infobip_llave.get_secret_value()}"}
        for _ in range(2):
            time.sleep(PAUSA_ESTADO)
            try:
                url = f"{self._url('logs')}?{urlencode({'messageId': clave})}"
                estado, r = _pedir(self._transporte, url, llave, b"", "GET", ESPERA_ESTADO)
            except ErrorCanal:
                return
            uno = next((m for m in r.get("results") or [] if isinstance(m, dict)), None)
            if estado != 200:
                return
            if uno is not None:  # todavía sin anotar: se mira una vez más
                return self._exigir_que_siga(uno)

    def _url(self, ruta: str) -> str:
        return f"https://{self._c.infobip_url.removeprefix('https://').rstrip('/')}/sms/3/{ruta}"

    @staticmethod
    def _exigir_que_siga(uno: dict[str, Any]) -> None:
        situacion = uno.get("status") or {}
        if situacion.get("groupName") == "UNDELIVERABLE":
            raise ErrorCanal("no_registrado", destino_invalido=True)
        if situacion.get("groupName") in ("REJECTED", "EXPIRED"):
            raise ErrorCanal(f"infobip_{situacion.get('name') or situacion['groupName']}", reintentable=False)
