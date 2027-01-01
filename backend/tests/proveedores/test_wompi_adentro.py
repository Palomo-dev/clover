"""Pagar con Wompi sin salir de las pantallas de Clover."""

from datetime import date, timedelta

import pytest
from sqlalchemy import delete, func, select

from app.core.config import obtener_settings
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.boletos.modelos import Boleto
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.pagos import servicio, wompi
from app.modulos.pagos.modelos import Pago
from tests.fabricas import registrar_jugador
from tests.proveedores import mesas

TOKEN = "tok_test_12345_aBcD"


@pytest.fixture
def mesa(esc, monkeypatch):
    m = mesas.PASARELAS["wompi"]
    m.limpiar()
    monkeypatch.setattr(obtener_settings(), "pasarela", "wompi")
    monkeypatch.setattr(obtener_settings(), "url_api", "https://api.clover.test")
    servicio._RECIEN.olvidar()
    servicio._HACE_RATO.olvidar()
    yield m
    m.limpiar()


@pytest.fixture
def quien(db, esc):
    """Laura, con lo que Wompi pide para cobrarle."""
    from app.modulos.acceso.modelos import Usuario

    u = db.scalar(select(Usuario).where(Usuario.id == esc.laura.u.id))
    u.correo, u.celular, u.tipo_documento = "laura@ejemplo.com", "+573001234567", "cc"
    db.commit()
    return u


def _reserva(cliente, esc, numero=500) -> str:
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [numero]}, headers=esc.laura.h)
    return r.json()["id"]


def _pagar(cliente, esc, reserva, medio="tarjeta", **cobro):
    if medio == "tarjeta":
        cobro.setdefault("token", TOKEN)
    cuerpo = {"medio": medio, "cobro": {"pasarela": "wompi", "acepta": True, **cobro}}
    return cliente.post(f"/reservas/{reserva}/pagos", json=cuerpo, headers=esc.laura.h)


def _resultado(cliente, esc, reserva):
    servicio._RECIEN.olvidar()
    servicio._HACE_RATO.olvidar()
    return cliente.get(f"/reservas/{reserva}/resultado", headers=esc.laura.h).json()


def _formulario(cliente, esc, reserva, medio):
    r = cliente.get(f"/reservas/{reserva}/pagos/formulario", params={"medio": medio}, headers=esc.laura.h)
    assert r.status_code == 200, r.text
    return r.json()


def _pago(db, referencia) -> Pago:
    db.expire_all()
    return db.scalar(select(Pago).where(Pago.referencia == referencia))


def test_el_formulario_trae_lo_que_pide_cada_medio(cliente, esc, mesa, quien):
    reserva = _reserva(cliente, esc)
    tarjeta = _formulario(cliente, esc, reserva, "tarjeta")
    assert tarjeta["dentro"] and tarjeta["pasarela"] == "wompi"
    assert tarjeta["tarjetas_url"] == "https://sandbox.wompi.co/v1/tokens/cards"
    assert tarjeta["llave_publica"] == mesa.llaves["wompi_llave_publica"]
    assert tarjeta["terminos_url"].endswith("terminos.pdf") and tarjeta["datos_url"].endswith("datos.pdf")
    pse = _formulario(cliente, esc, reserva, "pse")
    assert pse["bancos"] == [{"codigo": "1007", "nombre": "BANCOLOMBIA"}] and pse["llave_publica"] is None
    nequi = _formulario(cliente, esc, reserva, "nequi")
    assert nequi["dentro"] and nequi["tarjetas_url"] is None and nequi["bancos"] == []


@pytest.mark.parametrize(
    ("campo", "valor", "medio", "dentro"),
    [
        ("correo", None, "nequi", False),
        ("tipo_documento", "ce", "pse", False),
        ("tipo_documento", "ce", "tarjeta", True),
        ("celular", None, "pse", False),
    ],
)
def test_sin_lo_que_wompi_pide_se_paga_en_su_pagina(cliente, db, esc, mesa, quien, campo, valor, medio, dentro):
    db.execute(delete(DatosJugador).where(DatosJugador.usuario_id == quien.id))  # solo lo de la cuenta
    setattr(quien, campo, valor)
    db.commit()
    assert _formulario(cliente, esc, _reserva(cliente, esc), medio)["dentro"] is dentro


@pytest.mark.parametrize("medio", ["nequi", "pse"])
def test_lo_que_falta_en_la_cuenta_sale_del_registro(cliente, db, esc, mesa, quien, medio):
    """Entró con el celular o con el correo: el otro dato lo puso al registrarse para comprar."""
    db.execute(delete(DatosJugador).where(DatosJugador.usuario_id == quien.id))
    registrar_jugador(db, quien, correo="la.del.registro@ejemplo.com", celular="+573009998877")
    quien.correo = quien.celular = None
    db.commit()
    reserva = _reserva(cliente, esc)
    assert _formulario(cliente, esc, reserva, medio)["dentro"]
    datos = {"celular": "3991111111"} if medio == "nequi" else {"banco": "1007"}
    r = _pagar(cliente, esc, reserva, medio, **datos)
    assert r.status_code == 201, r.text
    assert mesa.cobros[0]["customer_email"] == "la.del.registro@ejemplo.com"
    if medio == "pse":
        assert mesa.cobros[0]["customer_data"]["phone_number"] == "573009998877"


def test_daviplata_sin_cedula_se_paga_en_la_pagina_de_wompi(cliente, db, esc, mesa, quien):
    datos = db.get(DatosJugador, quien.id)
    quien.tipo_documento = datos.tipo_documento = "ce"
    datos.vencimiento_documento = date(2040, 1, 1)
    db.commit()
    reserva = _reserva(cliente, esc)
    assert "daviplata" in cliente.get("/parametros").json()["medios_que_se_cobran"]
    assert not _formulario(cliente, esc, reserva, "daviplata")["dentro"]
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "daviplata"}, headers=esc.laura.h)
    assert r.status_code == 201, r.text
    assert r.json()["url_pasarela"].startswith("https://checkout.wompi.co/p/?")


def test_si_wompi_no_da_el_formulario_queda_su_pagina(cliente, esc, mesa, quien):
    mesa.sin_comercio = True
    assert _formulario(cliente, esc, _reserva(cliente, esc), "tarjeta") == {
        "dentro": False, "pasarela": None, "terminos_url": None, "datos_url": None, "llave_publica": None,
        "tarjetas_url": None, "bancos": [], "documento": None,
    }  # fmt: skip


def test_el_formulario_de_otra_persona_no_se_ve(cliente, esc, mesa, quien):
    reserva = _reserva(cliente, esc)
    r = cliente.get(f"/reservas/{reserva}/pagos/formulario", params={"medio": "nequi"}, headers=esc.rifador.h)
    assert r.status_code == 404


def test_con_tarjeta_queda_el_boleto_sin_esperar_el_aviso(cliente, db, esc, mesa, quien):
    reserva = _reserva(cliente, esc)
    r = _pagar(cliente, esc, reserva, cuotas=3)
    assert r.status_code == 201, r.text
    assert r.json()["url_pasarela"] == "" and r.json()["estado"] == "pendiente"
    (cobro,) = mesa.cobros
    pago = _pago(db, r.json()["referencia"])
    centavos = pago.monto * 100
    assert cobro["payment_method"] == {"type": "CARD", "token": TOKEN, "installments": 3}
    assert cobro["customer_email"] == "laura@ejemplo.com" and cobro["amount_in_cents"] == centavos
    assert cobro["signature"] == wompi.firma_integridad(
        pago.referencia, centavos, "COP", mesa.llaves["wompi_secreto_integridad"]
    )
    assert TOKEN not in str(pago.detalle) and pago.detalle["acepto_terminos_en"]
    assert _resultado(cliente, esc, reserva)["tipo"] == "confirmando_pago"
    mesa.transacciones[pago.referencia_pasarela]["status"] = "APPROVED"
    assert _resultado(cliente, esc, reserva)["tipo"] == "boletos_emitidos"
    assert len(db.scalars(select(Boleto).where(Boleto.reserva_id == reserva)).all()) == 1


def test_el_aviso_y_la_pregunta_no_emiten_dos_veces(cliente, db, esc, mesa, quien):
    reserva = _reserva(cliente, esc)
    pago = _pago(db, _pagar(cliente, esc, reserva).json()["referencia"])
    mesa.transacciones[pago.referencia_pasarela]["status"] = "APPROVED"
    cuerpo, cabeceras = mesa.firmado(mesa.transacciones[pago.referencia_pasarela])
    assert cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cabeceras).status_code == 200
    assert _resultado(cliente, esc, reserva)["tipo"] == "boletos_emitidos"
    assert len(db.scalars(select(Boleto).where(Boleto.reserva_id == reserva)).all()) == 1


def test_cada_cobro_lleva_una_aceptacion_nueva(cliente, db, esc, mesa, quien):
    reserva = _reserva(cliente, esc)
    _formulario(cliente, esc, reserva, "tarjeta")
    for _ in range(2):
        pago = _pago(db, _pagar(cliente, esc, reserva).json()["referencia"])
        mesa.transacciones[pago.referencia_pasarela]["status"] = "DECLINED"
        assert _resultado(cliente, esc, reserva)["tipo"] == "pago_fallido"
    assert len({c["acceptance_token"] for c in mesa.cobros}) == 2
    assert len({c["accept_personal_auth"] for c in mesa.cobros}) == 2


def test_nequi_va_al_celular_que_escribio(cliente, esc, mesa, quien):
    assert _pagar(cliente, esc, _reserva(cliente, esc), "nequi", celular="3111234567").status_code == 201
    assert mesa.cobros[0]["payment_method"] == {"type": "NEQUI", "phone_number": "3111234567"}


def test_pse_entrega_la_pagina_del_banco(cliente, db, esc, mesa, quien):
    reserva = _reserva(cliente, esc)
    pago = _pago(db, _pagar(cliente, esc, reserva, "pse", banco="1007").json()["referencia"])
    cobro = mesa.cobros[0]
    assert cobro["payment_method"]["financial_institution_code"] == "1007"
    assert cobro["payment_method"]["user_legal_id"] == quien.numero_documento
    assert cobro["redirect_url"] == f"https://api.clover.test/pagos/{pago.referencia}/vuelta"
    assert _resultado(cliente, esc, reserva)["url_banco"] is None
    extra = mesa.transacciones[pago.referencia_pasarela]["payment_method"]["extra"]
    extra["async_payment_url"] = "https://banco.test/aprobar"
    assert _resultado(cliente, esc, reserva)["url_banco"] == "https://banco.test/aprobar"


@pytest.mark.parametrize(
    ("medio", "cobro", "texto"),
    [
        ("tarjeta", {"token": "4242424242424242"}, "Revisa los datos de tu tarjeta."),
        ("nequi", {}, "Escribe el celular de tu Nequi."),
        ("pse", {}, "Elige tu banco."),
    ],
)
def test_lo_que_falta_se_dice_antes_de_crear_el_pago(cliente, db, esc, mesa, quien, medio, cobro, texto):
    antes = db.scalar(select(func.count(Pago.id)))
    r = _pagar(cliente, esc, _reserva(cliente, esc), medio, **cobro)
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == texto, r.text
    assert not mesa.cobros and db.scalar(select(func.count(Pago.id))) == antes


def test_sin_aceptar_los_terminos_no_se_cobra(cliente, esc, mesa, quien):
    assert _pagar(cliente, esc, _reserva(cliente, esc), acepta=False).status_code == 422
    assert not mesa.cobros


@pytest.mark.parametrize("caso", ["rechaza", "sin_comercio"])
def test_si_es_seguro_que_no_cobro_puede_intentar_de_nuevo(cliente, db, esc, mesa, quien, caso):
    if caso == "rechaza":
        mesa.al_cobrar = lambda _: Respuesta(422, b"{}")
    else:
        mesa.sin_comercio = True
    reserva = _reserva(cliente, esc)
    r = _pagar(cliente, esc, reserva)
    assert (r.status_code, r.json()["error"]["codigo"]) == (
        (409, "PAGO_NO_ABIERTO") if caso == "rechaza" else (503, "PASARELA_NO_RESPONDE")
    )
    mesa.al_cobrar, mesa.sin_comercio = None, False
    assert _pagar(cliente, esc, reserva).status_code == 201


def test_si_no_se_sabe_si_cobro_no_deja_pagar_otra_vez(cliente, db, esc, mesa, quien):
    """Wompi cobró pero su respuesta no llegó: se encuentra por nuestra referencia."""

    def cobra_y_se_corta(cuerpo):
        mesa.al_cobrar = None
        mesa._cobrar(cuerpo)
        raise TimeoutError

    mesa.al_cobrar = cobra_y_se_corta
    reserva = _reserva(cliente, esc)
    r = _pagar(cliente, esc, reserva)
    assert r.status_code == 201 and r.json()["estado"] == "pendiente"
    otra = _pagar(cliente, esc, reserva)
    assert otra.status_code == 409 and otra.json()["error"]["codigo"] == "PAGO_EN_CURSO"
    next(iter(mesa.transacciones.values()))["status"] = "APPROVED"
    assert _resultado(cliente, esc, reserva)["tipo"] == "boletos_emitidos"


def test_si_el_cobro_nunca_llego_se_suelta_al_minuto(cliente, db, esc, mesa, quien):
    def se_corta(_):
        raise TimeoutError

    mesa.al_cobrar = se_corta
    reserva = _reserva(cliente, esc)
    pago = _pago(db, _pagar(cliente, esc, reserva).json()["referencia"])
    assert _resultado(cliente, esc, reserva)["tipo"] == "confirmando_pago"
    pago = _pago(db, pago.referencia)
    pago.creado_en -= timedelta(seconds=61)
    db.commit()
    assert _resultado(cliente, esc, reserva)["tipo"] == "reserva_activa"
    mesa.al_cobrar = None
    assert _pagar(cliente, esc, reserva).status_code == 201


def test_no_se_le_pregunta_a_wompi_en_cada_consulta(cliente, db, esc, mesa, quien):
    reserva = _reserva(cliente, esc)
    _pagar(cliente, esc, reserva)
    _resultado(cliente, esc, reserva)
    antes = len(mesa.pedidas)
    for _ in range(3):
        cliente.get(f"/reservas/{reserva}/resultado", headers=esc.laura.h)
    assert len(mesa.pedidas) == antes


def test_el_formulario_de_una_pasarela_que_ya_no_esta(cliente, esc, mesa, quien):
    r = _pagar(cliente, esc, _reserva(cliente, esc), pasarela="bold")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PASARELA_CAMBIO"
