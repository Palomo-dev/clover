"""Cómo se le habla a LiveKit y a Mux, con respuestas de mentira: nunca sale a la red."""

import base64
import hashlib
import hmac
import json
from typing import Any

import pytest

from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.en_vivo import estudio
from app.modulos.transparencia.adaptadores import ErrorAdaptador, transmision_mux


class Red:
    def __init__(self, **respuestas: Any) -> None:
        self.pedidos: list[tuple[str, str, dict[str, str], dict[str, Any]]] = []
        self.respuestas = respuestas

    def __call__(self, metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, _t: float) -> Respuesta:
        self.pedidos.append((metodo, url, cabeceras, json.loads(cuerpo or b"{}")))
        r = self.respuestas.get(url.rsplit("/", 1)[-1], {})
        return r if isinstance(r, Respuesta) else Respuesta(200, json.dumps(r).encode())


@pytest.fixture(autouse=True)
def _llaves(monkeypatch):
    for k, v in {
        "LIVEKIT_URL": "wss://sala.test",
        "LIVEKIT_API_KEY": "llave",
        "LIVEKIT_API_SECRET": "secreto",
        "MUX_TOKEN_ID": "id",
        "MUX_TOKEN_SECRETO": "s",
        "MUX_GRATIS": "true",
    }.items():
        monkeypatch.setenv(f"CLOVER_{k}", v)
    estudio.config_livekit.cache_clear()
    transmision_mux.config_mux.cache_clear()
    yield
    estudio.config_livekit.cache_clear()
    transmision_mux.config_mux.cache_clear()


def _leer(permiso: str) -> dict[str, Any]:
    cabeza, cuerpo, firma = permiso.split(".")
    esperada = hmac.new(b"secreto", f"{cabeza}.{cuerpo}".encode(), hashlib.sha256).digest()
    assert base64.urlsafe_b64decode(firma + "==") == esperada
    return json.loads(base64.urlsafe_b64decode(cuerpo + "=="))


def test_el_permiso_solo_sirve_para_su_sala_y_por_un_rato():
    p = estudio.EstudioLiveKit(Red()).permiso({"sala": "v-1"}, "r-1")
    d = _leer(p["permiso"])
    assert p["url"] == "wss://sala.test" and d["iss"] == "llave" and d["sub"] == "r-1"
    assert d["video"]["room"] == "v-1" and d["video"]["roomJoin"] and not d["video"]["canPublishData"]
    assert d["exp"] - d["nbf"] < 1000 and "roomAdmin" not in d["video"] and "roomCreate" not in d["video"]


def test_salir_une_la_sala_con_mux_sin_guardar_la_clave():
    red = Red(
        **{
            "live-streams": {"data": {"id": "s1", "playback_ids": [{"id": "v1"}]}},
            "s1": {"data": {"id": "s1", "stream_key": "CLAVE", "status": "idle"}},
            "StartRoomCompositeEgress": {"egress_id": "EG_1"},
        }
    )
    e = estudio.EstudioLiveKit(red)
    sala = e.abrir()
    datos = e.salir(sala, 60)
    assert datos == {**sala, "senal": "s1", "ver": "v1", "transmision": "EG_1"} and "CLAVE" not in str(datos)
    enviado = red.pedidos[-1][3]
    assert enviado["room_name"] == sala["sala"] and enviado["preset"] == "PORTRAIT_H264_720P_30"
    assert enviado["stream_outputs"][0]["urls"] == ["rtmps://global-live.mux.com:443/app/CLAVE"]
    assert e.video(datos) == "https://stream.mux.com/v1.m3u8"


def test_si_la_sala_no_transmite_no_deja_la_senal_prendida():
    red = Red(
        **{
            "live-streams": {"data": {"id": "s1", "playback_ids": [{"id": "v1"}]}},
            "s1": {"data": {"id": "s1", "stream_key": "CLAVE"}},
            "StartRoomCompositeEgress": Respuesta(500, b'{"code":"internal"}'),
        }
    )
    with pytest.raises(ErrorAdaptador) as e:
        estudio.EstudioLiveKit(red).salir({"sala": "v-1"}, 60)
    assert "CLAVE" not in str(e.value) and red.pedidos[-1][1].endswith("/live-streams/s1/disable")


def test_si_la_transmision_se_cayo_empieza_otra_en_la_misma_senal():
    red = Red(
        ListEgress={"items": [{"egress_id": "EG_1", "status": "EGRESS_FAILED"}]},
        StartRoomCompositeEgress={"egress_id": "EG_2"},
        s1={"data": {"id": "s1", "stream_key": "CLAVE", "status": "active"}},
    )
    datos = {"sala": "v-1", "senal": "s1", "ver": "v1", "transmision": "EG_1"}
    assert estudio.EstudioLiveKit(red).cuidar(datos) == {"transmision": "EG_2", "llega": False}
    red.respuestas["ListEgress"] = {"items": [{"status": "EGRESS_ACTIVE"}]}
    assert estudio.EstudioLiveKit(red).cuidar(datos) == {"llega": True}


def test_cerrar_dos_veces_no_falla():
    no_esta = Respuesta(404, b'{"code":"not_found"}')
    red = Red(ListEgress={"items": []}, DeleteRoom=no_esta, disable=Respuesta(404, b"{}"))
    estudio.EstudioLiveKit(red).cerrar({"sala": "v-1", "senal": "s1", "transmision": "EG_1"})
    assert not any("StopEgress" in p[1] for p in red.pedidos)


def test_la_grabacion_espera_a_que_todas_terminen():
    a = {"id": "a", "status": "ready", "duration": 30.4, "playback_ids": [{"id": "ga"}]}
    b = {"id": "b", "status": "preparing"}
    url = "assets?live_stream_id=s1&limit=100"
    red = Red(**{url: {"data": [a, b]}})
    e = estudio.EstudioLiveKit(red)
    assert e.grabacion({"senal": "s1"}) is None and e.grabacion({}) == {}
    red.respuestas[url] = {"data": [a]}
    assert e.grabacion({"senal": "s1"}) == {
        "video": "https://stream.mux.com/ga.m3u8",
        "duracion_segundos": 30,
        "archivos": ["a"],
    }


def test_si_quedo_en_varias_partes_salen_todas_y_en_orden():
    """Mux las entrega de la última a la primera. El enlace de siempre es la más larga: las apps abren uno."""
    url = "assets?live_stream_id=s1&limit=100"
    partes = [("c", 65, 300), ("b", 4, 200), ("a", 85, 100)]
    red = Red(
        **{
            url: {
                "data": [
                    {"id": i, "status": "ready", "duration": d, "created_at": str(c), "playback_ids": [{"id": f"g{i}"}]}
                    for i, d, c in partes
                ]
            }
        }
    )
    g = estudio.EstudioLiveKit(red).grabacion({"senal": "s1"})
    assert (g["video"], g["duracion_segundos"]) == ("https://stream.mux.com/ga.m3u8", 85)
    assert [(p["video"][-6], p["duracion_segundos"]) for p in g["partes"]] == [("a", 85), ("b", 4), ("c", 65)]
    assert sorted(g["archivos"]) == ["a", "b", "c"]


def test_sin_lo_propio_prendido_a_mux_no_se_le_pide_borrar_lo_propio():
    red = Red()
    e = estudio.EstudioLiveKit(red)
    assert e.borrar(["a1", "propia:p1"]) == ["propia:p1"]
    assert [p[1].rsplit("/", 1)[-1] for p in red.pedidos] == ["a1"]
    # Y se sabe que falta preguntar por ella.
    g = e.grabacion({"senal": "s1", "propias": ["p1"]})
    assert g == {"falta": True, "archivos": ["propia:p1"]}


def test_antes_de_salir_para_la_mezcla_que_quedo_sin_dueno():
    """La API se apagó mientras salía: la mezcla empezó y nadie la anotó."""
    red = Red(
        **{
            "live-streams": {"data": {"id": "s2", "playback_ids": [{"id": "v2"}]}},
            "s2": {"data": {"id": "s2", "stream_key": "CLAVE"}},
            "StartRoomCompositeEgress": {"egress_id": "EG_2"},
            "ListEgress": {
                "items": [
                    {"egress_id": "EG_1", "room_name": "v-1", "status": "EGRESS_ACTIVE"},
                    {"egress_id": "EG_X", "room_name": "v-otra", "status": "EGRESS_ACTIVE"},
                ]
            },
        }
    )
    datos = estudio.EstudioLiveKit(red).salir({"sala": "v-1"}, 60)
    assert datos == {"sala": "v-1", "senal": "s2", "ver": "v2", "transmision": "EG_2"}
    hechos = [(p[1].rsplit("/", 1)[-1], p[3].get("egress_id")) for p in red.pedidos]
    assert [x for x in hechos if x[0] == "StopEgress"] == [("StopEgress", "EG_1")]
    assert hechos.index(("StopEgress", "EG_1")) < hechos.index(("StartRoomCompositeEgress", None))
