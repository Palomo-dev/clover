"""El guion que hace ganar a una cuenta para ensayar el reclamo."""

import pytest

from app.core.config import Entorno
from scripts import ensayar_ganador
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador, crear_usuario, vender


def test_hace_ganar_y_deja_el_premio_por_reclamar(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    u, token = crear_usuario(db)
    vender(db, rifa, [73], u)
    with pytest.raises(ensayar_ganador.NoSePuede, match="tres personas"):
        ensayar_ganador.ganar(db, u.correo)
    for n in ("Uno", "Dos", "Tres"):
        crear_admin(db, n, "Equipo")
    r = ensayar_ganador.ganar(db, u.correo.upper())
    assert r["rifa"] == rifa.codigo and int(r["numero"]) == 73
    premios = cliente.get("/premios", headers=cabeceras(token)).json()
    boleto = premios["items"][0]["boleto_id"] if "items" in premios else premios[0]["boleto_id"]
    reclamo = cliente.get(f"/premios/{boleto}", headers=cabeceras(token))
    assert reclamo.status_code == 200 and reclamo.json()["estado"] == "identidad_pendiente", reclamo.text
    with pytest.raises(ensayar_ganador.NoSePuede, match="Compra uno"):
        ensayar_ganador.ganar(db, u.correo)


def test_en_produccion_no_existe(db, monkeypatch):
    class Produccion:
        entorno = Entorno.PRODUCCION

    monkeypatch.setattr(ensayar_ganador, "obtener_settings", lambda: Produccion())
    with pytest.raises(ensayar_ganador.NoSePuede, match="producción"):
        ensayar_ganador.ganar(db, "x@ejemplo.com")
