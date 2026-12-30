"""Tiempo real: WebSocket y SSE entregan solo lo de las conversaciones a las que la persona pertenece AHORA."""

import json
import time
from typing import Any

import pytest
from starlette.websockets import WebSocketDisconnect

from app.modulos.social_mensajes import tiempo_real
from tests.social_mensajes.ayudas import abrir, comprador, enviar, h


@pytest.fixture(autouse=True)
def _rapido(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tiempo_real, "TICK_SEGUNDOS", 0.05)
    monkeypatch.setattr(tiempo_real, "REVISION_SEGUNDOS", 0.2)
    monkeypatch.setattr(tiempo_real, "ESPERA_AUTENTICACION_SEGUNDOS", 1.0)


def _conectar(ws: Any, token: str, despues: int | None = None) -> dict[str, Any]:
    ws.send_json({"tipo": "autenticar", "token": token, **({"despues": despues} if despues is not None else {})})
    listo = ws.receive_json()
    assert listo["tipo"] == "listo", listo
    return listo


def _nada_mas(ws: Any) -> None:
    """Después de una pausa, lo siguiente debe ser la respuesta al ping (no llegó nada antes)."""
    time.sleep(0.6)
    ws.send_json({"tipo": "ping"})
    recibido = ws.receive_json()
    while recibido == {"tipo": "latido"}:  # en un equipo cargado alcanza a llegar uno antes
        recibido = ws.receive_json()
    assert recibido == {"tipo": "pong"}


def test_sin_autenticar_se_cierra(cliente: Any, db: Any) -> None:
    with cliente.websocket_connect("/mensajes/tiempo-real") as ws:
        ws.send_json({"tipo": "hola"})
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4401
    with cliente.websocket_connect("/mensajes/tiempo-real") as ws:
        ws.send_json({"tipo": "autenticar", "token": "token-falso"})
        assert ws.receive_json()["codigo"] == "NO_AUTENTICADO"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4401


def test_websocket_entrega_lo_propio_y_nada_ajeno(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    _caro, t_caro = comprador(db, "caro.g")
    _intruso, t_intruso = comprador(db, "intruso")
    conv = abrir(cliente, t_laura, usuario_id=str(andres.id))
    otra = abrir(cliente, t_caro, usuario_id=str(laura.id))
    with (
        cliente.websocket_connect("/mensajes/tiempo-real") as ws_andres,
        cliente.websocket_connect("/mensajes/tiempo-real") as ws_intruso,
    ):
        _conectar(ws_andres, t_andres)
        _conectar(ws_intruso, t_intruso)
        enviar(cliente, t_laura, conv["id"], "Hola Andrés, mi número es 3001234567")
        enviar(cliente, t_caro, otra["id"], "Esto es solo para Laura")
        llegado = ws_andres.receive_json()
        assert llegado["tipo"] == "mensaje"
        assert llegado["mensaje"]["conversacion_id"] == conv["id"]
        assert "3001234567" not in json.dumps(llegado) and "[teléfono oculto]" in llegado["mensaje"]["texto"]
        _nada_mas(ws_andres)  # el mensaje de Caro a Laura no le llega
        _nada_mas(ws_intruso)  # al intruso no le llega nada


def test_reconectar_con_cursor_no_pierde_mensajes(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    conv = abrir(cliente, t_laura, usuario_id=str(andres.id))
    primero = enviar(cliente, t_laura, conv["id"], "uno").json()
    enviar(cliente, t_laura, conv["id"], "dos")
    enviar(cliente, t_laura, conv["id"], "tres")
    with cliente.websocket_connect("/mensajes/tiempo-real") as ws:
        _conectar(ws, t_andres, despues=primero["secuencia"])
        textos = [ws.receive_json()["mensaje"]["texto"] for _ in range(2)]
        assert textos == ["dos", "tres"]
    # El respaldo por consulta da lo mismo.
    nov = cliente.get(f"/mensajes/novedades?despues={primero['secuencia']}", headers=h(t_andres)).json()
    assert [m["texto"] for m in nov["items"]] == ["dos", "tres"]


def test_quien_sale_de_un_grupo_deja_de_recibir(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    g = cliente.post(
        "/grupos", json={"nombre": "Moteros de Medellín", "invitar": [str(andres.id)]}, headers=h(t_laura)
    ).json()
    cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(t_andres))
    with cliente.websocket_connect("/mensajes/tiempo-real") as ws:
        _conectar(ws, t_andres)
        enviar(cliente, t_laura, g["id"], "Bienvenido")
        assert ws.receive_json()["mensaje"]["texto"] == "Bienvenido"
        assert cliente.delete(f"/grupos/{g['id']}/miembros/{andres.id}", headers=h(t_laura)).status_code == 204
        time.sleep(0.6)
        enviar(cliente, t_laura, g["id"], "Esto ya no lo ve Andrés")
        _nada_mas(ws)


def test_sse_entrega_solo_lo_propio(cliente: Any, db: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tiempo_real, "DURACION_SEGUNDOS", 1.0)
    _laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    _intruso, t_intruso = comprador(db, "intruso")
    conv = abrir(cliente, t_laura, usuario_id=str(andres.id))
    enviar(cliente, t_laura, conv["id"], "Hola por SSE")
    r = cliente.get("/mensajes/eventos?despues=0", headers=h(t_andres))
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/event-stream")
    assert "event: mensaje" in r.text and "Hola por SSE" in r.text and "event: fin" in r.text
    r = cliente.get("/mensajes/eventos?despues=0", headers=h(t_intruso))
    assert "event: mensaje" not in r.text and "Hola por SSE" not in r.text
    assert cliente.get("/mensajes/eventos").status_code == 401


def test_tope_de_conexiones_en_vivo(cliente: Any, db: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tiempo_real, "MAXIMO_CONEXIONES_POR_USUARIO", 1)
    _, t_laura = comprador(db, "laura.r")
    with cliente.websocket_connect("/mensajes/tiempo-real") as ws:
        _conectar(ws, t_laura)
        r = cliente.get("/mensajes/eventos", headers=h(t_laura))
        assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADAS_CONEXIONES"
        with cliente.websocket_connect("/mensajes/tiempo-real") as otro:
            otro.send_json({"tipo": "autenticar", "token": t_laura})
            assert otro.receive_json()["codigo"] == "DEMASIADAS_CONEXIONES"
            with pytest.raises(WebSocketDisconnect) as exc:
                otro.receive_json()
            assert exc.value.code == 4429
