"""La sesión de las webs en una cookie que la página no puede leer (`X-Clover-App`)."""

from typing import Any

import pytest

from app.core.config import Entorno, obtener_settings
from tests.fabricas import ultimo_codigo

WEB = "http://localhost:3000"
CORREO = "ana.cookie@ejemplo.com"
APP = {"X-Clover-App": "compradores"}


def _ingresar(cliente: Any, **cabeceras: str) -> Any:
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": CORREO}).status_code == 201
    cuerpo = {"canal": "correo", "destino": CORREO, "codigo": ultimo_codigo(cliente, CORREO), "app": "compradores"}
    r = cliente.post("/acceso/sesiones", json=cuerpo, headers=cabeceras)
    assert r.status_code == 201, r.text
    return r


def test_la_web_entra_y_sale_sin_ver_el_token(cliente, db) -> None:
    r = _ingresar(cliente, Origin=WEB, **APP)
    assert r.json()["token"] == ""
    puesta = r.headers["set-cookie"]
    assert puesta.startswith("clover_comprador=") and "HttpOnly" in puesta and "SameSite=lax" in puesta
    assert "Domain" not in puesta and "Secure" not in puesta  # por http, en el computador
    assert r.headers["access-control-allow-credentials"] == "true"

    assert cliente.get("/usuarios/yo", headers=APP).json()["correo"] == CORREO
    # La cookie sola no sirve, ni con la cabecera de la otra web: así ninguna otra página actúa por la persona.
    assert cliente.get("/usuarios/yo").status_code == 401
    assert cliente.get("/usuarios/yo", headers={"X-Clover-App": "rifadores"}).status_code == 401
    assert cliente.get("/usuarios/yo", headers={"X-Clover-App": "otra"}).status_code == 401

    vieja = cliente.cookies["clover_comprador"]
    r = cliente.delete("/acceso/sesiones/actual", headers=APP)
    assert r.status_code == 204 and "clover_comprador" not in cliente.cookies
    cliente.cookies.set("clover_comprador", vieja)
    assert cliente.get("/usuarios/yo", headers=APP).status_code == 401  # también se cerró en el servidor


def test_en_internet_la_cookie_solo_viaja_con_https(cliente, db, monkeypatch) -> None:
    puesta = _ingresar(cliente, Origin="https://ejemplo.com", **APP).headers["set-cookie"]
    assert puesta.startswith("__Host-clover_comprador=") and "Secure" in puesta and "Path=/" in puesta
    token = puesta.split("=", 1)[1].split(";")[0]
    assert cliente.get("/usuarios/yo", headers={**APP, "Cookie": f"__Host-clover_comprador={token}"}).status_code == 200
    # En producción no se acepta la de http: cualquiera en la misma red podría ponerla.
    monkeypatch.setattr(obtener_settings(), "entorno", Entorno.PRODUCCION)
    cliente.cookies.clear()
    assert cliente.get("/usuarios/yo", headers={**APP, "Cookie": f"clover_comprador={token}"}).status_code == 401


def test_las_apps_siguen_igual(cliente, db) -> None:
    r = _ingresar(cliente)
    assert r.json()["token"] and "set-cookie" not in r.headers
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    assert cliente.get("/usuarios/yo", headers=h).status_code == 200
    # Si llegan las dos cosas, manda la que la app puso a propósito.
    assert cliente.get("/usuarios/yo", headers={**h, **APP, "Cookie": "clover_comprador=x"}).status_code == 200


@pytest.mark.parametrize(("origen", "deja"), [(WEB, True), ("https://otra-pagina.com", False)])
def test_solo_las_webs_de_clover_pueden_mandar_la_cabecera(cliente, origen: str, deja: bool) -> None:
    pregunta = {
        "Origin": origen,
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "x-clover-app",
    }
    r = cliente.options("/usuarios/yo", headers=pregunta)
    assert (r.headers.get("access-control-allow-origin") == origen) is deja
