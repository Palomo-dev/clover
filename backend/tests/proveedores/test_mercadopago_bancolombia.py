"""Pagar con Bancolombia, por el botón de Mercado Pago: la persona aprueba en la página del banco y vuelve."""

from dataclasses import replace

import pytest
from sqlalchemy import func, select

from app.core.config import obtener_settings
from app.core.externos import OrdenRechazada
from app.modulos.boletos.modelos import Boleto
from app.modulos.pagos import pasarela
from app.modulos.pagos.mercadopago import PasarelaMercadoPago
from tests.breb.ayudas import poner
from tests.proveedores.test_mercadopago_adentro import LAURA, PSE, _pagar, mesa  # noqa: F401
from tests.proveedores.test_wompi_adentro import _formulario, _pago, _reserva, quien  # noqa: F401

COBRO = replace(PSE, medio="bancolombia")
NADA = pasarela.DatosDeCobro()


@pytest.fixture
def activo(db):
    poner(db, "bancolombia_activo", "true")


def test_lo_que_se_le_pide(mesa):  # noqa: F811
    dice = PasarelaMercadoPago().cobrar(COBRO, NADA, LAURA)
    assert (dice.resultado, dice.url) == ("pendiente", "https://bancolombia.test/aprobar")
    (cobro,) = mesa.cobros
    assert cobro["payment_method_id"] == "boton_bancolombia" and cobro["transaction_amount"] == 80_000
    assert cobro["point_of_interaction"] == {"type": "CHECKOUT"} and cobro["callback_url"] == COBRO.volver_a
    assert cobro["notification_url"] == "https://api.clover.test/pasarela/notificaciones?source_news=webhooks"


@pytest.mark.parametrize("cambio", [{"monto": 999}, {"monto": 30_000_001}, {"volver_a": None}])
def test_lo_que_no_recibe_no_se_le_pide(mesa, cambio):  # noqa: F811
    with pytest.raises(OrdenRechazada):
        PasarelaMercadoPago().cobrar(replace(COBRO, **cambio), NADA, LAURA)
    assert not mesa.cobros


@pytest.mark.parametrize("monto", [1_000, 30_000_000])
def test_los_dos_extremos_si(mesa, monto):  # noqa: F811
    assert PasarelaMercadoPago().cobrar(replace(COBRO, monto=monto), NADA, LAURA).url


def test_sin_direccion_segura_a_donde_volver_no_hay_formulario(mesa, monkeypatch):  # noqa: F811
    assert PasarelaMercadoPago().formulario("bancolombia", LAURA)
    monkeypatch.setattr(obtener_settings(), "url_api", "http://192.168.1.5:8000")
    assert PasarelaMercadoPago().formulario("bancolombia", LAURA) is None


def test_de_la_compra_al_boleto(cliente, db, esc, mesa, quien, activo):  # noqa: F811
    reserva = _reserva(cliente, esc)
    medios = cliente.get(f"/reservas/{reserva}", headers=esc.laura.h).json()["medios_pago"]
    assert "bancolombia" in [m["clave"] for m in medios]
    assert _formulario(cliente, esc, reserva, "bancolombia")["dentro"]
    r = _pagar(cliente, esc, reserva, medio="bancolombia")
    assert r.status_code == 201 and r.json()["url_pasarela"] == "https://bancolombia.test/aprobar", r.text
    pago = _pago(db, r.json()["referencia"])
    assert pago.estado == "pendiente" and pago.medio == "bancolombia"
    aviso, cabeceras = mesa.aviso("", pago, "aprobado")
    assert cliente.post("/pasarela/notificaciones", content=aviso, headers=cabeceras).status_code == 200
    assert _pago(db, pago.referencia).estado == "aprobado"
    assert db.scalar(select(func.count()).select_from(Boleto).where(Boleto.pago_id == pago.id)) == 1


def test_apagado_no_se_cobra(cliente, db, esc, mesa, quien):  # noqa: F811
    reserva = _reserva(cliente, esc)
    medios = cliente.get(f"/reservas/{reserva}", headers=esc.laura.h).json()["medios_pago"]
    assert "bancolombia" not in [m["clave"] for m in medios]
    assert _pagar(cliente, esc, reserva, medio="bancolombia").status_code in (409, 422)
    assert not mesa.cobros
