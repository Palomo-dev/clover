"""La sala propia, la de repuesto y el paso de una a otra, con respuestas de mentira: nunca sale a la red."""

import contextlib
import http.server
import json
import re
import threading
import time
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import pytest
import structlog

from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.en_vivo import estudio
from app.modulos.transparencia.adaptadores import ErrorAdaptador, transmision_mux

PROPIA, NUBE, MUX = "http://sala:7880", "https://nube.test", "https://api.mux.com"
MUERTA = OSError("no hay nadie")


class Red:
    """Responde según a quién le hablan y qué le piden; lo que no se dijo, responde vacío."""

    def __init__(self) -> None:
        self.pedidos: list[tuple[str, str, dict[str, Any]]] = []
        self.dice: dict[tuple[str, str], Any] = {
            (MUX, "live-streams"): {"data": {"id": "s1", "playback_ids": [{"id": "v1"}]}},
            (MUX, "s1"): {"data": {"id": "s1", "stream_key": "CLAVE", "status": "active"}},
            (PROPIA, "StartRoomCompositeEgress"): {"egress_id": "EG_P"},
            (NUBE, "StartRoomCompositeEgress"): {"egress_id": "EG_N"},
            (PROPIA, "ListEgress"): {"items": [{"status": "EGRESS_ACTIVE"}]},
            (NUBE, "ListEgress"): {"items": [{"status": "EGRESS_ACTIVE"}]},
        }
        self.muertas: set[str] = set()
        self.vivas: set[str] = set()
        self.demora: dict[str, float] = {}  # cuánto se toma cada uno en contestar, en el reloj de mentira
        self.van = 0.0
        self.esperar: dict[tuple[str, str], threading.Event] = {}

    def __call__(self, metodo: str, url: str, _c: dict[str, str], cuerpo: bytes, tope: float) -> Respuesta:
        quien, que = "/".join(url.split("/")[:3]), url.rsplit("/", 1)[-1]
        demora = self.demora.get(quien, 0.0)
        self.van += min(demora, tope)
        if (quien, metodo) in self.esperar:
            self.esperar[(quien, metodo)].wait(5)
        self.pedidos.append((quien, que, json.loads(cuerpo or b"{}")))
        r = TimeoutError() if demora > tope else MUERTA if quien in self.muertas else self.dice.get((quien, que), {})
        if isinstance(r, Exception):
            raise r
        if callable(r):
            r = r(self.pedidos[-1][2])
        return r if isinstance(r, Respuesta) else Respuesta(200, json.dumps(r).encode())

    def hechos(self, quien: str) -> list[str]:
        return [q for a, q, _ in self.pedidos if a == quien]


@pytest.fixture(autouse=True)
def _llaves(monkeypatch) -> Iterator[None]:
    for k, v in {
        "SALA_URL": "wss://sala.test",
        "SALA_URL_INTERNA": PROPIA,
        "SALA_LLAVE": "propia",
        "SALA_SECRETO": "s1",
        "LIVEKIT_URL": "wss://nube.test",
        "LIVEKIT_API_KEY": "nube",
        "LIVEKIT_API_SECRET": "s2",
        "MUX_TOKEN_ID": "id",
        "MUX_TOKEN_SECRETO": "s",
    }.items():
        monkeypatch.setenv(f"CLOVER_{k}", v)
    memorias = (estudio.config_livekit, estudio.config_sala, estudio.config_video, transmision_mux.config_mux)
    for m in memorias:
        m.cache_clear()
    yield
    for m in memorias:
        m.cache_clear()


@pytest.fixture
def red() -> Red:
    return Red()


@pytest.fixture
def llega(red) -> Any:
    def poner(si: bool) -> None:
        red.dice[(MUX, "s1")]["data"]["connected"] = si

    return poner


@pytest.fixture
def e(red) -> estudio.EstudioPropio:
    return estudio.EstudioPropio(red, interno=red)


def sin_nube(monkeypatch) -> None:
    monkeypatch.setenv("CLOVER_LIVEKIT_API_KEY", "")
    estudio.config_livekit.cache_clear()


def test_se_escoge_con_la_variable(monkeypatch):
    monkeypatch.setenv("CLOVER_VIV_ESTUDIO", "propio")
    assert isinstance(estudio.actual(), estudio.EstudioPropio) and estudio.actual().es_real


def test_entra_por_la_direccion_publica_y_la_api_habla_por_la_interna(e, red):
    datos = e.abrir()
    assert datos["donde"] == "propia" and red.hechos(PROPIA) == ["CreateRoom"] and red.hechos(NUBE) == []
    assert e.permiso(datos, "r-1")["url"] == "wss://sala.test"
    datos = e.salir(datos, 60)
    assert (datos["transmision"], datos["senal"], datos["ver"]) == ("EG_P", "s1", "v1") and "CLAVE" not in str(datos)
    enviado = red.pedidos[-1][2]["stream_outputs"]
    assert enviado == [{"protocol": "RTMP", "urls": ["rtmps://global-live.mux.com:443/app/CLAVE"]}]
    assert e.video(datos) == "https://stream.mux.com/v1.m3u8"


def test_si_la_propia_no_abre_va_a_la_de_repuesto(e, red, monkeypatch):
    red.muertas = {PROPIA}
    datos = e.abrir()
    assert datos["donde"] == "repuesto" and e.permiso(datos, "r-1")["url"] == "wss://nube.test"
    assert e.salir(datos, 60)["transmision"] == "EG_N"
    sin_nube(monkeypatch)
    with pytest.raises(ErrorAdaptador):
        e.abrir()


def test_lo_que_empezo_antes_de_tener_sala_propia_sigue_en_la_nube(e):
    assert e.permiso({"sala": "v-1"}, "r-1")["url"] == "wss://nube.test"


def test_volver_a_entrar_usa_la_misma_sala_si_sigue_en_pie(e, red):
    datos = {"sala": "v-1", "donde": "propia", "senal": "s1", "transmision": "EG_P"}
    red.dice[(PROPIA, "ListRooms")] = {"rooms": [{"name": "v-1"}]}
    assert "sala" not in e.volver(datos) and red.hechos(PROPIA) == ["ListRooms"]
    red.dice[(PROPIA, "ListRooms")] = {"rooms": []}  # se reinició y la perdió: la misma, otra vez
    assert "sala" not in e.volver(datos)
    assert red.pedidos[-1][:2] == (PROPIA, "CreateRoom") and red.pedidos[-1][2]["name"] == "v-1"


def test_si_la_sala_se_pierde_sigue_en_la_otra_con_la_misma_senal(e, red, llega):
    datos = e.salir(e.abrir(), 60)
    red.muertas = {PROPIA}
    cambio = e.volver(datos)
    assert cambio["donde"] == "repuesto" and cambio["sala"] != datos["sala"] and cambio["transmision"] == ""
    nuevos = {**datos, **cambio}
    nuevos |= e.cuidar(nuevos)
    llega(True)
    assert (nuevos["transmision"], nuevos["senal"], nuevos["ver"]) == ("EG_N", "s1", "v1")
    assert red.hechos(MUX).count("live-streams") == 1  # no se pidió otra señal
    # La que quedó atrás se apaga cuando vuelva a responder, para que no transmita encima.
    assert nuevos["anterior"]["sala"] == datos["sala"]
    red.muertas = set()
    nuevos |= e.cuidar(nuevos)
    assert nuevos["anterior"] is None
    assert [q for a, q, _ in red.pedidos if a == PROPIA][-2:] == ["StopEgress", "DeleteRoom"]


def test_si_la_mezcla_vieja_sigue_transmitiendo_una_clave_nueva_la_saca(e, red, llega):
    """Se cayó la sala pero no su mezcla, y a esa ya nadie le puede hablar: Mux no deja entrar a otra con esa clave."""
    datos = e.salir(e.abrir(), 60)
    assert "reset-stream-key" not in red.hechos(MUX)  # nadie estaba transmitiendo
    red.muertas = {PROPIA}
    datos |= e.volver(datos)
    llega(True)
    e.cuidar(datos)
    assert red.hechos(MUX)[-3:] == ["s1", "reset-stream-key", "s1"]


def test_sin_repuesto_se_queda_esperando_a_la_propia(e, red, monkeypatch):
    datos = e.salir(e.abrir(), 60)
    red.muertas = {PROPIA}
    sin_nube(monkeypatch)
    with pytest.raises(ErrorAdaptador):
        e.volver(datos)


def test_si_no_logra_entrar_a_la_propia_le_da_la_otra(e, red):
    """La sala responde, pero el internet del rifador no deja pasar el video hacia ella."""
    datos = e.abrir()
    red.dice[(PROPIA, "ListRooms")] = {"rooms": [{"name": datos["sala"]}]}
    datos |= e.volver(datos)
    assert datos["donde"] == "propia" and datos["entradas"] == 1
    datos |= e.volver(datos)
    assert datos["donde"] == "repuesto" and datos["entradas"] == 0


def test_si_la_mezcla_propia_dice_que_no_sale_por_la_otra(e, red, monkeypatch):
    red.dice[(PROPIA, "StartRoomCompositeEgress")] = Respuesta(503, b'{"code":"unavailable"}')
    antes = e.abrir()
    datos = e.salir(antes, 60)
    assert (datos["donde"], datos["transmision"], datos["senal"]) == ("repuesto", "EG_N", "s1")
    # Se cierra la sala vieja: así el equipo del rifador pide permiso otra vez y llega a la nueva.
    assert (PROPIA, "DeleteRoom", {"room": antes["sala"]}) in red.pedidos
    sin_nube(monkeypatch)
    with pytest.raises(ErrorAdaptador) as falla:
        e.salir(e.abrir(), 60)
    assert "CLAVE" not in str(falla.value) and red.pedidos[-1][:2] == (MUX, "disable")


def test_si_mux_no_da_la_clave_no_culpa_a_la_sala(e, red):
    red.dice[(MUX, "s1")] = Respuesta(500, b"{}")
    with pytest.raises(ErrorAdaptador):
        e.salir(e.abrir(), 60)
    assert red.hechos(NUBE) == []


def test_la_mezcla_muerta_se_nota_porque_a_mux_no_le_llega(e, red, llega, monkeypatch):
    """Si la mezcla se apaga de golpe, la sala sigue diciendo que está activa."""
    ahora = time.time()
    datos = e.salir(e.abrir(), 60)
    assert not e.cuidar(datos)["llega"] and "StopEgress" not in red.hechos(PROPIA)  # apenas está empezando
    monkeypatch.setattr(time, "time", lambda: ahora + estudio.ARRANQUE + 5)
    red.dice[(MUX, "s1")]["data"]["status"] = "idle"
    llega(True)
    assert not e.cuidar(datos)["llega"] and "StopEgress" not in red.hechos(
        PROPIA
    )  # le está llegando y todavía arma el video: no se toca
    llega(False)
    datos |= e.cuidar(datos)
    assert red.hechos(PROPIA)[-2:] == ["StopEgress", "StartRoomCompositeEgress"] and datos["donde"] == "propia"
    # Si la segunda tampoco llega, la propia no sirve ahora: sigue en la otra.
    monkeypatch.setattr(time, "time", lambda: ahora + 2 * estudio.ARRANQUE + 10)
    datos |= e.cuidar(datos)
    assert datos["donde"] == "repuesto" and datos["transmision"] == "EG_N"
    llega(True)
    red.dice[(MUX, "s1")]["data"]["status"] = "active"
    datos |= e.cuidar(datos)
    assert datos["llega"] and datos["intentos"] == 0


def test_cerrar_apaga_la_senal_aunque_la_sala_no_responda(e, red):
    datos = e.salir(e.abrir(), 60)
    red.muertas = {PROPIA}
    with pytest.raises(ErrorAdaptador):
        e.cerrar(datos)
    assert red.pedidos[-1][:2] == (MUX, "disable")


# ---- el reparto propio, a la vez que Mux

EMPAQUE, PUBLICO = "http://empaque:8090", "https://stream.mux.com"


@pytest.fixture
def con_empaque(red, llega, monkeypatch) -> estudio.EstudioPropio:
    monkeypatch.setenv("CLOVER_VIDEO_URL", EMPAQUE)
    monkeypatch.setenv("CLOVER_VIDEO_LLAVE", "secreta")
    estudio.config_video.cache_clear()
    red.dice |= {
        (EMPAQUE, "senales"): {"id": "p1", "codigo": "c1", "entrada": "rtmp://e/NO", "ver": "https://v.test/c1"},
        (EMPAQUE, "entrada"): {"entrada": "rtmp://empaque/vivo/p1?pass=SECRETA"},
        (EMPAQUE, "p1"): {"estado": "activa", "atraso_ms": 100},
    }
    red.vivas = {"EG_P", "EG_E"}
    a_donde = lambda c: "E" if "empaque" in c["stream_outputs"][0]["urls"][0] else "P"  # noqa: E731
    red.dice[(PROPIA, "StartRoomCompositeEgress")] = lambda c: {"egress_id": f"EG_{a_donde(c)}"}
    red.dice[(PROPIA, "ListEgress")] = lambda c: {
        "items": [{"status": "EGRESS_ACTIVE" if c.get("egress_id") in red.vivas else "EGRESS_FAILED"}]
    }
    llega(True)
    return estudio.EstudioPropio(red, interno=red)


def empezadas(red) -> list[str]:
    """A dónde salió cada mezcla que se pidió, en orden."""
    pedidas = [c["stream_outputs"][0]["urls"] for _, q, c in red.pedidos if q == "StartRoomCompositeEgress"]
    assert all(len(u) == 1 for u in pedidas)
    return ["empaque" if "empaque" in u[0] else "mux" for u in pedidas]


def paradas(red) -> list[str]:
    return [c["egress_id"] for _, q, c in red.pedidos if q == "StopEgress"]


def en_la_lista(red, hora: float) -> None:
    """Hasta dónde va lo que publica Mux."""
    cuando = datetime.fromtimestamp(hora - 4.5, UTC).isoformat()
    red.dice[(PUBLICO, "v1.m3u8")] = Respuesta(200, b"#EXTM3U\nhttps://m.test/alta\n")
    lista = f"#EXT-X-PART:DURATION=9\n#EXT-X-PROGRAM-DATE-TIME:{cuando}\n#EXTINF:4,\na\n#EXT-X-PART:DURATION=0.5,X\n"
    red.dice[("https://m.test", "alta")] = Respuesta(200, lista.encode())


def reloj_en(monkeypatch, hora: float) -> None:
    monkeypatch.setattr(time, "time", lambda: hora)


def test_cada_destino_tiene_su_mezcla_y_mux_va_primero(con_empaque, red):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    assert empezadas(red) == ["mux", "empaque"]
    assert (datos["transmision"], datos["propio"]["mezcla"]) == ("EG_P", "EG_E")
    a_mux, pedido = [c for _, q, c in red.pedidos if q == "StartRoomCompositeEgress"]
    assert pedido["advanced"]["key_frame_interval"] == 1 and "preset" not in pedido
    assert a_mux["advanced"] == {**pedido["advanced"], "key_frame_interval": 2}  # Mux recomienda dos segundos
    assert "SECRETA" not in str(datos) and "CLAVE" not in str(datos)
    assert estudio.falta_video(datos)
    datos |= e.cuidar(datos)
    assert not estudio.falta_video(datos) and not estudio.falta_video({"llega": True})
    assert e.caminos(datos) == {
        "propio": {"video": "https://v.test/c1", "llega": True, "atraso_ms": 100},
        "mux": {"video": "https://stream.mux.com/v1.m3u8", "llega": True, "atraso_ms": None},
    }
    assert len(empezadas(red)) == 2 and paradas(red) == []


@pytest.mark.parametrize("falla", [Respuesta(503, b'{"error":"SIN_CUPO"}'), OSError()])
def test_sin_empaque_o_sin_cupo_sale_igual_por_mux(con_empaque, red, falla):
    e = con_empaque
    red.dice[(EMPAQUE, "senales")] = falla
    datos = e.salir(e.abrir(), 60)
    assert datos["transmision"] == "EG_P" and "propio" not in datos and empezadas(red) == ["mux"]
    assert e.caminos(datos)["propio"] is None
    # Cuando haya cupo entra solo, sin tocar lo de Mux.
    red.dice[(EMPAQUE, "senales")] = {"id": "p1", "ver": "https://v.test/c1"}
    datos |= e.cuidar(datos)
    assert datos["propio"]["mezcla"] == "EG_E" and datos["llega"] and empezadas(red) == ["mux", "empaque"]


def test_se_cae_lo_propio_y_a_mux_no_se_le_toca_nada(con_empaque, red, monkeypatch):
    """Lo que no se negocia."""
    e, ahora = con_empaque, time.time()
    datos = e.salir(e.abrir(), 60)
    reloj_en(monkeypatch, ahora + estudio.ARRANQUE + 5)
    red.muertas, red.vivas = {EMPAQUE}, {"EG_P"}  # se apagó el empaque y su mezcla se rindió
    for _ in range(4):
        datos |= e.cuidar(datos)
        assert datos["llega"] and not e.caminos(datos)["propio"]["llega"] and estudio.falta_video(datos)
    assert empezadas(red) == ["mux", "empaque"] and paradas(red) == [] and datos["donde"] == "propia"
    assert red.hechos(MUX).count("reset-stream-key") == 1  # la del comienzo
    red.muertas = set()
    red.vivas = {"EG_P", "EG_E"}
    datos["propio"]["mezcla"] = "EG_VIEJA"
    datos |= e.cuidar(datos)
    assert empezadas(red) == ["mux", "empaque", "empaque"] and datos["propio"]["id"] == "p1"


def test_lo_propio_viene_danado_se_reinicia_solo_esa_mezcla(con_empaque, red, monkeypatch):
    e, ahora = con_empaque, time.time()
    datos = e.salir(e.abrir(), 60)
    red.dice[(EMPAQUE, "p1")] = {"estado": "activa", "atraso_ms": 30_000}
    datos |= e.cuidar(datos)
    assert paradas(red) == []  # apenas está empezando
    reloj_en(monkeypatch, ahora + estudio.ARRANQUE + 5)
    datos |= e.cuidar(datos)
    assert paradas(red) == ["EG_E"] and empezadas(red) == ["mux", "empaque", "empaque"] and datos["llega"]


def test_se_cae_mux_y_a_lo_propio_no_se_le_toca_nada(con_empaque, red, llega, monkeypatch):
    e, ahora = con_empaque, time.time()
    datos = e.salir(e.abrir(), 60)
    datos |= e.cuidar(datos)
    llega(False)
    for vez in range(1, 4):  # con la sala sana no se cambia de sala, aunque falle varias veces
        reloj_en(monkeypatch, ahora + vez * (estudio.ARRANQUE + 5))
        datos |= e.cuidar(datos)
        assert not datos["llega"] and e.caminos(datos)["propio"]["llega"] and datos["donde"] == "propia"
    assert paradas(red) == ["EG_P"] * 3 and empezadas(red) == ["mux", "empaque", "mux", "mux", "mux"]
    # Ni siquiera si no hay dónde empezarla; cuando a ninguno le llega, sí se pasa a la otra sala.
    red.dice[(PROPIA, "StartRoomCompositeEgress")] = Respuesta(503, b'{"code":"unavailable"}')
    reloj_en(monkeypatch, ahora + 5 * estudio.ARRANQUE)
    datos |= e.cuidar(datos)
    assert datos["donde"] == "propia"
    red.dice[(EMPAQUE, "p1")] = {"estado": "cortada", "atraso_ms": 0}
    datos |= e.cuidar(datos)
    assert datos["donde"] == "repuesto" and datos["transmision"] == "EG_N" and not e.caminos(datos)["propio"]["llega"]
    assert {"EG_P", "EG_E"} <= set(paradas(red))  # no queda ninguna transmitiendo encima


def test_si_mux_no_contesta_se_cuida_lo_propio_y_no_se_reinicia_lo_de_mux(con_empaque, red, monkeypatch):
    e, ahora = con_empaque, time.time()
    datos = e.salir(e.abrir(), 60)
    datos |= e.cuidar(datos)
    reloj_en(monkeypatch, ahora + estudio.ARRANQUE + 5)
    red.muertas, red.vivas = {MUX}, {"EG_P"}
    datos |= e.cuidar(datos)
    assert datos["llega"] and empezadas(red) == ["mux", "empaque", "empaque"] and paradas(red) == []


def test_si_la_mezcla_propia_no_arranca_la_senal_se_usa_despues(con_empaque, red):
    e = con_empaque
    bien = red.dice[(PROPIA, "StartRoomCompositeEgress")]
    llena = Respuesta(503, b'{"code":"unavailable"}')
    red.dice[(PROPIA, "StartRoomCompositeEgress")] = lambda c: llena if "empaque" in str(c) else bien(c)
    datos = e.salir(e.abrir(), 60)
    assert datos["donde"] == "propia" and datos["transmision"] == "EG_P" and datos["propio"]["mezcla"] == ""
    red.dice[(PROPIA, "StartRoomCompositeEgress")] = bien
    datos |= e.cuidar(datos)
    assert datos["propio"]["mezcla"] == "EG_E" and datos["propias"] == ["p1"]
    assert red.hechos(EMPAQUE).count("senales") == 1


def ver(datos: dict[str, Any]) -> tuple[Any, ...]:
    v = estudio.para_ver(datos)
    assert (v["video_camino"], v["video_respaldo_camino"]).count(None) == [v["video"], v["video_respaldo"]].count(None)
    return v["video"], v["video_camino"], v["video_respaldo"], v["video_respaldo_camino"]


@pytest.mark.parametrize("principal", ["mux", "propio"])
def test_las_direcciones_no_se_mueven_aunque_se_caiga_un_camino(con_empaque, red, llega, monkeypatch, principal):
    """Cada cambio le corta la imagen a quien la está viendo bien."""
    e, ahora = con_empaque, time.time()
    monkeypatch.setenv("CLOVER_VIDEO_PRINCIPAL", principal)
    estudio.config_video.cache_clear()
    monkeypatch.setattr(estudio, "_doble", e)
    propio, mux = ("https://v.test/c1", "propio"), ("https://stream.mux.com/v1.m3u8", "mux")
    como = (*mux, *propio) if principal == "mux" else (*propio, *mux)
    datos = e.salir(e.abrir(), 60)
    dice = lambda: {c: estudio.para_ver(datos)[f"{c}_llega"] for c in ("video", "video_respaldo")}  # noqa: E731
    assert ver(datos) == como and dice() == {"video": False, "video_respaldo": False}
    datos |= e.cuidar(datos)
    assert ver(datos) == como and dice() == {"video": True, "video_respaldo": True}
    red.dice[(EMPAQUE, "p1")] = {"estado": "cortada", "atraso_ms": 0}
    reloj_en(monkeypatch, ahora + estudio.ARRANQUE + 5)
    datos |= e.cuidar(datos)
    assert ver(datos) == como and dice()["video"] == (principal == "mux") and estudio.para_ver(datos)["llega_video"]
    red.muertas = {PROPIA}  # se va toda la sala propia: el enlace sigue, y sirve otra vez si vuelve
    datos |= e.volver(datos)
    datos |= e.cuidar(datos)
    assert datos["donde"] == "repuesto" and ver(datos) == como
    # Cambiar la configuración en la mitad tampoco mueve a nadie.
    monkeypatch.setenv("CLOVER_VIDEO_PRINCIPAL", "mux" if principal == "propio" else "propio")
    estudio.config_video.cache_clear()
    assert ver(datos) == como


def test_si_lo_propio_entra_tarde_queda_de_respaldo(con_empaque, red, monkeypatch):
    e = con_empaque
    monkeypatch.setenv("CLOVER_VIDEO_PRINCIPAL", "propio")
    estudio.config_video.cache_clear()
    monkeypatch.setattr(estudio, "_doble", e)
    bien, red.dice[(EMPAQUE, "senales")] = red.dice[(EMPAQUE, "senales")], OSError()
    datos = e.salir(e.abrir(), 60)
    assert ver(datos) == ("https://stream.mux.com/v1.m3u8", "mux", None, None)
    red.dice[(EMPAQUE, "senales")] = bien
    datos |= e.cuidar(datos)
    assert ver(datos) == ("https://stream.mux.com/v1.m3u8", "mux", "https://v.test/c1", "propio")


def con_reloj(red, monkeypatch) -> None:
    """Lo que se demora cada uno corre en `red.van`, sin esperar de verdad."""
    monkeypatch.setattr(time, "monotonic", lambda: red.van)
    monkeypatch.setattr(time, "sleep", lambda s: setattr(red, "van", red.van + s))


def test_con_el_empaque_colgado_a_mux_no_se_le_toca_nada(con_empaque, red, monkeypatch):
    """No se cae de una vez: cada pedido espera hasta el tope."""
    e, ahora = con_empaque, time.time()
    con_reloj(red, monkeypatch)
    red.demora = {EMPAQUE: 99}
    datos = e.salir(e.abrir(), 60)
    assert datos["transmision"] == "EG_P" and empezadas(red) == ["mux"] and red.van < 10
    red.demora = {}
    datos |= e.cuidar(datos)
    assert empezadas(red) == ["mux", "empaque"]
    red.demora, red.vivas = {EMPAQUE: 99}, {"EG_P"}  # se cuelga a la mitad, y su mezcla se rinde
    for vez in range(1, 4):
        reloj_en(monkeypatch, ahora + vez * (estudio.ARRANQUE + 5))
        antes = red.van
        datos |= e.cuidar(datos)
        assert datos["llega"] and datos["donde"] == "propia" and red.van - antes < 15
    assert empezadas(red) == ["mux", "empaque"] and paradas(red) == []


@pytest.mark.parametrize("lento", [3.9, 7.9])
def test_mirar_nunca_se_demora_mas_que_la_marca(con_empaque, red, llega, monkeypatch, lento):
    """Todos contestan, pero cada uno casi en su tope."""
    from app.modulos.en_vivo.servicio import SALIENDO

    e, ahora = con_empaque, time.time()
    datos = e.salir(e.abrir(), 60)
    datos |= e.cuidar(datos)
    con_reloj(red, monkeypatch)
    red.demora = dict.fromkeys((EMPAQUE, PROPIA, MUX, NUBE), lento)
    llega(False)
    red.dice[(EMPAQUE, "p1")] = {"estado": "cortada", "atraso_ms": 0}
    reloj_en(monkeypatch, ahora + estudio.ARRANQUE + 5)
    e.cuidar(datos)
    assert red.van < SALIENDO.total_seconds() - 5
    antes = red.van
    with contextlib.suppress(ErrorAdaptador):
        e.salir({"sala": "v-9", "donde": "propia"}, 60)
    assert red.van - antes < SALIENDO.total_seconds()


def test_el_corte_no_espera_a_un_empaque_colgado(con_empaque, red, monkeypatch):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    monkeypatch.setattr(estudio, "TOPE_CORTE", 0.6, raising=False)
    red.esperar[(EMPAQUE, "DELETE")] = soltar = threading.Event()
    red.pedidos.clear()
    empezo = time.monotonic()
    with pytest.raises(ErrorAdaptador):  # así queda pendiente y el trabajo insiste
        e.cortar(datos)
    assert time.monotonic() - empezo < 3
    assert "v1" in red.hechos(MUX) and "DeleteRoom" in red.hechos(PROPIA)
    soltar.set()
    e.cortar(datos)


def test_mux_de_uno_va_antes_que_lo_propio_de_otro(con_empaque, red, monkeypatch):
    """Dos mezclas y dos en vivos: el primero ocupó las dos."""
    e = con_empaque
    con_reloj(red, monkeypatch)
    mezcla = lambda sala, id_, a: {  # noqa: E731
        "egress_id": id_,
        "room_name": sala,
        "status": "EGRESS_ACTIVE",
        "room_composite": {"stream_outputs": [{"urls": [a]}]},
    }
    a_mux, al_empaque = "rtmps://global-live.mux.com:443/app/{c...e}", "rtmp://empaque:1935/vivo/{p...A}"
    hay = [mezcla("v-A", "EG_A1", a_mux), mezcla("v-A", "EG_A2", al_empaque)]
    lleno, una = Respuesta(503, b'{"code":"unavailable"}'), red.dice[(PROPIA, "ListEgress")]
    bien = red.dice[(PROPIA, "StartRoomCompositeEgress")]

    def parar(c: dict[str, Any]) -> dict[str, Any]:
        hay[:] = [x for x in hay if x["egress_id"] != c["egress_id"]]
        return {}

    red.dice[(PROPIA, "StopEgress")] = parar
    red.dice[(PROPIA, "ListEgress")] = lambda c: {"items": list(hay)} if c.get("active") else una(c)
    red.dice[(PROPIA, "StartRoomCompositeEgress")] = lambda c: lleno if len(hay) >= 2 else bien(c)
    datos = e.salir(e.abrir(), 60)
    assert datos["donde"] == "propia" and datos["transmision"] == "EG_P" and paradas(red) == ["EG_A2"]
    # A quien solo le queda lo propio no se le quita: ese se iría del aire.
    hay[:] = [mezcla("v-A", "EG_A2", al_empaque), mezcla("v-B", "EG_B2", al_empaque)]
    red.pedidos.clear()
    datos = e.salir(e.abrir(), 60)
    assert datos["donde"] == "repuesto" and {"EG_A2", "EG_B2"}.isdisjoint(paradas(red))
    # La copia de ensayo usa la misma sala: a un en vivo de verdad no le quita ni la que le sobra.
    hay[:] = [mezcla("v-A", "EG_A1", a_mux), mezcla("v-A", "EG_A2", al_empaque)]
    monkeypatch.setenv("CLOVER_VIDEO_CEDE", "true")
    estudio.config_video.cache_clear()
    red.pedidos.clear()
    datos = e.salir(e.abrir(), 60)
    assert datos["donde"] == "repuesto" and {"EG_A1", "EG_A2"}.isdisjoint(paradas(red))


def test_si_se_pierde_la_respuesta_pide_la_misma_senal(con_empaque, red):
    e = con_empaque
    bien, red.dice[(EMPAQUE, "senales")] = red.dice[(EMPAQUE, "senales")], TimeoutError()
    datos = e.salir(e.abrir(), 60)
    red.dice[(EMPAQUE, "senales")] = bien
    datos |= e.cuidar(datos)
    red.dice[(EMPAQUE, "entrada")] = Respuesta(409, b"{}")  # esa se cerró: la siguiente es otra
    e._empezar_propio(datos)
    una, otra_vez, nueva = [c.get("llave") for _, q, c in red.pedidos if q == "senales"]
    assert una == otra_vez != nueva and re.fullmatch(r"[a-z0-9]{32}", una)


def test_las_claves_no_quedan_en_los_registros(con_empaque, red, llega):
    """Ni cuando el otro lado devuelve la dirección completa dentro del error."""
    e = con_empaque
    eco = b'{"code":"invalid_argument","msg":"rtmp://empaque/vivo/p1?pass=SECRETA rtmps://mux/app/CLAVE"}'
    with structlog.testing.capture_logs() as dicho:
        datos = e.salir(e.abrir(), 60)
        red.dice[(PROPIA, "StartRoomCompositeEgress")] = red.dice[(NUBE, "StartRoomCompositeEgress")] = Respuesta(
            400, eco
        )
        red.vivas = set()
        datos |= e.cuidar(datos)
        with pytest.raises(ErrorAdaptador) as falla:
            e.salir(e.abrir(), 60)
    todo = f"{dicho} {datos} {falla.value}"
    assert len(dicho) >= 2 and not any(x in todo for x in ("SECRETA", "CLAVE", "pass="))


def test_mux_dice_que_le_llega_pero_viene_atrasado(e, red, llega, monkeypatch):
    """Lo que dejó la imagen congelada: la mezcla no alcanza, y «conectada» no lo dice."""
    ahora = time.time()
    datos = e.salir(e.abrir(), 60)
    llega(True)
    en_la_lista(red, ahora - 3)
    datos |= e.cuidar(datos)
    assert datos["llega"] and datos["caminos"]["mux"]["atraso_ms"] == 0
    reloj_en(monkeypatch, ahora + 100)
    en_la_lista(red, ahora + 100 - 12)  # 9 segundos más que en su mejor momento: todavía pasa
    datos |= e.cuidar(datos)
    assert datos["llega"] and 8000 < datos["caminos"]["mux"]["atraso_ms"] < 10_000
    reloj_en(monkeypatch, ahora + 130)  # la lista se quedó quieta
    datos |= e.cuidar(datos)
    assert not datos["llega"] and red.hechos(PROPIA).count("StartRoomCompositeEgress") == 2
    assert "StopEgress" in red.hechos(PROPIA) and "menor" not in datos["caminos"]["mux"]


def test_si_la_senal_propia_ya_se_cerro_sigue_en_otra(con_empaque, red):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    veces = iter([Respuesta(409, b"{}"), {"entrada": "rtmp://empaque/vivo/p2?pass=S"}])
    propia = red.dice.pop((EMPAQUE, "entrada"))
    red.dice[(EMPAQUE, "senales")] = {"id": "p2", "ver": "https://v.test/c2"}
    original = e._empaque.entrada
    monto = lambda i: (red.dice.__setitem__((EMPAQUE, "entrada"), next(veces)), original(i))[1]  # noqa: E731
    e._empaque.entrada = monto
    datos |= e._empezar_propio(datos)
    assert datos["propio"]["id"] == "p2" and datos["propias"] == ["p1", "p2"] and propia
    e.cerrar(datos)
    assert red.hechos(EMPAQUE)[-2:] == ["cerrar", "cerrar"] and paradas(red) == ["EG_P", "EG_E"]


def test_en_la_sala_de_repuesto_no_se_usa_el_empaque(con_empaque, red):
    e = con_empaque
    red.muertas = {PROPIA}
    datos = e.salir(e.abrir(), 60)
    assert datos["donde"] == "repuesto" and red.hechos(EMPAQUE) == []


def test_cortar_apaga_los_dos_enlaces_aunque_uno_falle(con_empaque, red):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    red.dice[(MUX, "assets?live_stream_id=s1&limit=100")] = {"data": [{"id": "a1", "playback_ids": [{"id": "g1"}]}]}
    red.muertas = {EMPAQUE}
    red.pedidos.clear()
    with pytest.raises(ErrorAdaptador):
        e.cortar(datos)
    assert {"v1", "g1", "disable"} <= set(red.hechos(MUX)) and "StopEgress" in red.hechos(PROPIA)
    red.muertas = set()
    e.cortar(datos)
    # El archivo queda para revisarlo en el panel, con un enlace que nadie más tiene.
    red.dice[(MUX, "assets?live_stream_id=s1&limit=100")] = {"data": [{"id": "a1", "status": "ready", "duration": 9}]}
    red.dice[(MUX, "playback-ids")] = {"data": {"id": "nuevo"}}
    red.dice[(EMPAQUE, "grabacion")] = Respuesta(404, b'{"error":"NO_EXISTE"}')
    assert e.grabacion(datos)["video"] == "https://stream.mux.com/nuevo.m3u8"


def test_la_grabacion_es_la_de_mux_y_la_propia_queda_al_lado(con_empaque, red):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    de_mux = (MUX, "assets?live_stream_id=s1&limit=100")
    red.dice[de_mux] = {"data": [{"id": "a1", "status": "ready", "duration": 50, "playback_ids": [{"id": "g1"}]}]}
    red.dice[(EMPAQUE, "grabacion")] = Respuesta(200, b"null")
    assert e.grabacion(datos) is None
    red.dice[(EMPAQUE, "grabacion")] = {"ver": "https://v.test/g", "duracion_segundos": 61, "bytes": 9}
    g = e.grabacion(datos)
    assert g["video"] == "https://stream.mux.com/g1.m3u8" and g["archivos"] == ["a1", "propia:p1"]
    assert g["propia"] == {"video": "https://v.test/g", "duracion_segundos": 61}
    red.dice[de_mux] = {"data": []}
    assert e.grabacion(datos)["video"] == "https://v.test/g"
    red.muertas = {EMPAQUE}  # que esté apagado no es que no haya: queda anotada, y se sabe que falta
    assert e.grabacion(datos) == {"falta": True, "archivos": ["propia:p1"]}
    red.muertas = set()
    red.dice[(EMPAQUE, "grabacion")] = {}
    assert e.grabacion(datos) == {}  # contestó, y no quedó
    assert e.borrar(g["archivos"]) == []
    assert red.hechos(MUX)[-1] == "a1" and red.hechos(EMPAQUE)[-1] == "p1"


def quedo(red, mux: list[int], propia: int) -> None:
    """Lo que dura cada parte de Mux, en orden, y la propia."""
    partes = [
        {"id": f"a{n}", "status": "ready", "duration": d, "created_at": str(n), "playback_ids": [{"id": f"g{n}"}]}
        for n, d in enumerate(mux)
    ]
    red.dice[(MUX, "assets?live_stream_id=s1&limit=100")] = {"data": partes[::-1]}
    red.dice[(EMPAQUE, "grabacion")] = {"ver": "https://v.test/g", "duracion_segundos": propia, "bytes": 9}


@pytest.mark.parametrize(
    ("mux", "propia", "video", "partes"),
    [
        ([4], 1800, "https://v.test/g", None),  # a Mux le llegaron 4 segundos y a lo propio media hora
        ([85, 4, 65], 154, "https://v.test/g", None),  # Mux en tres partes; la propia, completa
        ([85, 4, 65], 90, "https://stream.mux.com/g0.m3u8", [85, 4, 65]),  # la propia no es claramente más completa
        ([60, 60, 60], 100, "https://v.test/g", [60, 60, 60]),  # un solo enlace: la propia; todo: lo de Mux
        ([1795], 1800, "https://stream.mux.com/g0.m3u8", None),  # casi iguales: la de siempre
    ],
)
def test_se_publica_la_grabacion_mas_completa(con_empaque, red, mux, propia, video, partes):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    quedo(red, mux, propia)
    g = e.grabacion(datos)
    assert g["video"] == video and "falta" not in g
    assert g["duracion_segundos"] == (propia if "v.test" in video else max(mux))
    assert (partes and [p["duracion_segundos"] for p in g["partes"]]) == partes and ("partes" in g) == bool(partes)
    assert sorted(g["archivos"]) == [*(f"a{n}" for n in range(len(mux))), "propia:p1"]


def test_si_lo_propio_no_contesta_se_publica_mux_y_se_sabe_que_falta(con_empaque, red):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    quedo(red, [4], 1800)
    red.muertas = {EMPAQUE}
    g = e.grabacion(datos)
    assert g["video"] == "https://stream.mux.com/g0.m3u8" and g["falta"] and g["archivos"] == ["a0", "propia:p1"]


def test_pasado_mucho_rato_no_se_espera_a_la_que_se_quedo_armando(con_empaque, red):
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    quedo(red, [50], 0)
    red.dice[(EMPAQUE, "grabacion")] = Respuesta(200, b"null")
    assert e.grabacion(datos) is None
    g = e.grabacion(datos, ya=True)
    assert g["video"] == "https://stream.mux.com/g0.m3u8" and g["falta"]
    quedo(red, [], 61)
    red.muertas = {MUX}
    with pytest.raises(ErrorAdaptador):
        e.grabacion(datos)
    assert e.grabacion(datos, ya=True)["video"] == "https://v.test/g"


def test_lo_que_no_se_pudo_borrar_se_devuelve(con_empaque, red):
    e = con_empaque
    red.muertas = {EMPAQUE}
    assert e.borrar(["a1", "propia:p1", "a2", "propia:p2"]) == ["propia:p1", "propia:p2"]
    assert red.hechos(MUX) == ["a1", "a2"] and len(red.hechos(EMPAQUE)) == 1  # no se espera dos veces al apagado


@pytest.mark.parametrize("nube", [True, False])
def test_si_la_api_se_cayo_saliendo_el_reintento_queda_en_la_sala_propia(con_empaque, red, monkeypatch, nube):
    """El primer intento dejó las dos mezclas de esa sala prendidas y sin anotar: no cabe ninguna más."""
    e = con_empaque
    if not nube:
        sin_nube(monkeypatch)
    con_reloj(red, monkeypatch)
    sala = e.abrir()
    hay = [{"egress_id": x, "room_name": sala["sala"], "status": "EGRESS_ACTIVE"} for x in ("EG_V1", "EG_V2")]
    saliendo = [3]  # lo que se demoran en soltar el lugar
    una, bien = red.dice[(PROPIA, "ListEgress")], red.dice[(PROPIA, "StartRoomCompositeEgress")]

    def parar(c: dict[str, Any]) -> dict[str, Any]:
        hay[:] = [x for x in hay if x["egress_id"] != c["egress_id"]]
        return {}

    def empezar(c: dict[str, Any]) -> Any:
        if hay or saliendo[0]:
            saliendo[0] -= not hay
            return Respuesta(503, b'{"code":"unavailable"}')
        return bien(c)

    red.dice[(PROPIA, "StopEgress")] = parar
    red.dice[(PROPIA, "ListEgress")] = lambda c: {"items": list(hay)} if c.get("active") else una(c)
    red.dice[(PROPIA, "StartRoomCompositeEgress")] = empezar
    datos = e.salir(sala, 60)
    assert datos["donde"] == "propia" and datos["sala"] == sala["sala"] and datos["transmision"] == "EG_P"
    assert sorted(paradas(red)) == ["EG_V1", "EG_V2"] and red.hechos(NUBE) == [] and "sueltas" not in datos


def test_con_la_sala_colgada_alcanza_el_tiempo_para_salir_por_la_otra(con_empaque, red, monkeypatch):
    """Buscar mezclas sin dueño no puede gastarse el rato de la sala de repuesto."""
    e = con_empaque
    con_reloj(red, monkeypatch)
    datos = e.abrir()
    red.demora = {PROPIA: 100, NUBE: 3}
    datos = e.salir(datos, 60)
    assert datos["donde"] == "repuesto" and datos["transmision"] == "EG_N" and red.van <= estudio.TOPE_CUIDAR


def test_si_el_empaque_volvio_y_le_esta_llegando_no_se_para_la_mezcla(con_empaque, red, monkeypatch):
    """Medido: la mezcla se volvió a conectar sola y la API la paró segundo y medio después, para empezar otra."""
    e = con_empaque
    datos = e.salir(e.abrir(), 60)
    reloj_en(monkeypatch, time.time() + 200)
    red.dice[(EMPAQUE, "p1")] = {"estado": "cortada", "atraso_ms": 0, "espera": True}
    datos |= e.cuidar(datos)
    assert paradas(red) == [] and not datos["caminos"]["propio"]["llega"]
    red.dice[(EMPAQUE, "p1")] = {"estado": "cortada", "atraso_ms": 0, "espera": False}
    e.cuidar(datos)
    assert paradas(red) == ["EG_E"]


def test_el_pulso_se_deja_al_lado_del_video(con_empaque, red):
    e = con_empaque
    assert e.pulso({}, {"en_vivo": True}) is False
    datos = e.salir(e.abrir(), 60)
    assert e.pulso(datos, {"en_vivo": True}) and red.pedidos[-1] == (EMPAQUE, "pulso", {"en_vivo": True})


# ---- el transporte interno


class _Servidor(http.server.BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        self.rfile.read(int(self.headers["Content-Length"]))  # sin leerlo, Windows a veces corta la conexión
        if self.path == "/desvio":
            self.send_response(302)
            self.send_header("Location", "http://127.0.0.1:1/otro")
        else:
            self.send_response(200 if self.path == "/bien" else 404)
        self.send_header("Content-Length", "2")
        self.end_headers()
        self.wfile.write(b"{}")

    def log_message(self, *_: Any) -> None:
        return None


def test_el_transporte_interno_solo_le_habla_a_la_red_de_adentro(monkeypatch):
    s = http.server.HTTPServer(("127.0.0.1", 0), _Servidor)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{s.server_address[1]}"
    monkeypatch.setenv("CLOVER_SALA_URL_INTERNA", base)
    estudio.config_sala.cache_clear()
    pedir = lambda url: estudio.transporte_interno("POST", url, {}, b"{}", 10).estado  # noqa: E731
    try:
        assert (pedir(f"{base}/bien"), pedir(f"{base}/nada"), pedir(f"{base}/desvio")) == (200, 404, 302)
        for otra in (
            f"{base}@malo.test/bien",
            "http://169.254.169.254/x",
            f"{base}0/bien",
            "file:///c:/x",
            "http://a/",
        ):
            with pytest.raises(ErrorAdaptador):
                pedir(otra)
    finally:
        s.shutdown()
        s.server_close()
