"""Quién cobra cada medio, la llave de destino y los tiempos."""

import io

import pytest
from sqlalchemy import select

from app.core.config import obtener_settings
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.breb.modelos import BrebLlave
from app.modulos.pagos import pasarela
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.wompi import PasarelaWompi
from tests.breb.ayudas import LLAVE, aprobar, correo, pedir, persona, poner, reservar, rifa_en_venta

URL = "/admin/finanzas/breb/ajustes"
NUEVA = {"llave": "@CLOVERNUEVA", "titular": "Clover", "banco": "ejemplo", "motivo_codigo": "cambio_de_banco"}


@pytest.fixture
def dos(monkeypatch):
    """Mercado Pago y Wompi conectadas, tres a uno."""
    monkeypatch.setenv("CLOVER_PASARELA", "mercadopago:3,wompi:1")
    obtener_settings.cache_clear()
    yield
    monkeypatch.undo()
    obtener_settings.cache_clear()


def _reparto(r) -> dict[str, dict[str, int]]:
    return {x["medio"]: {p["pasarela"]: p["porcentaje"] for p in x["partes"]} for x in r["reparto"]}


def test_sin_tocar_nada_manda_la_configuracion(cliente, db, listo, dos):
    r = cliente.get(URL, headers=listo.eq.camila.h).json()
    assert _reparto(r)["pse"] == {"mercadopago": 75, "wompi": 25}
    assert _reparto(r)["bancolombia"] == {"mercadopago": 100}
    assert all(x["de_la_configuracion"] for x in r["reparto"])
    assert r["llave"]["llave"] == LLAVE and r["se_ofrece"] and r["falta"] == []
    assert (r["espera_minutos"], r["gracia_minutos"]) == (15, 20)


def test_cambiar_el_reparto_de_un_medio(cliente, db, listo, dos, monkeypatch):
    h = listo.eq.camila.h
    r = cliente.put(URL, json={"reparto": {"pse": {"mercadopago": 0, "wompi": 100}}}, headers=h)
    assert r.status_code == 200, r.text
    assert _reparto(r.json())["pse"] == {"mercadopago": 0, "wompi": 100}
    assert _reparto(r.json())["tarjeta"] == {"mercadopago": 75, "wompi": 25}
    db.expire_all()
    monkeypatch.setattr(PasarelaWompi, "exigir_listo", lambda self: None)
    turnos = {next(pasarela.en_turno("pse", reparto=pagos.reparto_de(db, "pse"))).nombre for _ in range(30)}
    assert turnos == {"wompi"}
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.entidad_id == "pagos_reparto"))
    assert evento.datos["ahora"] == {"pse": {"mercadopago": 0, "wompi": 100}}
    r = cliente.put(URL, json={"reparto": {"pse": None}}, headers=h).json()
    assert _reparto(r)["pse"] == {"mercadopago": 75, "wompi": 25}


@pytest.mark.parametrize(
    "partes",
    [
        {"pse": {"mercadopago": 50, "wompi": 40}},
        {"pse": {"mercadopago": 150, "wompi": -50}},
        {"bancolombia": {"wompi": 100}},
        {"pse": {"inventada": 100}},
        {"efectivo": {"wompi": 100}},
    ],
)
def test_repartos_que_no_sirven(cliente, db, listo, dos, partes):
    r = cliente.put(URL, json={"reparto": partes}, headers=listo.eq.camila.h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "REPARTO_INVALIDO"


def test_los_tiempos_valen_para_los_pagos_nuevos(cliente, db, listo):
    h = listo.eq.camila.h
    assert cliente.put(URL, json={"espera_minutos": 1}, headers=h).status_code == 422
    assert cliente.put(URL, json={"espera_minutos": 10, "gracia_minutos": 5}, headers=h).status_code == 200
    c = pedir(cliente, db)
    assert 590 <= c.transferencia["segundos_restantes"] <= 600
    r = cliente.post(f"/pagos/{c.referencia}/transferencia/aviso", headers=c.persona.h).json()
    assert 890 <= r["segundos_restantes"] <= 900


def test_apagarla_no_bota_lo_que_ya_se_espera(cliente, db, listo):
    c = pedir(cliente, db)
    assert cliente.put(URL, json={"llave_activa": False}, headers=listo.eq.camila.h).json()["se_ofrece"] is False
    quien = persona(db)
    reserva = reservar(cliente, c.rifa, quien, [9])
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "bre_b"}, headers=quien.h)
    assert r.status_code == 409
    [t] = listo.caja.leer(db, correo(c.valor))
    assert t.estado == "confirmada"


def test_no_se_prende_si_falta_algo(cliente, db, listo):
    poner(db, "breb_activo", "false")
    listo.correo.estado = "desconectado"
    db.commit()
    r = cliente.put(URL, json={"llave_activa": True}, headers=listo.eq.camila.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "BREB_SIN_LISTO"
    assert len(r.json()["error"]["detalles"]["falta"]) == 1


def test_cambiar_la_llave_pide_otra_persona(cliente, db, listo):
    c = pedir(cliente, db)
    camila, sofia = listo.eq.camila, listo.eq.sofia
    r = cliente.post("/admin/finanzas/breb/llave", json=NUEVA, headers=camila.h)
    assert r.status_code == 201, r.text
    assert cliente.post("/admin/finanzas/breb/llave", json=NUEVA, headers=sofia.h).status_code == 409
    v = cliente.get(URL, headers=sofia.h).json()
    assert v["llave"]["llave"] == LLAVE and v["cambio_de_llave"]["datos"]["llave"] == "@CLOVERNUEVA"
    assert aprobar(cliente, r.json()["id"], camila).status_code in (403, 409)
    assert aprobar(cliente, r.json()["id"], sofia).status_code == 200
    v = cliente.get(URL, headers=sofia.h).json()
    assert v["llave"]["llave"] == "@CLOVERNUEVA" and not v["se_ofrece"]  # falta un correo que avise de la nueva
    # Lo que se esperaba en la anterior se confirma igual.
    [t] = listo.caja.leer(db, correo(c.valor))
    assert t.estado == "confirmada"
    db.expire_all()
    assert sorted(db.scalars(select(BrebLlave.estado))) == ["activa", "retirada"]


def test_la_llave_solo_por_aprobacion(cliente, db, listo):
    for cambio in ({"llave": "x"}, {"titular": " "}, {"banco": "bancolombia"}, {"cuenta_final": "12"}, {"qr": "no"}):
        r = cliente.post("/admin/finanzas/breb/llave", json=NUEVA | cambio, headers=listo.eq.camila.h)
        assert r.status_code == 422, (cambio, r.text)


def test_el_qr_es_el_del_banco(cliente, db, listo):
    import zxingcpp
    from PIL import Image

    traia = "0002010102115000CLOVERNUEVA6304ABCD"
    barras = zxingcpp.create_barcode(traia, zxingcpp.BarcodeFormat.QRCode)
    imagen = Image.fromarray(zxingcpp.write_barcode_to_image(barras, scale=6))
    salida = io.BytesIO()
    imagen.convert("RGB").save(salida, "PNG")
    url, h = "/admin/finanzas/breb/llave/qr", listo.eq.camila.h
    r = cliente.post(url, files={"archivo": ("qr.png", salida.getvalue())}, headers=h)
    assert r.status_code == 200 and r.json() == {"qr": traia}, r.text
    datos = cliente.post("/admin/finanzas/breb/llave", json=NUEVA | {"qr": traia}, headers=h).json()["datos"]
    assert datos["qr"] == traia and datos["qr_nombra_la_llave"] is True
    blanco = io.BytesIO()
    Image.new("RGB", (300, 300), "white").save(blanco, "PNG")
    assert cliente.post(url, files={"archivo": ("a.png", blanco.getvalue())}, headers=h).status_code == 422
    assert cliente.post(url, files={"archivo": ("a.png", b"nada")}, headers=h).status_code == 422


def test_bancolombia_necesita_quien_la_cobre(cliente, db, listo, dos):
    quien = persona(db)
    reserva = reservar(cliente, rifa_en_venta(db), quien, [1])

    def medios():
        return [m["clave"] for m in cliente.get(f"/reservas/{reserva}", headers=quien.h).json()["medios_pago"]]

    assert "bancolombia" not in medios()
    r = cliente.put(URL, json={"bancolombia_activo": True}, headers=listo.eq.camila.h)
    assert r.status_code == 200, r.text
    assert medios() == ["nequi", "bre_b", "bancolombia", "daviplata", "pse", "tarjeta"]


def test_sin_mercado_pago_no_se_prende_bancolombia(cliente, db, listo, monkeypatch):
    monkeypatch.setenv("CLOVER_PASARELA", "wompi")
    obtener_settings.cache_clear()
    r = cliente.put(URL, json={"bancolombia_activo": True}, headers=listo.eq.camila.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MEDIO_SIN_PASARELA"
