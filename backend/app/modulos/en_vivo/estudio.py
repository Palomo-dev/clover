"""Los servicios de video del en vivo, detrás de una sola interfaz.

- La sala y la mezcla (LiveKit, de la nube o propias): el rifador entra con su cámara y la mezcla sale hacia el reparto.
- El reparto (Mux): lo que ve la gente, y la grabación.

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
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Callable
from functools import lru_cache
from typing import Any, NamedTuple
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


@lru_cache
def config_livekit() -> ConfigLiveKit:
    return ConfigLiveKit()


@lru_cache
def config_sala() -> ConfigSala:
    return ConfigSala()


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
    """Como `transporte_urllib`, pero acepta http hacia una sola dirección: la interna de la sala. Sin desvíos."""
    base, pedida = urlsplit(config_sala().acceso.interna), urlsplit(url)
    if (pedida.scheme, pedida.netloc) != (base.scheme, base.netloc) or base.scheme not in ("http", "https"):
        raise ErrorAdaptador("Esa dirección no es la de la sala.")
    peticion = urllib.request.Request(url, data=cuerpo or None, headers=cabeceras, method=metodo)  # noqa: S310
    try:
        with _DIRECTO.open(peticion, timeout=timeout) as r:
            return Respuesta(r.status, r.read())
    except urllib.error.HTTPError as e:
        return Respuesta(e.code, e.read() or b"")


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

    def transmitir(self, sala: str, destinos: list[str]) -> str:
        """Empieza la mezcla: una sola, que sale a la vez a todas las direcciones."""
        cuerpo = {
            "room_name": sala,
            "layout": "speaker",
            "preset": FORMATO,
            "stream_outputs": [{"protocol": "RTMP", "urls": destinos}],
        }
        dicho = self._llamar("Egress", "StartRoomCompositeEgress", cuerpo, {"roomRecord": True})
        if not dicho.get("egress_id"):
            raise ErrorAdaptador(f"{self.nombre} no empezó a transmitir.")
        return str(dicho["egress_id"])

    def transmite(self, mezcla: str) -> bool:
        vistas = self._llamar("Egress", "ListEgress", {"egress_id": mezcla}, {"roomRecord": True}).get("items") or []
        return any(i.get("status", "EGRESS_STARTING") in VIVAS for i in vistas)

    def parar(self, mezcla: str) -> None:
        self._llamar("Egress", "StopEgress", {"egress_id": mezcla}, {"roomRecord": True})

    def cerrar(self, sala: str) -> None:
        self._llamar("RoomService", "DeleteRoom", {"room": sala}, {"roomCreate": True})


# ---- los estudios ------------------------------------------------------------------------------------------------


class EstudioLiveKit:
    nombre = "livekit"
    es_real = True

    def __init__(self, pedir: Any = transporte_urllib, reparto: Any = None) -> None:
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

    def _destinos(self, senal: str) -> list[str]:
        """A dónde sale la mezcla. Cuando exista el reparto propio, su dirección se agrega aquí."""
        return [f"{SERVIDOR}/{self._reparto.clave(senal)}"]

    def _empezar(self, datos: dict[str, Any]) -> dict[str, Any]:
        return {"transmision": self._sala(datos).transmitir(datos["sala"], self._destinos(datos["senal"]))}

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
        datos = {**datos, "senal": d["id"], "ver": d["playback_ids"][0]["id"]}
        try:
            return {**datos, **self._empezar(datos)}
        except ErrorAdaptador:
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


class EstudioPropio(EstudioLiveKit):
    """La sala y la mezcla de Clover, con la de la nube de repuesto (si tiene llaves). El reparto es el mismo.

    `donde` dice en cuál está cada transmisión: `propia` o `repuesto`. Pasar de una a otra conserva la señal: la gente
    sigue en el mismo enlace. El rifador llega a la nueva al pedir otro permiso, que es lo
    que hace su equipo cuando lo sacan de la sala o deja de responder.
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
        propia = Sala("La sala propia", lambda: config_sala().acceso, interno, espera=4)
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
        return {**self._abrir_en(donde), "anterior": {k: datos.get(k) for k in ("sala", "donde", "transmision")}}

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

    def _destinos(self, senal: str) -> list[str]:
        """Mux recibe una sola mezcla por clave. Si todavía le llega la de una sala que ya no responde, una clave nueva
        la saca; si no, la nueva quedaría por fuera y la gente viendo una imagen quieta."""
        if self._reparto.senal(senal)["conectada"]:
            self._reparto.clave_nueva(senal)
        return super()._destinos(senal)

    def _empezar(self, datos: dict[str, Any]) -> dict[str, Any]:
        """Si la mezcla de esa sala dice que no, sale por la otra."""
        destinos = self._destinos(datos["senal"])
        limite = {"hasta": int(time.time()) + ARRANQUE}
        try:
            return {"transmision": self._sala(datos).transmitir(datos["sala"], destinos), **limite}
        except ErrorAdaptador:
            otra = self._otra(datos)
            if otra is None:
                raise
            return self._seguir_en(datos, otra, destinos) | limite

    def _seguir_en(self, datos: dict[str, Any], otra: str, destinos: list[str]) -> dict[str, Any]:
        cambio = self._pasar(datos, otra)
        cambio["transmision"] = self._salas[otra].transmitir(cambio["sala"], destinos)
        return cambio | self._apagar_anterior(cambio)

    def _apagar_anterior(self, datos: dict[str, Any]) -> dict[str, Any]:
        if not datos.get("anterior"):
            return {}
        try:
            self._soltar(datos["anterior"])
            return {"anterior": None}
        except ErrorAdaptador:
            return {}  # sigue sin responder

    def cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        mezcla = datos.get("transmision")
        if not mezcla:
            return {**self._empezar(datos), "llega": False}
        hecho = self._apagar_anterior(datos)
        # Una mezcla que se apagó de golpe queda anotada como activa: lo que manda es si al reparto le está llegando.
        viva, visto = self._sala(datos).transmite(mezcla), self._reparto.senal(datos["senal"])
        if viva and visto["estado"] == "active" and visto["conectada"]:
            return {**hecho, "llega": True, **({"intentos": 0} if datos.get("intentos") else {})}
        if viva and (visto["conectada"] or time.time() < datos.get("hasta", 0)):
            return {**hecho, "llega": False}
        if viva:
            self._parar(datos)
        intentos, otra = int(datos.get("intentos") or 0) + 1, self._otra(datos)
        if intentos > 1 and otra is not None:
            cambio = self._seguir_en(datos, otra, self._destinos(datos["senal"]))
            return {**hecho, **cambio, "hasta": int(time.time()) + ARRANQUE, "llega": False}
        return {**hecho, "intentos": intentos, **self._empezar(datos), "llega": False}

    def _parar(self, datos: dict[str, Any]) -> None:
        try:
            self._sala(datos).parar(datos["transmision"])
        except ErrorAdaptador:
            log.info("en_vivo_mezcla_no_responde")

    def _soltar(self, datos: dict[str, Any]) -> None:
        self._apagar_anterior(datos)
        sala = self._sala(datos)
        if datos.get("transmision") and sala.transmite(datos["transmision"]):
            self._parar(datos)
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
    estudios = {"simulado": EstudioSimulado, "livekit": EstudioLiveKit, "propio": EstudioPropio}
    if nombre not in estudios:
        raise RuntimeError(f"CLOVER_VIV_ESTUDIO={nombre} no existe.")
    return estudios[nombre]()


def usar(doble: Any) -> None:
    """Solo pruebas. `usar(None)` vuelve al de siempre."""
    global _doble
    _doble = doble
