"""La sala propia, la de repuesto y el paso de una a otra, con respuestas de mentira: nunca sale a la red."""

import http.server
import json
import threading
import time
from collections.abc import Iterator
from typing import Any

import pytest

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

    def __call__(self, _m: str, url: str, _c: dict[str, str], cuerpo: bytes, _t: float) -> Respuesta:
        quien, que = "/".join(url.split("/")[:3]), url.rsplit("/", 1)[-1]
        self.pedidos.append((quien, que, json.loads(cuerpo or b"{}")))
        r = MUERTA if quien in self.muertas else self.dice.get((quien, que), {})
        if isinstance(r, Exception):
            raise r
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
    memorias = (estudio.config_livekit, estudio.config_sala, transmision_mux.config_mux)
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


def test_la_mezcla_puede_salir_a_varias_direcciones(e, red, monkeypatch):
    monkeypatch.setattr(e, "_destinos", lambda senal: ["rtmps://uno/a", "rtmp://dos/b"])
    e.salir(e.abrir(), 60)
    assert red.pedidos[-1][2]["stream_outputs"][0]["urls"] == ["rtmps://uno/a", "rtmp://dos/b"]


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
    assert e.cuidar(datos) == {"llega": False}  # apenas está empezando
    monkeypatch.setattr(time, "time", lambda: ahora + estudio.ARRANQUE + 5)
    red.dice[(MUX, "s1")]["data"]["status"] = "idle"
    llega(True)
    assert e.cuidar(datos) == {"llega": False}  # le está llegando y todavía arma el video: no se toca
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


def test_el_transporte_interno_solo_le_habla_a_la_sala(monkeypatch):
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
