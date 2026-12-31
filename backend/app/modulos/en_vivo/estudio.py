"""Los dos servicios de video del en vivo, detrás de una sola interfaz.

- La sala (LiveKit): el rifador entra con su cámara. Una sala, un permiso corto y una transmisión hacia Mux.
- El reparto (Mux): lo que ve la gente, y la grabación.

`CLOVER_VIV_ESTUDIO` = `simulado` (por defecto: sin red y sin video) | `livekit`. A ninguno de los dos se le mandan
datos de personas ni de la rifa: solo códigos al azar. Aquí se habla con ellos; qué hacer lo decide `servicio.py`.
"""

import base64
import hashlib
import hmac
import json
import os
import time
import urllib.error
import uuid
from functools import lru_cache
from typing import Any

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.modulos.acceso.notificador_correo import Respuesta, transporte_urllib
from app.modulos.transparencia.adaptadores import ErrorAdaptador
from app.modulos.transparencia.adaptadores.transmision_mux import SERVIDOR, TransmisorMux, config_mux, url_vivo

PERMISO_SEGUNDOS = 15 * 60  # solo para entrar: quien ya está adentro no se sale al vencer
ESPERA_VACIA = 600
ESPERA_VOLVER = 180  # más que lo que se espera al rifador: la sala no se cierra antes
FORMATO = "PORTRAIT_H264_720P_30"
VIVAS = {"EGRESS_STARTING", "EGRESS_ACTIVE"}


class ConfigLiveKit(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore", hide_input_in_errors=True)

    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: SecretStr = SecretStr("")

    @property
    def faltan(self) -> list[str]:
        valores = {
            "CLOVER_LIVEKIT_URL": self.livekit_url,
            "CLOVER_LIVEKIT_API_KEY": self.livekit_api_key,
            "CLOVER_LIVEKIT_API_SECRET": self.livekit_api_secret.get_secret_value(),
        }
        return [k for k, v in valores.items() if not v]


@lru_cache
def config_livekit() -> ConfigLiveKit:
    return ConfigLiveKit()


def _b64(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode()


def firmar(llave: str, secreto: str, quien: str, permisos: dict[str, Any], segundos: int) -> str:
    """El permiso de LiveKit: un JWT HS256. La hora es la real, no la del reloj de ensayo."""
    ahora = int(time.time())
    cuerpo = {"iss": llave, "sub": quien, "nbf": ahora - 10, "exp": ahora + segundos, "video": permisos}
    partes = [_b64(json.dumps(p, separators=(",", ":")).encode()) for p in ({"alg": "HS256", "typ": "JWT"}, cuerpo)]
    firma = hmac.new(secreto.encode(), ".".join(partes).encode(), hashlib.sha256).digest()
    return ".".join([*partes, _b64(firma)])


class EstudioLiveKit:
    nombre = "livekit"
    es_real = True

    def __init__(self, pedir: Any = transporte_urllib, reparto: Any = None) -> None:
        self._pedir = pedir
        self._reparto = reparto or TransmisorMux(pedir)

    # ---- la sala

    def _llamar(self, servicio: str, metodo: str, cuerpo: dict[str, Any], permisos: dict[str, Any]) -> dict[str, Any]:
        c = config_livekit()
        if c.faltan:
            raise ErrorAdaptador("Faltan las llaves de LiveKit.")
        host = c.livekit_url.replace("wss://", "https://").rstrip("/")
        permiso = firmar(c.livekit_api_key, c.livekit_api_secret.get_secret_value(), "servidor", permisos, 60)
        cabeceras = {
            "Authorization": f"Bearer {permiso}",
            "Content-Type": "application/json",
            "User-Agent": "backend",
        }
        try:
            r: Respuesta = self._pedir(
                "POST", f"{host}/twirp/livekit.{servicio}/{metodo}", cabeceras, json.dumps(cuerpo).encode(), 10
            )
        except (OSError, urllib.error.URLError) as e:
            raise ErrorAdaptador("LiveKit no respondió.") from e
        try:
            dicho = json.loads(r.cuerpo or b"{}")
        except ValueError as e:
            raise ErrorAdaptador(f"LiveKit respondió {r.estado}.") from e
        if r.estado == 404 or dicho.get("code") == "not_found":
            return {}
        if not 200 <= r.estado < 300:
            raise ErrorAdaptador(f"LiveKit respondió {r.estado}: {dicho.get('code')} en {metodo}.")
        return dicho

    def abrir(self) -> dict[str, Any]:
        sala = f"v-{uuid.uuid4().hex}"
        self._llamar(
            "RoomService",
            "CreateRoom",
            {"name": sala, "empty_timeout": ESPERA_VACIA, "departure_timeout": ESPERA_VOLVER, "max_participants": 6},
            {"roomCreate": True},
        )
        return {"sala": sala}

    def permiso(self, datos: dict[str, Any], quien: str) -> dict[str, str]:
        c = config_livekit()
        permisos = {
            "roomJoin": True,
            "room": datos["sala"],
            "canPublish": True,
            "canSubscribe": True,
            "canPublishData": False,
        }
        firmado = firmar(c.livekit_api_key, c.livekit_api_secret.get_secret_value(), quien, permisos, PERMISO_SEGUNDOS)
        return {"url": c.livekit_url, "permiso": firmado}

    def _transmitir(self, sala: str, senal: str) -> str:
        destino = f"{SERVIDOR}/{self._reparto.clave(senal)}"
        cuerpo = {
            "room_name": sala,
            "layout": "speaker",
            "preset": FORMATO,
            "stream_outputs": [{"protocol": "RTMP", "urls": [destino]}],
        }
        dicho = self._llamar("Egress", "StartRoomCompositeEgress", cuerpo, {"roomRecord": True})
        if not dicho.get("egress_id"):
            raise ErrorAdaptador("LiveKit no empezó a transmitir.")
        return str(dicho["egress_id"])

    # ---- al aire

    def salir(self, datos: dict[str, Any], minutos: int) -> dict[str, Any]:
        d = self._reparto._llamar(
            "POST",
            "/live-streams",
            {
                "playback_policies": ["public"],
                "latency_mode": "low",
                "reconnect_window": 120,
                "max_continuous_duration": (minutos + 5) * 60,
                "test": config_mux().gratis,
                "new_asset_settings": {
                    "playback_policies": ["public"],
                    "static_renditions": [{"resolution": "highest"}],
                },
            },
        )
        senal = {"senal": d["id"], "ver": d["playback_ids"][0]["id"]}
        try:
            return {**datos, **senal, "transmision": self._transmitir(datos["sala"], senal["senal"])}
        except ErrorAdaptador:
            self._reparto.cerrar(senal["senal"])
            raise

    def cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        """¿Sigue saliendo? Si la transmisión se cayó, la vuelve a empezar en la misma señal."""
        dicho = (
            self._llamar("Egress", "ListEgress", {"egress_id": datos["transmision"]}, {"roomRecord": True}).get("items")
            or []
        )
        if any(i.get("status", "EGRESS_STARTING") in VIVAS for i in dicho):
            return {"llega": self._reparto.senal(datos["senal"])["estado"] == "active"}
        return {"transmision": self._transmitir(datos["sala"], datos["senal"]), "llega": False}

    def cerrar(self, datos: dict[str, Any]) -> None:
        """Deja de transmitir, saca a todos de la sala y cierra la señal. Repetirlo no daña."""
        if datos.get("transmision"):
            vivas = self._llamar("Egress", "ListEgress", {"egress_id": datos["transmision"]}, {"roomRecord": True})
            if any(i.get("status", "EGRESS_STARTING") in VIVAS for i in vivas.get("items") or []):
                self._llamar("Egress", "StopEgress", {"egress_id": datos["transmision"]}, {"roomRecord": True})
        if datos.get("sala"):
            self._llamar("RoomService", "DeleteRoom", {"room": datos["sala"]}, {"roomCreate": True})
        if datos.get("senal"):
            self._reparto.cerrar(datos["senal"])

    def video(self, datos: dict[str, Any]) -> str | None:
        return url_vivo(datos["ver"]) if datos.get("ver") else None

    # ---- grabación

    def grabacion(self, datos: dict[str, Any]) -> dict[str, Any] | None:
        """La más larga que quedó; `None` si todavía se está armando; `{}` si no quedó ninguna."""
        listas = []
        for a in self._reparto.grabaciones(datos["senal"]) if datos.get("senal") else []:
            if a.get("status") == "errored":
                continue
            if a.get("status") != "ready" or a.get("is_live"):
                return None
            listas.append(a)
        if not listas:
            return {}
        mejor = max(listas, key=lambda a: float(a.get("duration") or 0))
        return {
            "video": url_vivo(mejor["playback_ids"][0]["id"]),
            "duracion_segundos": round(float(mejor.get("duration") or 0)),
            "archivos": [a["id"] for a in listas],
        }

    def borrar(self, archivos: list[str]) -> None:
        for a in archivos:
            self._reparto._llamar("DELETE", f"/assets/{a}", aceptar=(404,))


class EstudioSimulado:
    """Sin red y sin video: sirve para recorrer todo el camino en un computador sin llaves."""

    nombre = "simulado"
    es_real = False

    def abrir(self) -> dict[str, Any]:
        return {"sala": f"v-{uuid.uuid4().hex}"}

    def permiso(self, datos: dict[str, Any], quien: str) -> dict[str, str]:
        return {"url": "", "permiso": ""}

    def salir(self, datos: dict[str, Any], minutos: int) -> dict[str, Any]:
        return {**datos, "transmision": f"t-{uuid.uuid4().hex}"}

    def cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        return {"llega": True}

    def cerrar(self, datos: dict[str, Any]) -> None:
        return None

    def video(self, datos: dict[str, Any]) -> str | None:
        return None

    def grabacion(self, datos: dict[str, Any]) -> dict[str, Any] | None:
        return {}

    def borrar(self, archivos: list[str]) -> None:
        return None


_doble: Any = None


def actual() -> Any:
    if _doble is not None:
        return _doble
    nombre = os.environ.get("CLOVER_VIV_ESTUDIO", "simulado").strip().lower() or "simulado"
    if nombre not in ("simulado", "livekit"):
        raise RuntimeError(f"CLOVER_VIV_ESTUDIO={nombre} no existe.")
    return EstudioLiveKit() if nombre == "livekit" else EstudioSimulado()


def usar(doble: Any) -> None:
    """Solo pruebas. `usar(None)` vuelve al de siempre."""
    global _doble
    _doble = doble
