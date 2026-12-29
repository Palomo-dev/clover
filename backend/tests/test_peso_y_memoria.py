"""Respuestas comprimidas, textos con tope y lo que se arma una sola vez para todos."""

import gzip
import json
import threading
import time

import pytest

from app.core import compresion
from app.core.memoria import Memoria
from app.modulos.documentos import rutas as documentos
from app.modulos.rifas import rutas_publicas
from tests.fabricas import crear_rifa, crear_rifador


def _crudo(cliente, ruta, acepta="gzip, deflate, br"):
    """Los bytes tal como viajan, sin que el cliente los descomprima."""
    with cliente.stream("GET", ruta, headers={"Accept-Encoding": acepta}) as r:
        return r, b"".join(r.iter_raw())


def test_el_json_grande_viaja_comprimido_y_dice_lo_mismo(cliente, db):
    r, crudo = _crudo(cliente, "/parametros")
    assert r.headers["content-encoding"] == "gzip" and int(r.headers["content-length"]) == len(crudo)
    assert "Accept-Encoding" in r.headers["vary"]
    sin, entero = _crudo(cliente, "/parametros", "identity")
    assert "content-encoding" not in sin.headers
    assert json.loads(gzip.decompress(crudo)) == json.loads(entero)
    assert len(crudo) * 4 < len(entero)

    corto, _ = _crudo(cliente, "/salud")
    assert "content-encoding" not in corto.headers
    apagado, _ = _crudo(cliente, "/parametros", "gzip;q=0")
    assert "content-encoding" not in apagado.headers


@pytest.mark.parametrize(
    ("tipo", "estado", "partes"),
    [("text/event-stream", 200, 1), ("video/mp4", 200, 1), ("application/json", 206, 1), ("application/json", 200, 2)],
)
def test_lo_que_va_por_partes_o_no_es_texto_no_se_toca(anyio_backend_name, tipo, estado, partes):
    import anyio

    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": estado, "headers": [(b"content-type", tipo.encode())]})
        for i in range(partes):
            await send({"type": "http.response.body", "body": b"x" * 5000, "more_body": i < partes - 1})

    salieron = []

    async def enviar(m):
        salieron.append(m)

    scope = {"type": "http", "path": "/algo", "headers": [(b"accept-encoding", b"gzip")]}
    anyio.run(compresion.Comprimir(app), scope, None, enviar)
    assert all(n != b"content-encoding" for n, _ in salieron[0]["headers"])
    assert b"".join(m.get("body", b"") for m in salieron) == b"x" * 5000 * partes


def test_un_texto_enorme_se_rechaza_antes_de_revisarlo(cliente, db):
    _, token = crear_rifador(db)
    yo = {"Authorization": f"Bearer {token}"}
    inicio = time.perf_counter()
    r = cliente.patch("/rifador/perfil-publico", json={"descripcion": "a@" * 100_000}, headers=yo)
    assert r.status_code == 422, r.text
    assert time.perf_counter() - inicio < 2
    r = cliente.post("/acceso/codigos", json={"canal": "correo", "destino": "a" * 20_000})
    assert (r.status_code, r.json()["error"]["codigo"]) == (422, "TEXTO_MUY_LARGO")
    assert r.json()["error"]["detalles"] == {"campo": "destino", "maximo": 10_000}
    assert cliente.get("/rifas?q=" + "a" * 20_000).status_code == 422


def test_muchas_a_la_vez_lo_arman_una_sola_vez():
    m: Memoria[int] = Memoria(maximo=2, segundos=60)
    veces = []

    def armar():
        veces.append(1)
        time.sleep(0.05)
        return len(veces)

    salidas = []
    hilos = [threading.Thread(target=lambda: salidas.append(m.dar("lista", armar))) for _ in range(20)]
    [h.start() for h in hilos]
    [h.join() for h in hilos]
    assert salidas == [1] * 20

    def falla():
        raise ValueError

    for _ in range(2):  # un error no se guarda ni deja a nadie esperando
        with pytest.raises(ValueError):
            m.dar("otra", falla)
    m.dar("b", lambda: 5)
    m.dar("c", lambda: 6)
    assert m.dar("lista", armar) == 2  # ya había salido para dar campo


def test_la_lista_de_visitantes_sirve_unos_segundos_y_la_de_una_cuenta_nunca(cliente, db, monkeypatch):
    rifador, token = crear_rifador(db)
    crear_rifa(db, rifador, "en_venta")
    memoria: Memoria = Memoria(maximo=10, segundos=60)
    monkeypatch.setattr(rutas_publicas, "_para_visitantes", lambda: memoria)
    monkeypatch.setattr(rutas_publicas.obtener_settings(), "catalogo_segundos", 60)

    def cuantas(ruta="/rifas", **cabeceras):
        return cliente.get(ruta, headers=cabeceras).json()["total"]

    assert cuantas() == 1
    crear_rifa(db, rifador, "en_venta")
    assert cuantas() == 1  # la misma de hace un momento
    assert cuantas(Authorization=f"Bearer {token}") == 2
    assert cuantas("/rifas?orden=precio") == 2  # otros filtros, otra lista
    memoria.olvidar()
    assert cuantas() == 2


def test_el_reglamento_se_arma_una_vez_y_cambia_si_la_rifa_cambia(cliente, db, monkeypatch):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, "en_venta")
    armados = []
    real = documentos.servicio.rifadores.reglamento
    monkeypatch.setattr(documentos.servicio.rifadores, "reglamento", lambda *a: armados.append(1) or real(*a))
    documentos._publicos.olvidar()
    ruta = f"/rifas/{rifa.codigo}/reglamento.pdf"
    primero = cliente.get(ruta)
    assert primero.status_code == 200 and cliente.get(ruta).content == primero.content
    assert len(armados) == 1
    rifa.nombre_premio = "Otra moto"
    db.commit()
    assert cliente.get(ruta).content != primero.content and len(armados) == 2
