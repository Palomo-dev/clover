"""Los servicios de video del en vivo, detrás de una sola interfaz.

- La sala y la mezcla (LiveKit, de la nube o propias): el rifador entra con su cámara y la mezcla sale hacia el reparto.
- El reparto: lo que ve la gente, y la grabación. Mux y, si está configurado, el empaque propio (`video/empaque`). Cada
  uno tiene su propia mezcla: lo que le pase a uno no le llega al otro.

`CLOVER_VIV_ESTUDIO` = `simulado` (por defecto: sin red y sin video) | `livekit` | `propio` (la sala de Clover, con
la de la nube de repuesto). A ninguno se le mandan datos de personas ni de la rifa: solo códigos al azar. Aquí se habla
con ellos; qué hacer lo decide `servicio.py`.
"""

import base64
import hashlib
import hmac
import http.client
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime
from functools import lru_cache
from typing import Any, Literal, NamedTuple
from urllib.parse import urlsplit

import structlog
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.modulos.acceso.notificador_correo import Respuesta, transporte_urllib
from app.modulos.transparencia.adaptadores import ErrorAdaptador
from app.modulos.transparencia.adaptadores.transmision_mux import SERVIDOR, TransmisorMux, config_mux, url_vivo

log = structlog.get_logger("clover.en_vivo")
PERMISO_SEGUNDOS = 15 * 60  # solo para entrar: quien ya está adentro no se sale al vencer
ESPERA_VACIA = 600
ESPERA_VOLVER = 180  # más que lo que se espera al rifador: la sala no se cierra antes
FORMATO = "PORTRAIT_H264_720P_30"
VIVAS = {"EGRESS_STARTING", "EGRESS_ACTIVE"}
ARRANQUE = 75  # segundos que la mezcla propia puede tardar en llegar al reparto antes de darla por caída
ATRASO = 20  # segundos de más que puede venir la señal antes de darla por dañada, aunque «esté llegando»
# Como el de LiveKit, pero con 2.200 kbps y un cuadro clave cada 2 segundos, que es lo que recomienda Mux.
CODIFICACION = {
    "width": 720,
    "height": 1280,
    "framerate": 30,
    "video_codec": "H264_MAIN",
    "video_bitrate": 2200,
    "key_frame_interval": 2,
    "audio_codec": "AAC",
    "audio_bitrate": 128,
    "audio_frequency": 48000,
}
# El empaque corta en cada cuadro clave: con uno por segundo, lo propio se ve más cerca del momento.
CODIFICACION_PROPIA = {**CODIFICACION, "key_frame_interval": 1}
TOPE_CUIDAR = 22.0  # segundos para mirar y arreglar, contando todo: menos que la marca de `servicio.SALIENDO`
TOPE_CORTE = 8.0  # para que quien corta tenga respuesta antes de diez segundos; lo que falte lo insiste el trabajo
CLARAMENTE = 15  # segundos de más para preferir otra grabación: los dos caminos no empiezan en el mismo momento
ENTRADAS = 2  # permisos seguidos sin lograr entrar a la sala propia: el siguiente es de la de repuesto


# ---- llaves ------------------------------------------------------------------------------------------------------


class Acceso(NamedTuple):
    """Por dónde entra el rifador (`url`), por dónde le habla la API (`interna`), y con qué llaves."""

    url: str
    interna: str
    llave: str
    secreto: str


def _a_http(url: str) -> str:
    return url.replace("wss://", "https://").replace("ws://", "http://").rstrip("/")


class ConfigLiveKit(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore", hide_input_in_errors=True)

    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: SecretStr = SecretStr("")

    @property
    def acceso(self) -> Acceso:
        secreto = self.livekit_api_secret.get_secret_value()
        return Acceso(self.livekit_url, _a_http(self.livekit_url), self.livekit_api_key, secreto)


class ConfigSala(BaseSettings):
    """La sala propia. Sin dirección interna, la API le habla por la pública."""

    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore", hide_input_in_errors=True)

    sala_url: str = ""
    sala_url_interna: str = ""
    sala_llave: str = ""
    sala_secreto: SecretStr = SecretStr("")

    @property
    def acceso(self) -> Acceso:
        interna = _a_http(self.sala_url_interna or self.sala_url)
        return Acceso(self.sala_url, interna, self.sala_llave, self.sala_secreto.get_secret_value())


class ConfigVideo(BaseSettings):
    """El empaque propio. Sin las dos primeras, todo sale solo por Mux."""

    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore", hide_input_in_errors=True)

    video_url: str = ""  # interna
    video_llave: SecretStr = SecretStr("")
    video_principal: Literal["mux", "propio"] = "mux"  # el que se abre primero; el otro queda de respaldo
    video_cede: bool = False  # la copia de ensayo usa la sala de la de verdad: nunca le quita una mezcla


@lru_cache
def config_livekit() -> ConfigLiveKit:
    return ConfigLiveKit()


@lru_cache
def config_sala() -> ConfigSala:
    return ConfigSala()


@lru_cache
def config_video() -> ConfigVideo:
    return ConfigVideo()


def _b64(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode()


def firmar(llave: str, secreto: str, quien: str, permisos: dict[str, Any], segundos: int) -> str:
    """El permiso de LiveKit: un JWT HS256. La hora es la real, no la del reloj de ensayo."""
    ahora = int(time.time())
    cuerpo = {"iss": llave, "sub": quien, "nbf": ahora - 10, "exp": ahora + segundos, "video": permisos}
    partes = [_b64(json.dumps(p, separators=(",", ":")).encode()) for p in ({"alg": "HS256", "typ": "JWT"}, cuerpo)]
    firma = hmac.new(secreto.encode(), ".".join(partes).encode(), hashlib.sha256).digest()
    return ".".join([*partes, _b64(firma)])


# ---- la red de adentro -------------------------------------------------------------------------------------------


class _SinDesvios(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_: Any) -> None:
        return None


_DIRECTO = urllib.request.build_opener(urllib.request.ProxyHandler({}), _SinDesvios())


def transporte_interno(metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, timeout: float) -> Respuesta:
    """Como `transporte_urllib`, pero acepta http hacia dos direcciones: las internas de la sala y del empaque. Sin
    desvíos."""
    propias = {urlsplit(u)[:2] for u in (config_sala().acceso.interna, config_video().video_url)}
    pedida = urlsplit(url)
    if pedida[:2] not in propias or pedida.scheme not in ("http", "https"):
        raise ErrorAdaptador("Esa dirección no es de la red de adentro.")
    peticion = urllib.request.Request(url, data=cuerpo or None, headers=cabeceras, method=metodo)  # noqa: S310
    try:
        with _DIRECTO.open(peticion, timeout=timeout) as r:
            return Respuesta(r.status, r.read())
    except urllib.error.HTTPError as e:
        return Respuesta(e.code, e.read() or b"")


_plazo = threading.local()


@contextmanager
def plazo(segundos: float | None) -> Iterator[None]:
    """Lo que se pida aquí dentro, entre todo, no pasa de ese tiempo. `None`: sin tope."""
    antes = getattr(_plazo, "hasta", None)
    _plazo.hasta = None if segundos is None else time.monotonic() + segundos
    try:
        yield
    finally:
        _plazo.hasta = antes


def _con_plazo(pedir: Any) -> Any:
    def uno(metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, timeout: float) -> Respuesta:
        hasta = getattr(_plazo, "hasta", None)
        if hasta is not None:
            timeout = min(timeout, hasta - time.monotonic())
            if timeout < 0.3:
                raise TimeoutError("Se acabó el tiempo.")
        return pedir(metodo, url, cabeceras, cuerpo, timeout)

    return uno


# ---- una sala ----------------------------------------------------------------------------------------------------


class Sala:
    """Un servidor de LiveKit con su mezcla. Da igual si es el de la nube o el propio."""

    def __init__(self, nombre: str, acceso: Callable[[], Acceso], pedir: Any, espera: float = 10) -> None:
        self.nombre, self._acceso, self._pedir, self._espera = nombre, acceso, pedir, espera

    @property
    def lista(self) -> bool:
        return all(self._acceso())

    def _llamar(self, servicio: str, metodo: str, cuerpo: dict[str, Any], permisos: dict[str, Any]) -> dict[str, Any]:
        if not self.lista:
            raise ErrorAdaptador(f"Faltan las llaves de {self.nombre}.")
        a = self._acceso()
        cabeceras = {
            "Authorization": f"Bearer {firmar(a.llave, a.secreto, 'servidor', permisos, 60)}",
            "Content-Type": "application/json",
            "User-Agent": "backend",
        }
        url = f"{a.interna}/twirp/livekit.{servicio}/{metodo}"
        espera = 10 if metodo.startswith(("Start", "Stop")) else self._espera  # la mezcla contesta después de mirar
        try:
            r: Respuesta = self._pedir("POST", url, cabeceras, json.dumps(cuerpo).encode(), espera)
        except (OSError, http.client.HTTPException) as e:
            raise ErrorAdaptador(f"{self.nombre} no respondió.") from e
        try:
            dicho = json.loads(r.cuerpo or b"{}")
        except ValueError as e:
            raise ErrorAdaptador(f"{self.nombre} respondió {r.estado}.") from e
        if r.estado == 404 or dicho.get("code") == "not_found":
            return {}
        if not 200 <= r.estado < 300:
            raise ErrorAdaptador(f"{self.nombre} respondió {r.estado}: {dicho.get('code')} en {metodo}.")
        return dicho

    def crear(self, sala: str = "") -> str:
        sala = sala or f"v-{uuid.uuid4().hex}"
        self._llamar(
            "RoomService",
            "CreateRoom",
            {"name": sala, "empty_timeout": ESPERA_VACIA, "departure_timeout": ESPERA_VOLVER, "max_participants": 6},
            {"roomCreate": True},
        )
        return sala

    def existe(self, sala: str) -> bool:
        return bool(self._llamar("RoomService", "ListRooms", {"names": [sala]}, {"roomList": True}).get("rooms"))

    def permiso(self, sala: str, quien: str) -> dict[str, str]:
        a = self._acceso()
        permisos = {
            "roomJoin": True,
            "room": sala,
            "canPublish": True,
            "canSubscribe": True,
            "canPublishData": False,
        }
        return {"url": a.url, "permiso": firmar(a.llave, a.secreto, quien, permisos, PERMISO_SEGUNDOS)}

    def transmitir(self, sala: str, destino: str, codificacion: dict[str, Any] | None = None) -> str:
        """Empieza una mezcla hacia un solo destino. Con dos en la misma, al caerse uno se detenía también el otro."""
        cuerpo = {
            "room_name": sala,
            "layout": "speaker",
            **({"advanced": codificacion} if codificacion else {"preset": FORMATO}),
            "stream_outputs": [{"protocol": "RTMP", "urls": [destino]}],
        }
        dicho = self._llamar("Egress", "StartRoomCompositeEgress", cuerpo, {"roomRecord": True})
        if not dicho.get("egress_id"):
            raise ErrorAdaptador(f"{self.nombre} no empezó a transmitir.")
        return str(dicho["egress_id"])

    def transmite(self, mezcla: str) -> bool:
        vistas = self._llamar("Egress", "ListEgress", {"egress_id": mezcla}, {"roomRecord": True}).get("items") or []
        return any(i.get("status", "EGRESS_STARTING") in VIVAS for i in vistas)

    def activas(self, sala: str = "") -> list[dict[str, Any]]:
        """Las mezclas que están corriendo, de todos los en vivos o solo las de esa sala."""
        cuales = {"active": True, **({"room_name": sala} if sala else {})}
        vistas = self._llamar("Egress", "ListEgress", cuales, {"roomRecord": True}).get("items") or []
        return [i for i in vistas if i.get("status", "EGRESS_STARTING") in VIVAS]

    def parar(self, mezcla: str) -> None:
        self._llamar("Egress", "StopEgress", {"egress_id": mezcla}, {"roomRecord": True})

    def cerrar(self, sala: str) -> None:
        self._llamar("RoomService", "DeleteRoom", {"room": sala}, {"roomCreate": True})


# ---- el empaque propio -------------------------------------------------------------------------------------------


class Empaque:
    """El reparto propio. El contrato está en `docs/en-vivo-propio.md`."""

    def __init__(self, pedir: Any) -> None:
        self._pedir = pedir

    @property
    def listo(self) -> bool:
        c = config_video()
        return bool(c.video_url and c.video_llave.get_secret_value())

    def _llamar(
        self, metodo: str, ruta: str, cuerpo: Any = None, aceptar: tuple[int, ...] = (), si_no: Any = None
    ) -> Any:
        """Con un estado de `aceptar`, devuelve `si_no`."""
        if not self.listo:
            raise ErrorAdaptador("El empaque no está configurado.")
        c = config_video()
        cabeceras = {
            "Authorization": f"Bearer {c.video_llave.get_secret_value()}",
            "Content-Type": "application/json",
        }
        datos = b"" if cuerpo is None else json.dumps(cuerpo, ensure_ascii=False).encode()
        espera = 10 if ruta.endswith("/cerrar") or metodo == "DELETE" else 4
        try:
            r: Respuesta = self._pedir(metodo, c.video_url.rstrip("/") + ruta, cabeceras, datos, espera)
        except (OSError, http.client.HTTPException) as e:
            raise ErrorAdaptador("El empaque no respondió.") from e
        if r.estado in aceptar:
            return si_no
        try:
            dicho = json.loads(r.cuerpo or b"null")
        except ValueError as e:
            raise ErrorAdaptador(f"El empaque respondió {r.estado}.") from e
        if not 200 <= r.estado < 300:
            motivo = dicho.get("error") if isinstance(dicho, dict) else None
            raise ErrorAdaptador(f"El empaque respondió {r.estado}: {motivo}.")
        return dicho

    def crear(self, minutos: int, llave: str) -> dict[str, str]:
        """`llave`: pedirla otra vez con la misma entrega la misma señal. Así, si se pierde la respuesta, no queda una
        ocupando el cupo sin que nadie sepa de ella."""
        d = self._llamar("POST", "/senales", {"minutos": minutos + 5, "grabar": True, "llave": llave})
        return {"id": d["id"], "ver": d["ver"]}  # la entrada trae la clave: se pide al usarla

    def entrada(self, id_senal: str) -> str | None:
        """A dónde manda la mezcla, con una clave que saca a la anterior. `None` si esa señal ya se cerró."""
        d = self._llamar("POST", f"/senales/{id_senal}/entrada", aceptar=(404, 409))
        return str(d["entrada"]) if d else None

    def senal(self, id_senal: str) -> dict[str, Any]:
        return self._llamar("GET", f"/senales/{id_senal}", aceptar=(404,)) or {"estado": "cerrada", "atraso_ms": 0}

    def cerrar(self, id_senal: str) -> None:
        self._llamar("POST", f"/senales/{id_senal}/cerrar", aceptar=(404,))

    def grabacion(self, id_senal: str) -> dict[str, Any] | None:
        """`None` mientras se arma; `{}` si no quedó. Si no contesta, se queja: eso no es que no haya."""
        d = self._llamar("GET", f"/senales/{id_senal}/grabacion", aceptar=(404,), si_no={})
        return dict(d) if d is not None else None

    def borrar(self, id_senal: str) -> None:
        self._llamar("DELETE", f"/senales/{id_senal}", aceptar=(404,))

    def pulso(self, id_senal: str, contenido: dict[str, Any]) -> None:
        self._llamar("PUT", f"/senales/{id_senal}/pulso", contenido, aceptar=(404,))


def _todos(pasos: list[Callable[[], Any]]) -> None:
    """Los hace todos aunque alguno falle, y se queja al final."""
    falla = None
    for paso in pasos:
        try:
            paso()
        except ErrorAdaptador as e:
            falla = e
    if falla:
        raise falla


def _a_la_vez(pasos: list[Callable[[], Any]], tope: float) -> None:
    """Como `_todos`, pero a la vez y sin esperar más de `tope`. Lo que no alcanzó sigue por su lado, y se queja."""
    fallas: list[Exception] = []

    def uno(paso: Callable[[], Any]) -> None:
        try:
            paso()
        except Exception as e:  # en un hilo aparte nadie más la vería, y quedaría como apagado
            fallas.append(e)

    hilos = [threading.Thread(target=uno, args=(p,), daemon=True) for p in pasos]
    hasta = time.monotonic() + tope
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(max(0.0, hasta - time.monotonic()))
    if any(h.is_alive() for h in hilos):
        raise ErrorAdaptador("No todo alcanzó a apagarse.")
    if fallas:
        raise ErrorAdaptador(str(fallas[0]) or type(fallas[0]).__name__) from fallas[0]


# ---- la grabación ------------------------------------------------------------------------------------------------

PROPIA = "propia:"  # así se anotan los archivos del empaque; los demás son de Mux


class _Quedo(NamedTuple):
    """Lo que hay en un sitio: las partes en orden, todos sus archivos, y si falta por saber de alguna."""

    partes: list[dict[str, Any]]
    archivos: list[str]
    falta: bool


def _dura(partes: list[dict[str, Any]]) -> int:
    return sum(int(p["duracion_segundos"]) for p in partes)


def _gana(una: list[dict[str, Any]], otra: list[dict[str, Any]]) -> bool:
    """¿Es claramente más completa?"""
    return _dura(una) - _dura(otra) > CLARAMENTE or _dura(una) > 2 * _dura(otra)


def _escoger(mux: _Quedo, propia: _Quedo) -> dict[str, Any]:
    """`video` es un solo enlace, porque las apps abren uno: la parte más larga que haya, la de Mux si son parecidas.
    `partes` va solo si lo más completo quedó en varias: todas, en orden."""
    de_mux, suya = (
        [max(q.partes, key=lambda p: int(p["duracion_segundos"]))] if q.partes else [] for q in (mux, propia)
    )
    una, otra = (propia, mux) if suya and (not de_mux or _gana(suya, de_mux)) else (mux, propia)
    video = suya if una is propia else de_mux
    partes = otra.partes if _gana(otra.partes, una.partes) else una.partes
    falta = mux.falta or propia.falta
    if not video and not falta:
        return {}
    return {
        **(video[0] if video else {}),
        "archivos": [*mux.archivos, *propia.archivos],
        **({"partes": partes} if len(partes) > 1 else {}),
        **({"propia": suya[0]} if suya else {}),
        **({"falta": True} if falta else {}),
    }


# ---- los estudios ------------------------------------------------------------------------------------------------


class EstudioLiveKit:
    nombre = "livekit"
    es_real = True

    def __init__(self, pedir: Any = transporte_urllib, reparto: Any = None) -> None:
        pedir = _con_plazo(pedir)
        self._nube = Sala("LiveKit", lambda: config_livekit().acceso, pedir)
        self._reparto = reparto or TransmisorMux(pedir)

    def _sala(self, datos: dict[str, Any]) -> Sala:
        """En cuál sala está esa transmisión."""
        return self._nube

    def abrir(self) -> dict[str, Any]:
        return {"sala": self._nube.crear()}

    def permiso(self, datos: dict[str, Any], quien: str) -> dict[str, str]:
        return self._sala(datos).permiso(datos["sala"], quien)

    def volver(self, datos: dict[str, Any]) -> dict[str, Any]:
        """Alguien va a entrar otra vez a esa sala. Devuelve lo que cambió: nada, o la sala a la que pasa."""
        return {}

    # ---- al aire

    def _destino(self, senal: str) -> str:
        """La dirección de Mux para la mezcla."""
        return f"{SERVIDOR}/{self._reparto.clave(senal)}"

    def _empezar(self, datos: dict[str, Any]) -> dict[str, Any]:
        return {"transmision": self._sala(datos).transmitir(datos["sala"], self._destino(datos["senal"]))}

    def _parar_sueltas(self, datos: dict[str, Any]) -> bool | None:
        """Las mezclas de esa sala que nadie anotó, porque la API se apagó mientras las empezaba: ocupan el lugar de las
        que siguen y transmiten a una señal que nadie conoce. Cada sala es de un solo en vivo: no se toca lo de otro.
        Devuelve si había; `None`: la sala no contestó."""
        suyas = {datos.get("transmision"), (datos.get("propio") or {}).get("mezcla")}
        sala = self._sala(datos)
        try:
            activas = [i for i in sala.activas(datos["sala"]) if i.get("room_name") == datos["sala"]]
        except ErrorAdaptador as e:
            log.warning("en_vivo_fallo", donde="mezclas_sin_dueno", motivo=str(e))
            return None
        sueltas = [str(i["egress_id"]) for i in activas if i.get("egress_id") and i["egress_id"] not in suyas]
        for mezcla in sueltas:
            log.warning("en_vivo_mezcla_sin_dueno")
            self._parar(datos, mezcla)
        return bool(sueltas)

    def _parar(self, datos: dict[str, Any], mezcla: str) -> None:
        try:
            self._sala(datos).parar(mezcla)
        except ErrorAdaptador:
            log.info("en_vivo_mezcla_no_responde")

    def salir(self, datos: dict[str, Any], minutos: int) -> dict[str, Any]:
        sueltas = self._parar_sueltas(datos)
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
        datos = {**datos, "senal": d["id"], "ver": d["playback_ids"][0]["id"]}
        try:
            return {**datos, **self._empezar({**datos, "sueltas": sueltas})}
        except ErrorAdaptador:
            with plazo(None):
                self._reparto.cerrar(datos["senal"])
            raise

    def cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        """¿Sigue saliendo? Si la transmisión se cayó, la vuelve a empezar en la misma señal. Devuelve lo que cambió."""
        if self._sala(datos).transmite(datos["transmision"]):
            return {"llega": self._reparto.senal(datos["senal"])["estado"] == "active"}
        return {**self._empezar(datos), "llega": False}

    def _soltar(self, datos: dict[str, Any]) -> None:
        """Deja de transmitir y saca a todos de la sala."""
        sala = self._sala(datos)
        if datos.get("transmision") and sala.transmite(datos["transmision"]):
            sala.parar(datos["transmision"])
        if datos.get("sala"):
            sala.cerrar(datos["sala"])

    def cerrar(self, datos: dict[str, Any]) -> None:
        """Apaga la sala y la señal. Repetirlo no daña. La señal se cierra aunque la sala no responda."""
        try:
            self._soltar(datos)
        finally:
            if datos.get("senal"):
                self._reparto.cerrar(datos["senal"])

    def cortar(self, datos: dict[str, Any]) -> None:
        """Lo cortó Clover: se apaga y además los enlaces que tenía la gente dejan de abrir. Repetirlo no daña."""
        _a_la_vez(self._al_cortar(datos), TOPE_CORTE)

    def _al_cortar(self, datos: dict[str, Any]) -> list[Callable[[], Any]]:
        return [lambda: self._esconder(datos), lambda: EstudioLiveKit.cerrar(self, datos)]

    def _esconder(self, datos: dict[str, Any]) -> None:
        """En Mux queda el archivo, sin enlace: `grabacion` le da uno nuevo, que solo sale en el panel."""
        if not datos.get("senal"):
            return
        ruta = f"/live-streams/{datos['senal']}/playback-ids/{datos['ver']}"
        self._reparto._llamar("DELETE", ruta, aceptar=(404,))
        for a in self._reparto.grabaciones(datos["senal"]):
            for p in a.get("playback_ids") or []:
                self._reparto._llamar("DELETE", f"/assets/{a['id']}/playback-ids/{p['id']}", aceptar=(404,))

    def video(self, datos: dict[str, Any]) -> str | None:
        return url_vivo(datos["ver"]) if datos.get("ver") else None

    def caminos(self, datos: dict[str, Any]) -> dict[str, dict[str, Any] | None]:
        """Los enlaces de lo que sale al aire y cómo va cada uno. Es lo último que vio `cuidar`: no sale a la red."""
        ver = self.video(datos)
        return {"propio": None, "mux": {"video": ver, "llega": bool(datos.get("llega"))} if ver else None}

    def pulso(self, datos: dict[str, Any], contenido: dict[str, Any]) -> bool:
        return False  # no hay dónde dejarlo: se pide a la API

    # ---- grabación

    def grabacion(self, datos: dict[str, Any], ya: bool = False) -> dict[str, Any] | None:
        """La más completa que quedó (`_escoger`). `None` si todavía se está armando; `{}` si no quedó ninguna. Con
        `falta`, alguien no contestó: puede haber más y hay que volver a preguntar. Con `ya` no se espera más: lo que no
        esté listo cuenta como que falta."""
        mux = self._de_mux(datos, ya)
        propia = self._de_lo_propio(datos, ya) if mux is not None else None
        return None if mux is None or propia is None else _escoger(mux, propia)

    def _de_mux(self, datos: dict[str, Any], ya: bool) -> _Quedo | None:
        listas, falta = [], False
        try:
            for a in self._reparto.grabaciones(datos["senal"]) if datos.get("senal") else []:
                if a.get("status") == "errored":
                    continue
                if a.get("status") == "ready" and not a.get("is_live"):
                    listas.append({**a, "playback_ids": a.get("playback_ids") or self._enlace_nuevo(a["id"])})
                elif ya:
                    falta = True
                else:
                    return None
        except ErrorAdaptador as e:
            if not ya:
                raise
            log.warning("en_vivo_fallo", donde="grabacion_mux", motivo=str(e))
            falta = True
        listas.sort(key=lambda a: int(a.get("created_at") or 0))
        partes = [
            {"video": url_vivo(a["playback_ids"][0]["id"]), "duracion_segundos": round(float(a.get("duration") or 0))}
            for a in listas
        ]
        return _Quedo(partes, [a["id"] for a in listas], falta)

    def _enlace_nuevo(self, archivo: str) -> list[dict[str, Any]]:
        return [self._reparto._llamar("POST", f"/assets/{archivo}/playback-ids", {"policy": "public"})]

    def _de_lo_propio(self, datos: dict[str, Any], ya: bool) -> _Quedo | None:
        """Aquí no hay a quién preguntarle, pero si salió por el empaque, allá puede haber quedado."""
        archivos = [f"{PROPIA}{x}" for x in datos.get("propias") or []]
        return _Quedo([], archivos, bool(archivos))

    def borrar(self, archivos: list[str]) -> list[str]:
        """Devuelve lo que no se pudo borrar: sigue ahí y hay que insistir."""
        quedan: list[str] = []
        callados: set[bool] = set()  # al que no contestó no se le espera otra vez
        for a in archivos:
            propia = a.startswith(PROPIA)
            try:
                if propia in callados:
                    quedan.append(a)
                elif propia:
                    self._borrar_propia(a.removeprefix(PROPIA))
                else:
                    self._reparto._llamar("DELETE", f"/assets/{a}", aceptar=(404,))
            except ErrorAdaptador as e:
                log.warning("en_vivo_fallo", donde="borrar", motivo=str(e))
                callados.add(propia)
                quedan.append(a)
        return quedan

    def _borrar_propia(self, id_senal: str) -> None:
        raise ErrorAdaptador("El empaque no está configurado.")


_HORA = re.compile(r"#EXT-X-PROGRAM-DATE-TIME:(\S+)")


def _hasta_cuando(lista: str) -> float | None:
    """Hasta qué hora llega el video de una lista: la última hora anotada más lo que dura lo que sigue."""
    horas = list(_HORA.finditer(lista))
    if not horas:
        return None
    resto = lista[horas[-1].end() :]
    trozos, _, sueltas = resto.rpartition("#EXTINF:")
    enteros = sum(float(x) for x in re.findall(r"#EXTINF:([0-9.]+)", resto))
    despues = sueltas if trozos else resto
    return datetime.fromisoformat(horas[-1][1]).timestamp() + (
        enteros + sum(float(x) for x in re.findall(r"#EXT-X-PART:.*?DURATION=([0-9.]+)", despues))
    )


class EstudioPropio(EstudioLiveKit):
    """La sala y la mezcla de Clover, con la de la nube de repuesto (si tiene llaves).

    `donde` dice en cuál está cada transmisión: `propia` o `repuesto`. Pasar de una a otra conserva la señal: la gente
    sigue en el mismo enlace. El rifador llega a la nueva al pedir otro permiso, que es lo
    que hace su equipo cuando lo sacan de la sala o deja de responder.

    El reparto va por dos caminos, cada uno con su mezcla: `mux`, siempre (`transmision`), y `propio` si el empaque está
    configurado y la sala es la de Clover (`propio["mezcla"]`; a la red de adentro no entra nadie más). Cada uno se
    vuelve a empezar por su lado. Mux va primero: por lo propio nunca se cambia de sala ni se toca lo de Mux.
    `caminos` guarda cómo va cada uno.
    """

    nombre = "propio"

    def __init__(
        self,
        pedir: Any = transporte_urllib,
        reparto: Any = None,
        interno: Any = transporte_interno,
        repuesto: Sala | None = None,
    ) -> None:
        super().__init__(pedir, reparto)
        interno = _con_plazo(interno)
        propia = Sala("La sala propia", lambda: config_sala().acceso, interno, espera=4)
        self._empaque = Empaque(interno)
        self._salas = {"propia": propia, "repuesto": repuesto or self._nube}

    def _sala(self, datos: dict[str, Any]) -> Sala:
        return self._salas[datos.get("donde", "repuesto")]  # sin anotar: empezó cuando solo había la de la nube

    def _otra(self, datos: dict[str, Any]) -> str | None:
        otra = "repuesto" if datos.get("donde") == "propia" else "propia"
        return otra if self._salas[otra].lista else None

    def _abrir_en(self, donde: str) -> dict[str, Any]:
        return {"sala": self._salas[donde].crear(), "donde": donde, "entradas": 0, "intentos": 0, "transmision": ""}

    def _pasar(self, datos: dict[str, Any], donde: str) -> dict[str, Any]:
        """Otra sala. La que deja queda anotada para apagarla cuando responda: no puede transmitir encima."""
        log.warning("en_vivo_cambia_de_sala", a=donde)
        cambio = self._abrir_en(donde)
        cambio["anterior"] = {k: datos[k] for k in ("sala", "donde", "transmision", "propio") if datos.get(k)}
        return cambio | ({"propio": {**datos["propio"], "mezcla": ""}} if datos.get("propio") else {})

    def abrir(self) -> dict[str, Any]:
        try:
            return self._abrir_en("propia")
        except ErrorAdaptador as e:
            if not self._salas["repuesto"].lista:
                raise
            log.warning("en_vivo_sala_de_repuesto", motivo=str(e))
            return self._abrir_en("repuesto")

    def volver(self, datos: dict[str, Any]) -> dict[str, Any]:
        entradas, otra = int(datos.get("entradas") or 0) + 1, self._otra(datos)
        if otra == "repuesto" and entradas >= ENTRADAS:
            cambio = self._pasar(datos, otra)
            return cambio | self._apagar_anterior(cambio)
        try:
            if not self._sala(datos).existe(datos["sala"]):
                self._sala(datos).crear(datos["sala"])
            return {"entradas": entradas}
        except ErrorAdaptador:
            if otra is None:
                raise
            return self._pasar(datos, otra)

    def _destino(self, senal: str) -> str:
        """Mux recibe una sola mezcla por clave. Si todavía le llega la de una sala que ya no responde, una clave nueva
        la saca; si no, la nueva quedaría por fuera y la gente viendo una imagen quieta."""
        if self._reparto.senal(senal)["conectada"]:
            self._reparto.clave_nueva(senal)
        return super()._destino(senal)

    # ---- empezar

    def _mezclar(self, datos: dict[str, Any], destino: str) -> dict[str, Any]:
        como = CODIFICACION if self._empaque.listo else None
        mezcla = self._sala(datos).transmitir(datos["sala"], destino, como)
        return {"transmision": mezcla, "hasta": int(time.time()) + ARRANQUE}

    def _empezar(self, datos: dict[str, Any], quedarse: bool = False) -> dict[str, Any]:
        """La de Mux. Si la mezcla de esa sala dice que no, se le hace sitio; si no se puede, sale por la otra. Con
        `quedarse`, no."""
        destino = self._destino(datos["senal"])
        try:
            return self._mezclar(datos, destino)
        except ErrorAdaptador:
            if cambio := self._con_sitio(datos, destino):
                return cambio
            otra = self._otra(datos)
            if otra is None or quedarse:
                raise
            return self._seguir_en(datos, otra, destino)

    def _con_sitio(self, datos: dict[str, Any], destino: str) -> dict[str, Any] | None:
        """Primero, el lugar de las mezclas suyas que quedaron sin dueño. Si no alcanza, Mux de uno va antes que lo
        propio de otro: se para una mezcla propia ajena y se entra en su lugar."""
        sueltas = datos["sueltas"] if "sueltas" in datos else self._parar_sueltas(datos)
        if sueltas is None:
            return None  # la sala no contesta: el tiempo que queda es para la otra
        if sueltas and (cambio := self._insistir(datos, destino)):
            return cambio
        try:
            if datos.get("donde") == "propia" and self._hacer_sitio(datos["sala"]):
                return self._insistir(datos, destino)
        except ErrorAdaptador:
            pass
        return None

    def _insistir(self, datos: dict[str, Any], destino: str) -> dict[str, Any] | None:
        for _ in range(10):  # se demora un momento en soltar
            time.sleep(0.5)
            try:
                return self._mezclar(datos, destino)
            except ErrorAdaptador:
                continue
        return None

    def _hacer_sitio(self, sala: str) -> bool:
        """Solo se le quita a quien también esté saliendo por Mux: si no, ese se iría del aire."""
        if config_video().video_cede:
            return False
        por_sala: dict[str, dict[bool, str]] = {}
        for i in self._salas["propia"].activas():
            # La dirección viene con la clave tapada; el servidor sí se ve.
            a_mux = str(urlsplit(SERVIDOR).hostname) in json.dumps(i)
            por_sala.setdefault(str(i.get("room_name")), {})[a_mux] = str(i.get("egress_id"))
        por_sala.pop(sala, None)
        sobra = next((m[False] for m in por_sala.values() if len(m) == 2), None)
        if sobra:
            log.warning("en_vivo_mux_va_primero")
            self._salas["propia"].parar(sobra)
        return bool(sobra)

    def _seguir_en(self, datos: dict[str, Any], otra: str, destino: str) -> dict[str, Any]:
        cambio = self._pasar(datos, otra)
        cambio |= self._mezclar({**datos, **cambio}, destino)
        return cambio | self._apagar_anterior(cambio)

    def _empezar_propio(self, datos: dict[str, Any]) -> dict[str, Any]:
        propio, cambio = datos.get("propio"), {}
        entrada = self._empaque.entrada(propio["id"]) if propio else None
        if entrada is None:  # la primera vez, o la que había se cerró sola después de dos minutos sin señal
            van = datos.get("propias", [])
            llave = hashlib.sha256(f"{datos['senal']}:{len(van)}".encode()).hexdigest()[:32]
            propio = self._empaque.crear(int(datos.get("minutos") or 0), llave)
            cambio["propias"] = [*van, propio["id"]]
            entrada = self._empaque.entrada(propio["id"])
        base = {"id": propio["id"], "ver": propio["ver"], "mezcla": ""}  # type: ignore[index]
        try:
            if entrada:
                base["mezcla"] = self._sala(datos).transmitir(datos["sala"], entrada, CODIFICACION_PROPIA)
        except ErrorAdaptador as e:  # la señal queda anotada: se usa en el próximo intento, y al final se cierra
            log.warning("en_vivo_fallo", donde="empezar_propio", motivo=str(e))
        return {**cambio, "propio": {**base, "hasta": int(time.time()) + ARRANQUE}}

    def salir(self, datos: dict[str, Any], minutos: int) -> dict[str, Any]:
        with plazo(TOPE_CUIDAR):
            datos = super().salir({**datos, "minutos": minutos}, minutos)
            datos |= self._aparte("propio", lambda: self._cuidar_propio(datos, {}))
        propio = bool(datos.get("propio")) and config_video().video_principal == "propio"
        return {**datos, "primero": "propio" if propio else "mux"}

    def _apagar_anterior(self, datos: dict[str, Any]) -> dict[str, Any]:
        if not datos.get("anterior"):
            return {}
        try:
            self._soltar(datos["anterior"])
            return {"anterior": None}
        except ErrorAdaptador:
            return {}  # sigue sin responder

    # ---- cuidar

    def cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        """Mira los dos caminos y vuelve a empezar el que no esté llegando. Lo que falle en uno no frena al otro.
        Entre todo no pasa de `TOPE_CUIDAR`: lo que falte queda para la próxima vez."""
        with plazo(TOPE_CUIDAR):
            return self._cuidar(datos)

    def _cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        cambio = self._apagar_anterior(datos)
        caminos = self._mirar(datos)
        cambio |= self._aparte("mux", lambda: self._cuidar_mux(datos, caminos))
        if "transmision" in cambio:  # empezó otra: lo de antes ya no dice nada
            caminos["mux"] = {"llega": False, "atraso_ms": None}
        actuales = {**datos, **cambio}
        cambio |= self._aparte("propio", lambda: self._cuidar_propio(actuales, caminos.get("propio") or {}))
        if "propio" in cambio:
            caminos["propio"] = {"llega": False, "atraso_ms": None}
        return {**cambio, "caminos": caminos, "llega": caminos["mux"]["llega"]}

    def _aparte(self, cual: str, que: Callable[[], dict[str, Any]]) -> dict[str, Any]:
        try:
            return que()
        except ErrorAdaptador as e:
            log.warning("en_vivo_fallo", donde=f"cuidar_{cual}", motivo=str(e))
            return {}

    def _sirve(self, datos: dict[str, Any], mezcla: str, camino: dict[str, Any], hasta: int) -> bool:
        """Si no sirve, la deja parada. Una mezcla que se apagó de golpe queda anotada como activa: lo que manda es si
        al otro lado le está llegando."""
        if not self._sala(datos).transmite(mezcla):
            return False
        if any(camino.get(k) for k in ("llega", "espera", "sin_dato")) or time.time() < hasta:
            return True
        log.warning("en_vivo_mezcla_danada", atraso_ms=camino.get("atraso_ms"))
        self._parar(datos, mezcla)
        return False

    def _cuidar_mux(self, datos: dict[str, Any], caminos: dict[str, dict[str, Any]]) -> dict[str, Any]:
        mezcla, mux = datos.get("transmision"), caminos["mux"]
        intentos = int(datos.get("intentos") or 0)
        if mezcla:
            if self._sirve(datos, mezcla, mux, datos.get("hasta", 0)):
                return {"intentos": 0} if mux["llega"] and intentos else {}
            intentos += 1
        # Si a lo propio le llega, la sala está bien: cambiar de sala solo dejaría a la gente sin ninguno de los dos.
        quedarse, otra = bool((caminos.get("propio") or {}).get("llega")), self._otra(datos)
        if intentos > 1 and otra is not None and not quedarse:
            return self._seguir_en(datos, otra, self._destino(datos["senal"]))
        return {"intentos": intentos, **self._empezar(datos, quedarse)}

    def _cuidar_propio(self, datos: dict[str, Any], camino: dict[str, Any]) -> dict[str, Any]:
        if not self._empaque.listo or datos.get("donde") != "propia":
            return {}
        propio = datos.get("propio") or {}
        if propio.get("mezcla") and self._sirve(datos, propio["mezcla"], camino, propio.get("hasta", 0)):
            return {}
        return self._empezar_propio(datos)

    def _mirar(self, datos: dict[str, Any]) -> dict[str, dict[str, Any]]:
        """Cómo va cada camino. `sin_dato`: no respondieron, así que su mezcla no se toca por eso."""
        antes = (datos.get("caminos") or {}).get("mux") or {}
        try:
            visto = self._reparto.senal(datos["senal"])
            activa = visto["estado"] == "active" and visto["conectada"]
            mux = self._ritmo_mux(datos["ver"], antes, time.time()) if activa else {"atraso_ms": None}
            mux["llega"] = activa and (mux["atraso_ms"] or 0) < ATRASO * 1000
            mux["espera"] = visto["conectada"] and not activa  # le está llegando y todavía arma el video
        except ErrorAdaptador as e:
            log.warning("en_vivo_fallo", donde="mirar_mux", motivo=str(e))
            mux = {"llega": False, "atraso_ms": None, **antes, "sin_dato": True}
        caminos = {"mux": mux}
        if datos.get("propio") and datos.get("donde") == "propia":
            try:
                s = self._empaque.senal(datos["propio"]["id"])
                bien = s["estado"] == "activa" and s["atraso_ms"] < ATRASO * 1000
                caminos["propio"] = {"llega": bien, "atraso_ms": s["atraso_ms"], "espera": bool(s.get("espera"))}
            except ErrorAdaptador:
                caminos["propio"] = {"llega": False, "atraso_ms": None, "sin_dato": True}
        return caminos

    def _ritmo_mux(self, ver: str, antes: dict[str, Any], ahora: float) -> dict[str, Any]:
        """Mux dice «conectada» aunque lo que le llega venga atrasado o quieto. Se mira lo que publica: hasta qué hora
        va el video. Si se aleja de la hora real más que en su mejor momento, viene atrasado."""
        try:
            lista = self._leer(url_vivo(ver))
            calidades = [x for x in lista.splitlines() if x.startswith("https://")]
            hora = _hasta_cuando(self._leer(calidades[0])) if calidades else None
        except (ErrorAdaptador, OSError, ValueError, http.client.HTTPException):
            hora = None
        if hora is None:
            return {"atraso_ms": None, **({"menor": antes["menor"]} if "menor" in antes else {})}
        demora = ahora - hora
        menor = min(demora, antes.get("menor", demora))
        return {"atraso_ms": round(1000 * (demora - menor)), "menor": round(menor, 1)}

    def _leer(self, url: str) -> str:
        r: Respuesta = self._reparto._pedir("GET", url, {"User-Agent": "backend"}, b"", 4)
        if r.estado != 200:
            raise ErrorAdaptador(f"La lista de Mux respondió {r.estado}.")
        return r.cuerpo.decode(errors="replace")

    def caminos(self, datos: dict[str, Any]) -> dict[str, dict[str, Any] | None]:
        vistos = datos.get("caminos") or {}

        def uno(cual: str, ver: str | None) -> dict[str, Any] | None:
            c = vistos.get(cual) or {}
            return {"video": ver, "llega": bool(c.get("llega")), "atraso_ms": c.get("atraso_ms")} if ver else None

        # Sigue saliendo aunque esté en la sala de repuesto: el enlace sirve otra vez si vuelve a la propia.
        propio = datos.get("propio") or {}
        return {"propio": uno("propio", propio.get("ver")), "mux": uno("mux", self.video(datos))}

    def pulso(self, datos: dict[str, Any], contenido: dict[str, Any]) -> bool:
        """Deja `pulso.json` al lado del video propio. `False` si no hay dónde."""
        if not datos.get("propio"):
            return False
        self._empaque.pulso(datos["propio"]["id"], contenido)
        return True

    # ---- apagar

    def _a_todas(self, datos: dict[str, Any], que: Callable[[str], None]) -> None:
        """A cada señal propia de esa transmisión."""
        _todos([lambda i=i: que(i) for i in datos.get("propias") or []])  # type: ignore[misc]

    def cerrar(self, datos: dict[str, Any]) -> None:
        cerrar = super().cerrar
        _todos([lambda: cerrar(datos), lambda: self._a_todas(datos, self._empaque.cerrar)])

    def _al_cortar(self, datos: dict[str, Any]) -> list[Callable[[], Any]]:
        """Lo propio se borra del todo. La sala se cierra de una vez: con ella terminan sus mezclas."""
        pasos = super()._al_cortar(datos)
        if datos.get("sala"):
            pasos.append(lambda: self._sala(datos).cerrar(datos["sala"]))
        return pasos + [lambda i=i: self._empaque.borrar(i) for i in datos.get("propias") or []]  # type: ignore[misc]

    # ---- grabación

    def _de_lo_propio(self, datos: dict[str, Any], ya: bool) -> _Quedo | None:
        propias, partes, falta = datos.get("propias") or [], [], False
        for id_senal in propias:
            try:
                una = self._empaque.grabacion(id_senal)
            except ErrorAdaptador as e:
                log.warning("en_vivo_fallo", donde="grabacion_propia", motivo=str(e))
                falta = True
                break
            if una is None and not ya:
                return None
            if una:
                partes.append({"video": una["ver"], "duracion_segundos": una["duracion_segundos"]})
            falta = falta or una is None
        return _Quedo(partes, [f"{PROPIA}{x}" for x in propias], falta)

    def _borrar_propia(self, id_senal: str) -> None:
        self._empaque.borrar(id_senal)

    def _soltar(self, datos: dict[str, Any]) -> None:
        self._apagar_anterior(datos)
        sala = self._sala(datos)
        for mezcla in (datos.get("transmision"), (datos.get("propio") or {}).get("mezcla")):
            if mezcla and sala.transmite(mezcla):
                self._parar(datos, mezcla)
        if datos.get("sala"):
            sala.cerrar(datos["sala"])


class EstudioSimulado:
    """Sin red y sin video: sirve para recorrer todo el camino en un computador sin llaves."""

    nombre = "simulado"
    es_real = False

    def abrir(self) -> dict[str, Any]:
        return {"sala": f"v-{uuid.uuid4().hex}"}

    def permiso(self, datos: dict[str, Any], quien: str) -> dict[str, str]:
        return {"url": "", "permiso": ""}

    def volver(self, datos: dict[str, Any]) -> dict[str, Any]:
        return {}

    def salir(self, datos: dict[str, Any], minutos: int) -> dict[str, Any]:
        return {**datos, "transmision": f"t-{uuid.uuid4().hex}"}

    def cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        return {"llega": True}

    def cerrar(self, datos: dict[str, Any]) -> None:
        return None

    def cortar(self, datos: dict[str, Any]) -> None:
        self.cerrar(datos)

    def video(self, datos: dict[str, Any]) -> str | None:
        return None

    def caminos(self, datos: dict[str, Any]) -> dict[str, dict[str, Any] | None]:
        ver = self.video(datos)
        return {"propio": None, "mux": {"video": ver, "llega": bool(datos.get("llega"))} if ver else None}

    def pulso(self, datos: dict[str, Any], contenido: dict[str, Any]) -> bool:
        return False

    def grabacion(self, datos: dict[str, Any], ya: bool = False) -> dict[str, Any] | None:
        return {}

    def borrar(self, archivos: list[str]) -> list[str]:
        return []


_doble: Any = None


def actual() -> Any:
    if _doble is not None:
        return _doble
    nombre = os.environ.get("CLOVER_VIV_ESTUDIO", "simulado").strip().lower() or "simulado"
    estudios = {"simulado": EstudioSimulado, "livekit": EstudioLiveKit, "propio": EstudioPropio}
    if nombre not in estudios:
        raise RuntimeError(f"CLOVER_VIV_ESTUDIO={nombre} no existe.")
    return estudios[nombre]()


def usar(doble: Any) -> None:
    """Solo pruebas. `usar(None)` vuelve al de siempre."""
    global _doble
    _doble = doble


def falta_video(datos: dict[str, Any]) -> bool:
    """A alguno de los caminos que se prendieron no le está llegando: se mira en cada latido, sin esperar al trabajo."""
    propio = (datos.get("caminos") or {}).get("propio")
    return not datos.get("llega") or (propio is not None and not propio["llega"])


def para_ver(datos: dict[str, Any]) -> dict[str, Any]:
    """Lo que se le entrega a quien mira. Las direcciones no se mueven: `video` es siempre el camino con el que se salió
    al aire y `video_respaldo` el otro, le llegue o no. Cada cambio le cortaría la imagen a quien ve bien; cuál conviene
    abrir lo dice `…_llega`."""
    caminos = actual().caminos(datos)
    primero = datos.get("primero") or ("propio" if config_video().video_principal == "propio" else "mux")
    if not caminos[primero]:
        primero = "mux"
    otro = "mux" if primero == "propio" else "propio"
    salida: dict[str, Any] = {}
    for nombre, cual in (("video", primero), ("video_respaldo", otro)):
        c = caminos[cual]
        salida |= {
            nombre: c["video"] if c else None,
            f"{nombre}_camino": cual if c else None,
            f"{nombre}_llega": bool(c and c["llega"]),
        }
    llega = bool(datos.get("llega")) or salida["video_llega"] or salida["video_respaldo_llega"]
    return {**salida, "llega_video": llega}
