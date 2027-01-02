"""Pagar con Mercado Pago sin salir de las pantallas de Clover."""

import pytest
from sqlalchemy import delete, func, select

from app.core.config import obtener_settings
from app.core.externos import OrdenRechazada
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.boletos.modelos import Boleto
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.pagos import pasarela, servicio
from app.modulos.pagos.mercadopago import PasarelaMercadoPago
from tests.proveedores import mesas
from tests.proveedores.test_wompi_adentro import _formulario, _pago, _reserva, _resultado, quien  # noqa: F401

TOKEN = "d6b0a1c2e3f4a5b6c7d8e9f0a1b2c3d4"
CASA = pasarela.Direccion("Calle 10", "43A30", "El Poblado", "Medellín", "Antioquia", "05002")
LAURA = pasarela.Pagador(
    "Laura Restrepo", "laura@ejemplo.com", "+573001234567", "cc", "1000000001", "Laura", "Restrepo", CASA
)
PSE = pasarela.Cobro(
    "PG-PRUEBA0001", 80_000, "pse", "Boletos de Clover", volver_a="https://api.clover.test/pagos/PG-PRUEBA0001/vuelta"
)
DEL_BANCO = pasarela.DatosDeCobro(banco="1007", ip="190.24.10.5")


@pytest.fixture
def mesa(esc, monkeypatch):
    m = mesas.PASARELAS["mercadopago"]
    m.limpiar()
    mesas.PASARELAS["wompi"].limpiar()
    monkeypatch.setattr(obtener_settings(), "pasarela", "mercadopago")
    monkeypatch.setattr(obtener_settings(), "url_api", "https://api.clover.test")
    servicio._RECIEN.olvidar()
    servicio._HACE_RATO.olvidar()
    yield m
    m.limpiar()
    mesas.PASARELAS["wompi"].limpiar()


def _pagar(cliente, esc, reserva, medio="tarjeta", con="mercadopago", **cobro):
    if medio == "tarjeta":
        cobro.setdefault("token", TOKEN)
    cuerpo = {"medio": medio, "cobro": {"pasarela": con, "acepta": True, **cobro}}
    return cliente.post(f"/reservas/{reserva}/pagos", json=cuerpo, headers=esc.laura.h)


# ---- Tarjeta ------------------------------------------------------------------------------------------------------


def test_el_formulario_de_la_tarjeta(cliente, esc, mesa, quien):  # noqa: F811
    hoja = _formulario(cliente, esc, _reserva(cliente, esc), "tarjeta")
    assert hoja["dentro"] and hoja["pasarela"] == "mercadopago"
    assert hoja["tarjetas_url"] == "https://api.mercadopago.com/v1/card_tokens"
    assert hoja["llave_publica"] == mesa.llaves["mercadopago_llave_publica"]
    assert hoja["terminos_url"].startswith("https://www.mercadopago.com.co/") and hoja["datos_url"]
    assert mesa.llaves["mercadopago_llave_privada"] not in str(hoja)


def test_con_tarjeta_queda_el_boleto_sin_esperar_el_aviso(cliente, db, esc, mesa, quien):  # noqa: F811
    reserva = _reserva(cliente, esc)
    r = _pagar(cliente, esc, reserva, cuotas=3)
    assert r.status_code == 201, r.text
    assert r.json()["url_pasarela"] == "" and r.json()["estado"] == "pendiente"
    pago = _pago(db, r.json()["referencia"])
    (cobro,) = mesa.cobros
    assert cobro == {
        "transaction_amount": pago.monto,
        "description": "Boletos de Clover",
        "external_reference": pago.referencia,
        "payer": {
            "email": "laura@ejemplo.com",
            "identification": {"type": "CC", "number": quien.numero_documento},
        },
        "token": TOKEN,
        "installments": 3,
        "payment_method_id": "visa",
        "binary_mode": True,
    }
    (cabeceras,) = [c for m, url, c in mesa.pedidas if m == "POST"]
    assert cabeceras["X-Idempotency-Key"] == pago.referencia and "x-test-token" not in cabeceras
    assert TOKEN not in str(pago.detalle)
    assert _resultado(cliente, esc, reserva)["tipo"] == "confirmando_pago"
    mesa.pagos[pago.referencia_pasarela]["status"] = "approved"
    assert _resultado(cliente, esc, reserva)["tipo"] == "boletos_emitidos"
    assert db.scalar(select(func.count()).select_from(Boleto).where(Boleto.reserva_id == reserva)) == 1


@pytest.mark.parametrize(("cobrado", "boletos"), [(None, 1), (79_000, 0)])
def test_si_aprueba_de_una_cuenta_lo_que_de_verdad_cobro(cliente, db, esc, mesa, quien, cobrado, boletos):  # noqa: F811
    mesa.al_cobrar = lambda c: mesa._responde(
        201, mesa._anotar(c["external_reference"], "approved", cobrado or c["transaction_amount"])
    )
    reserva = _reserva(cliente, esc)
    pago = _pago(db, _pagar(cliente, esc, reserva).json()["referencia"])
    assert db.scalar(select(func.count()).select_from(Boleto).where(Boleto.reserva_id == reserva)) == boletos
    assert pago.estado == ("aprobado" if boletos else "por_devolver")


@pytest.mark.parametrize(
    ("primeros", "marca", "cuotas", "emisor"),
    [("401354", "visa", 6, None), ("400912", "debvisa", 1, None), ("590712", "codensa", 6, 205)],
)
def test_la_marca_sale_del_codigo(mesa, primeros, marca, cuotas, emisor):
    mesa.primeros = primeros
    cobro = pasarela.Cobro("PG-1", 80_000, "tarjeta", "Boletos")
    PasarelaMercadoPago().cobrar(cobro, pasarela.DatosDeCobro(token=TOKEN, cuotas=6), LAURA)
    (hecho,) = mesa.cobros
    assert (hecho["payment_method_id"], hecho["installments"], hecho.get("issuer_id")) == (marca, cuotas, emisor)


@pytest.mark.parametrize("primeros", ["999999", "", "4", "dos"])
def test_si_la_marca_no_es_clara_no_se_adivina(mesa, primeros):
    mesa.primeros = primeros
    if primeros == "dos":  # dos marcas dicen que es suya
        mesa.primeros = "401354"
        mesa.medios.append(mesa._tarjeta("otra", "debit_card", "^40", None))
    with pytest.raises(OrdenRechazada):
        PasarelaMercadoPago().cobrar(
            pasarela.Cobro("PG-1", 80_000, "tarjeta", "Boletos"), pasarela.DatosDeCobro(token=TOKEN), LAURA
        )
    assert not mesa.cobros


def test_rechazada_se_puede_intentar_de_nuevo(cliente, db, esc, mesa, quien):  # noqa: F811
    mesa.al_cobrar = lambda c: mesa._responde(201, mesa._anotar(c["external_reference"], "rejected", 80_000))
    reserva = _reserva(cliente, esc)
    pago = _pago(db, _pagar(cliente, esc, reserva).json()["referencia"])
    assert pago.estado == "rechazado" and pago.motivo == "El banco no aprobó el pago."
    assert _resultado(cliente, esc, reserva)["tipo"] == "pago_fallido"
    mesa.al_cobrar = None
    assert _pagar(cliente, esc, reserva).status_code == 201


def test_si_no_acepta_los_datos_el_siguiente_intento_va_a_la_otra(cliente, db, esc, mesa, quien, monkeypatch):  # noqa: F811
    monkeypatch.setattr(obtener_settings(), "pasarela", "mercadopago:99,wompi:1")
    mesa.al_cobrar = lambda _: Respuesta(400, b"{}")
    reserva = _reserva(cliente, esc)
    r = _pagar(cliente, esc, reserva)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_NO_ABIERTO"
    assert _formulario(cliente, esc, reserva, "tarjeta")["pasarela"] == "wompi"


@pytest.mark.parametrize("estado", [None, 500, 424, 429])
def test_si_no_se_sabe_si_cobro_no_deja_pagar_otra_vez(cliente, db, esc, mesa, quien, estado):  # noqa: F811
    """Cobró pero su respuesta no llegó: se encuentra por nuestra referencia."""

    def cobra_y_se_corta(cuerpo):
        mesa.al_cobrar = None
        mesa._cobrar(cuerpo)
        if estado is None:
            raise TimeoutError
        return Respuesta(estado, b"{}")

    mesa.al_cobrar = cobra_y_se_corta
    reserva = _reserva(cliente, esc)
    r = _pagar(cliente, esc, reserva)
    assert r.status_code == 201 and r.json()["estado"] == "pendiente"
    otra = _pagar(cliente, esc, reserva)
    assert otra.status_code == 409 and otra.json()["error"]["codigo"] == "PAGO_EN_CURSO"
    next(iter(mesa.pagos.values()))["status"] = "approved"
    assert _resultado(cliente, esc, reserva)["tipo"] == "boletos_emitidos"
    assert len(mesa.pagos) == 1


# ---- PSE ----------------------------------------------------------------------------------------------------------


def test_pse_lleva_lo_que_mercado_pago_pide(mesa):
    hoja = PasarelaMercadoPago().formulario("pse", LAURA)
    assert [b["nombre"] for b in hoja.bancos] == ["Banco AV Villas", "Banco Agrario", "Bancolombia"]
    assert hoja.llave_publica is None and hoja.tarjetas_url is None
    dice = PasarelaMercadoPago().cobrar(PSE, DEL_BANCO, LAURA)
    assert (dice.resultado, dice.url) == ("pendiente", "https://banco.test/aprobar")
    (cobro,) = mesa.cobros
    assert cobro == {
        "transaction_amount": 80_000,
        "description": "Boletos de Clover",
        "external_reference": "PG-PRUEBA0001",
        "payment_method_id": "pse",
        "transaction_details": {"financial_institution": "1007"},
        "additional_info": {"ip_address": "190.24.10.5"},
        "callback_url": PSE.volver_a,
        "notification_url": "https://api.clover.test/pasarela/notificaciones?source_news=webhooks",
        "payer": {
            "email": "laura@ejemplo.com",
            "identification": {"type": "CC", "number": "1000000001"},
            "entity_type": "individual",
            "first_name": "Laura",
            "last_name": "Restrepo",
            "phone": {"area_code": "300", "number": "1234567"},
            "address": {
                "zip_code": "05002",
                "street_name": "Calle 10",
                "street_number": "43A30",
                "neighborhood": "El Poblado",
                "city": "Medellín",
                "federal_unit": "Antioquia",
            },
        },
    }
    assert mesa.pedidas[-1][2]["x-test-token"] == "true"  # así se piden los de prueba


@pytest.mark.parametrize(
    "cambio",
    [{"ip": None}, {"ip": "testclient"}, {"persona": "juridica"}],
)
def test_pse_sin_lo_que_falta_no_se_pide(mesa, cambio):
    datos = pasarela.DatosDeCobro(**{"banco": "1007", "ip": "190.24.10.5", **cambio})
    with pytest.raises(OrdenRechazada):
        PasarelaMercadoPago().cobrar(PSE, datos, LAURA)
    assert not mesa.cobros


@pytest.mark.parametrize(
    "cambio",
    [
        {"direccion": None},
        {"direccion": pasarela.Direccion("Calle 10", "43A30", "", "Medellín", "Antioquia", "05002")},
        {"direccion": pasarela.Direccion("Calle 10", "43A30", "El Poblado", "Medellín", "Antioquia", "")},
        {"direccion": pasarela.Direccion("Avenida El Poblado Sur", "43A30", "Lalinde", "Medellín", "A", "05002")},
        {"celular": None},
        {"apellidos": ""},
        {"tipo_documento": "pasaporte"},
        {"correo": None},
    ],
)
def test_pse_sin_los_datos_del_registro_no_se_cobra_aqui(mesa, cambio):
    from dataclasses import replace

    sin = replace(LAURA, **cambio)
    assert PasarelaMercadoPago().formulario("pse", sin) is None
    with pytest.raises(OrdenRechazada):
        PasarelaMercadoPago().cobrar(PSE, DEL_BANCO, sin)
    assert not mesa.cobros


def test_la_ip_de_quien_paga_llega_hasta_el_cobro(cliente, esc, mesa, quien, monkeypatch):  # noqa: F811
    vistos = []
    monkeypatch.setattr(servicio, "_pagador", lambda *_: LAURA)
    monkeypatch.setattr(cliente._transport, "client", ("190.24.10.5", 5000))
    monkeypatch.setattr(mesa, "al_cobrar", lambda c: vistos.append(c) or Respuesta(400, b"{}"))
    _pagar(cliente, esc, _reserva(cliente, esc), "pse", banco="1007")
    assert vistos[0]["additional_info"] == {"ip_address": "190.24.10.5"}


# ---- El reparto prefiere a quien puede cobrar aquí ----------------------------------------------------------------


def test_si_a_la_que_le_toco_le_faltan_datos_cobra_la_otra(cliente, db, esc, mesa, quien, monkeypatch):  # noqa: F811
    """El registro no tiene barrio ni código postal: con Mercado Pago tocaría salir a su página, con Wompi no."""
    monkeypatch.setattr(obtener_settings(), "pasarela", "mercadopago:99,wompi:1")
    reserva = _reserva(cliente, esc)
    hoja = _formulario(cliente, esc, reserva, "pse")
    assert hoja["dentro"] and hoja["pasarela"] == "wompi"
    assert _pagar(cliente, esc, reserva, "pse", con="wompi", banco="1007").status_code == 201
    assert mesas.PASARELAS["wompi"].cobros and not mesa.cobros


def test_si_ninguna_puede_se_paga_en_la_pagina(cliente, db, esc, mesa, quien, monkeypatch):  # noqa: F811
    monkeypatch.setattr(obtener_settings(), "pasarela", "mercadopago:3,wompi:1")
    db.execute(delete(DatosJugador).where(DatosJugador.usuario_id == quien.id))
    quien.correo = None
    db.commit()
    assert _formulario(cliente, esc, _reserva(cliente, esc), "pse")["dentro"] is False


def test_si_una_no_responde_cobra_la_otra(cliente, esc, mesa, quien, monkeypatch):  # noqa: F811
    monkeypatch.setattr(obtener_settings(), "pasarela", "mercadopago:1,wompi:99")
    mesas.PASARELAS["wompi"].sin_comercio = True
    assert _formulario(cliente, esc, _reserva(cliente, esc), "tarjeta")["pasarela"] == "mercadopago"
