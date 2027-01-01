"""Transmisión real con Mux Video: dos señales (principal y alterna), sus claves y sus grabaciones.

Aquí solo se habla con la API de Mux y se comprueba la firma de sus avisos; qué hacer con cada respuesta lo decide
`senales.py`. Las claves de transmisión son secretas: se piden cuando alguien las va a usar y nunca se guardan.
A Mux no se le manda ningún dato de personas ni de la rifa: solo el identificador interno de la transmisión.
"""

import base64
import hashlib
import hmac
import json
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Iterator
from functools import lru_cache
from typing import Any

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.config import obtener_settings
from app.modulos.acceso.notificador_correo import Respuesta, transporte_urllib
from app.modulos.transparencia.adaptadores import ErrorAdaptador, RechazoAdaptador

API = "https://api.mux.com/video/v1"
SERVIDOR = "rtmps://global-live.mux.com:443/app"
ESPERA_RECONEXION = 60  # segundos que Mux espera a que vuelva el programa antes de cerrar la grabación
MAXIMO_AL_AIRE = 4 * 3600  # si alguien deja la señal prendida, se corta sola
TOLERANCIA_AVISO = 300
TROZO = 1024 * 1024
YOUTUBE = {
    "principal": "rtmp://a.rtmp.youtube.com/live2",
    "alterna": "rtmp://b.rtmp.youtube.com/live2?backup=1",
}
FACEBOOK = "rtmps://live-api-s.facebook.com:443/rtmp/"

Descargar = Callable[[str], Iterator[bytes]]


class ConfigMux(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore", hide_input_in_errors=True)

    mux_token_id: str = ""
    mux_token_secreto: SecretStr = SecretStr("")
    mux_secreto_avisos: SecretStr = SecretStr("")
    # Señal gratis de Mux: con su logo, máximo 5 minutos y la grabación se borra al día siguiente.
    # Vacío: sí fuera de producción, no en producción.
    mux_gratis: bool | None = None
    youtube_clave: SecretStr = SecretStr("")
    facebook_clave: SecretStr = SecretStr("")

    @property
    def gratis(self) -> bool:
        return self.mux_gratis if self.mux_gratis is not None else not obtener_settings().es_produccion

    @property
    def redes(self) -> set[str]:
        """Las redes a las que se puede mandar la señal."""
        claves = {"youtube": self.youtube_clave, "facebook": self.facebook_clave}
        return {red for red, clave in claves.items() if clave.get_secret_value()}

    @property
    def faltan(self) -> list[str]:
        valores = {
            "CLOVER_MUX_TOKEN_ID": self.mux_token_id,
            "CLOVER_MUX_TOKEN_SECRETO": self.mux_token_secreto.get_secret_value(),
            "CLOVER_MUX_SECRETO_AVISOS": self.mux_secreto_avisos.get_secret_value(),
        }
        return [k for k, v in valores.items() if not v]


@lru_cache
def config_mux() -> ConfigMux:
    return ConfigMux()


def _descargar(url: str) -> Iterator[bytes]:
    try:
        with urllib.request.urlopen(url, timeout=30) as r:  # noqa: S310 (siempre https://stream.mux.com)
            while trozo := r.read(TROZO):
                yield trozo
    except (OSError, urllib.error.URLError) as e:
        raise ErrorAdaptador("No se pudo bajar la grabación de Mux.") from e


def _error(r: Respuesta) -> ErrorAdaptador:
    """Un 4xx es un «no» (menos 408 y 429, que se arreglan esperando). Lo que dijo queda en el registro, sin claves."""
    if not 400 <= r.estado < 500 or r.estado in (408, 429):
        return ErrorAdaptador(f"Mux respondió {r.estado}.")
    try:
        dicho = " ".join(str(m) for m in json.loads(r.cuerpo or b"{}")["error"]["messages"])
    except (ValueError, KeyError, TypeError):
        dicho = ""
    c = config_mux()
    for clave in (c.youtube_clave.get_secret_value(), c.facebook_clave.get_secret_value()):
        if clave:
            dicho = dicho.replace(clave, "***")
    causa = "llaves" if r.estado in (401, 403) else "plan" if " plan" in dicho.lower() else "otra"
    return RechazoAdaptador(f"Mux respondió {r.estado}: {dicho[:300]}", causa)


class TransmisorMux:
    nombre = "mux"
    proveedor = "Mux Video"
    es_real = True

    def __init__(self, pedir: Any = transporte_urllib, descargar: Descargar = _descargar) -> None:
        self._pedir = pedir
        self._descargar = descargar

    def _llamar(self, metodo: str, ruta: str, cuerpo: dict[str, Any] | None = None, aceptar: tuple = ()) -> Any:
        c = config_mux()
        llave = f"{c.mux_token_id}:{c.mux_token_secreto.get_secret_value()}"
        if not c.mux_token_id:
            raise ErrorAdaptador("Faltan las llaves de Mux.")
        cabeceras = {
            "Authorization": "Basic " + base64.b64encode(llave.encode()).decode(),
            "Content-Type": "application/json",
            "User-Agent": "backend",
        }
        try:
            r: Respuesta = self._pedir(metodo, API + ruta, cabeceras, json.dumps(cuerpo).encode() if cuerpo else b"", 8)
        except (OSError, urllib.error.URLError) as e:
            raise ErrorAdaptador("Mux no respondió.") from e
        if r.estado in aceptar:
            return None
        if not 200 <= r.estado < 300:
            raise _error(r)
        try:
            return json.loads(r.cuerpo or b"{}").get("data")
        except (ValueError, AttributeError) as e:
            raise ErrorAdaptador("Mux respondió algo que no se entiende.") from e

    def preparar(self, ref: str, portada: dict[str, Any], destinos: list[dict[str, Any]]) -> dict[str, Any]:
        """Nada: ver la pantalla no crea señales. Se crean con `crear_senal`, cuando alguien lo pide."""
        return {}

    def crear_senal(self, ref: str, senal: str) -> dict[str, Any]:
        c = config_mux()
        redes = []
        if clave := c.youtube_clave.get_secret_value():
            redes.append({"url": YOUTUBE[senal], "stream_key": clave, "passthrough": "youtube"})
        if senal == "principal" and (clave := c.facebook_clave.get_secret_value()):
            # Facebook no recibe dos señales con la misma clave: sale solo por la principal.
            redes.append({"url": FACEBOOK, "stream_key": clave, "passthrough": "facebook"})
        d = self._llamar(
            "POST",
            "/live-streams",
            {
                "playback_policies": ["public"],
                "latency_mode": "reduced",
                "reconnect_window": ESPERA_RECONEXION,
                "max_continuous_duration": MAXIMO_AL_AIRE,
                "passthrough": f"{ref}:{senal}",
                "test": c.gratis,
                "new_asset_settings": {
                    "playback_policies": ["public"],
                    "static_renditions": [{"resolution": "highest"}],
                },
                **({"simulcast_targets": redes} if redes else {}),
            },
        )
        return {"id": d["id"], "ver": d["playback_ids"][0]["id"], "gratis": bool(d.get("test"))}

    def senal(self, id_senal: str) -> dict[str, Any]:
        """Cómo va: `idle`, `active` o `disabled`, y cómo va cada red. Si se corta lo que llega, sigue `active` mientras
        espera que vuelva; `conectada` lo dice al instante."""
        d = self._llamar("GET", f"/live-streams/{id_senal}")
        redes = {t.get("passthrough"): t.get("status") for t in d.get("simulcast_targets") or []}
        return {
            "estado": d.get("status"),
            "conectada": bool(d.get("connected")),
            "redes": {k: v for k, v in redes.items() if k},
        }

    def clave(self, id_senal: str) -> str:
        return str(self._llamar("GET", f"/live-streams/{id_senal}")["stream_key"])

    def clave_nueva(self, id_senal: str) -> None:
        """Cambia la clave y saca a quien esté transmitiendo. El enlace es el mismo, pero empieza otra grabación."""
        self._llamar("POST", f"/live-streams/{id_senal}/reset-stream-key")

    def cerrar(self, id_senal: str) -> None:
        """Corta la señal, cierra su grabación y no deja volver a entrar. Si ya no existe, está cerrada."""
        self._llamar("PUT", f"/live-streams/{id_senal}/disable", aceptar=(400, 404))

    def grabaciones(self, id_senal: str) -> list[dict[str, Any]]:
        return self._llamar("GET", f"/assets?live_stream_id={id_senal}&limit=100") or []

    def huella(self, url: str) -> tuple[str, int]:
        """SHA-256 y tamaño del archivo de verdad, sin guardarlo."""
        h, bytes_ = hashlib.sha256(), 0
        for trozo in self._descargar(url):
            h.update(trozo)
            bytes_ += len(trozo)
        if not bytes_:
            raise ErrorAdaptador("La grabación de Mux llegó vacía.")
        return h.hexdigest(), bytes_


def url_vivo(ver: str) -> str:
    return f"https://stream.mux.com/{ver}.m3u8"


def url_archivo(ver: str, nombre: str) -> str:
    return f"https://stream.mux.com/{ver}/{nombre}"


def firma_valida(cuerpo: bytes, firma: str, secreto: str) -> bool:
    """`Mux-Signature: t=…,v1=…`, HMAC-SHA256 de «t.cuerpo». La hora es la real, no la del reloj de ensayo."""
    partes = [p.strip().partition("=") for p in firma.split(",")]
    t = next((v for k, _, v in partes if k == "t"), "")
    if not (t.isascii() and t.isdigit() and len(t) <= 12) or abs(time.time() - int(t)) > TOLERANCIA_AVISO:
        return False
    esperada = hmac.new(secreto.encode(), t.encode() + b"." + cuerpo, hashlib.sha256).hexdigest().encode()
    return any(hmac.compare_digest(esperada, v.encode()) for k, _, v in partes if k == "v1")
