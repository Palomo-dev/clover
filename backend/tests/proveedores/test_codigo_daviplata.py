"""Daviplata sin salir de Clover: el código llega por mensaje de texto y la persona lo escribe en la app."""

import pytest
from sqlalchemy import func, select

from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.avisos.modelos import Aviso
from app.modulos.pagos.modelos import EstadoPago, Pago
from tests.proveedores.test_wompi_adentro import (  # noqa: F401 (mesa y quien son accesorios)
    _formulario,
    _pagar,
    _pago,
    _reserva,
    _resultado,
    mesa,
    quien,
)

BUENO, NEGADO, OTRO = "574829", "932015", "123456"


@pytest.fixture
def pago(cliente, db, esc, mesa, quien):  # noqa: F811
    reserva = _reserva(cliente, esc)
    r = _pagar(cliente, esc, reserva, "daviplata")
    assert r.status_code == 201, r.text
    return _pago(db, r.json()["referencia"])


def _codigo(cliente, esc, pago, codigo, h=None):
    return cliente.post(f"/reservas/{pago.reserva_id}/pagos/codigo", json={"codigo": codigo}, headers=h or esc.laura.h)


def _otro(cliente, esc, pago):
    return cliente.post(f"/reservas/{pago.reserva_id}/pagos/codigo/otro", headers=esc.laura.h)


def _error(r):
    return r.status_code, r.json()["error"]["codigo"], r.json()["error"]["mensaje"]


def test_el_codigo_bueno_deja_el_boleto(cliente, db, esc, mesa, quien, pago):  # noqa: F811
    hoja = _formulario(cliente, esc, pago.reserva_id, "daviplata")
    assert hoja["dentro"] and hoja["documento"] == f"C.C. *{quien.numero_documento[-4:]}"
    assert mesa.cobros[0]["payment_method"] == {
        "type": "DAVIPLATA",
        "user_legal_id_type": "CC",
        "user_legal_id": quien.numero_documento,
        "payment_description": mesa.cobros[0]["payment_method"]["payment_description"],
    }
    antes = _resultado(cliente, esc, pago.reserva_id)
    assert antes["tipo"] == "confirmando_pago" and antes["pide_codigo"] is True
    r = _codigo(cliente, esc, pago, BUENO)
    assert r.status_code == 200 and r.json()["tipo"] == "boletos_emitidos", r.text
    guardado = str(_pago(db, pago.referencia).detalle)
    assert BUENO not in guardado and "llave-" not in guardado


def test_nada_de_wompi_sale_del_servidor(cliente, esc, mesa, pago):  # noqa: F811
    texto = str(_resultado(cliente, esc, pago.reserva_id))
    assert "llave-" not in texto and "webhook_events" not in texto


def test_si_daviplata_no_aprueba_se_dice(cliente, esc, mesa, pago):  # noqa: F811
    r = _codigo(cliente, esc, pago, NEGADO)
    assert r.status_code == 200 and r.json()["tipo"] == "pago_fallido"


def test_el_codigo_equivocado_dice_cuantos_intentos_quedan(cliente, db, esc, mesa, pago):  # noqa: F811
    assert _error(_codigo(cliente, esc, pago, OTRO)) == (422, "CODIGO_DEL_PAGO", "Ese no es. Te queda 1 intento.")
    assert _error(_codigo(cliente, esc, pago, OTRO)) == (409, "CODIGO_AGOTADO", "Ese código ya no sirve. Pide otro.")
    assert _error(_codigo(cliente, esc, pago, OTRO))[1] == "CODIGO_AGOTADO"
    assert _resultado(cliente, esc, pago.reserva_id)["pide_codigo"] is True
    assert _otro(cliente, esc, pago).status_code == 204
    assert "llave-2" not in str(_pago(db, pago.referencia).detalle)
    assert _codigo(cliente, esc, pago, BUENO).json()["tipo"] == "boletos_emitidos"
    assert mesa.codigos == [("llave-2", BUENO)]


def test_los_envios_se_acaban(cliente, esc, mesa, pago):  # noqa: F811
    assert _otro(cliente, esc, pago).status_code == 204
    assert _error(_otro(cliente, esc, pago))[:2] == (409, "SIN_MAS_CODIGOS")


def test_si_wompi_no_responde_no_se_deja_el_pago_ni_se_cobra_dos_veces(cliente, db, esc, mesa, pago):  # noqa: F811
    """El código llegó a Wompi y su respuesta no volvió: no se puede empezar otro pago hasta saberlo."""

    def aprueba_y_se_corta(t, _):
        t["status"] = "APPROVED"
        raise TimeoutError

    mesa.al_codigo = aprueba_y_se_corta
    assert _error(_codigo(cliente, esc, pago, BUENO))[:2] == (503, "PASARELA_NO_RESPONDE")
    otro = _pagar(cliente, esc, pago.reserva_id)
    assert otro.status_code == 409 and otro.json()["error"]["codigo"] == "PAGO_EN_CURSO"
    assert _resultado(cliente, esc, pago.reserva_id)["tipo"] == "boletos_emitidos"


def test_recibido_pero_sin_resolver_solo_se_espera(cliente, esc, mesa, pago):  # noqa: F811
    mesa.al_codigo = lambda *_: mesa._responde(
        200, {"transaction": {"status": "PENDING", "steps": {"ConfirmIntention": [{"estado": "Aprobado"}]}}}
    )
    r = _codigo(cliente, esc, pago, BUENO).json()
    assert r["tipo"] == "confirmando_pago" and r["pide_codigo"] is False
    assert _error(_codigo(cliente, esc, pago, BUENO))[:2] == (409, "PAGO_SIN_CODIGO")


def test_si_cierra_la_hoja_paga_con_otro_medio(cliente, db, esc, mesa, pago):  # noqa: F811
    r = _pagar(cliente, esc, pago.reserva_id)
    assert r.status_code == 201, r.text
    assert _pago(db, pago.referencia).estado == EstadoPago.RECHAZADO
    nuevo = _pago(db, r.json()["referencia"])
    mesa.transacciones[nuevo.referencia_pasarela]["status"] = "APPROVED"
    assert _resultado(cliente, esc, pago.reserva_id)["tipo"] == "boletos_emitidos"
    assert db.scalar(select(func.count(Aviso.id)).where(Aviso.tipo == "compra_rechazada")) == 0


def test_si_igual_llega_cobrado_el_que_dejo_se_devuelve(cliente, db, esc, mesa, pago):  # noqa: F811
    _pagar(cliente, esc, pago.reserva_id)
    suya = mesa.transacciones[pago.referencia_pasarela]
    suya["status"] = "APPROVED"
    cuerpo, cabeceras = mesa.firmado(suya)
    assert cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cabeceras).status_code == 200
    assert _pago(db, pago.referencia).estado == EstadoPago.POR_DEVOLVER


def test_salir_de_la_compra_termina_ese_pago(cliente, db, esc, mesa, pago):  # noqa: F811
    assert cliente.delete(f"/reservas/{pago.reserva_id}", headers=esc.laura.h).status_code == 200
    assert _pago(db, pago.referencia).estado == EstadoPago.RECHAZADO
    assert _error(_codigo(cliente, esc, pago, BUENO))[:2] == (409, "PAGO_SIN_CODIGO")
    assert not mesa.codigos


def test_el_codigo_de_otra_persona_no_se_toca(cliente, esc, mesa, pago):  # noqa: F811
    assert _codigo(cliente, esc, pago, BUENO, esc.rifador.h).status_code == 404
    assert not mesa.codigos


def test_la_llave_solo_viaja_a_wompi(cliente, esc, mesa, pago):  # noqa: F811
    servicios = mesa.transacciones[pago.referencia_pasarela]["payment_method"]["extra"]["url_services"]
    servicios["code_otp_validate"] = "https://otro.sitio.test/webhook_events/x?transaction_id=1"
    assert _error(_codigo(cliente, esc, pago, BUENO))[:2] == (503, "PASARELA_NO_RESPONDE")
    assert not any("otro.sitio" in url for _, url, _ in mesa.pedidas)


def test_un_pago_de_nequi_no_recibe_codigos(cliente, db, esc, mesa, quien):  # noqa: F811
    reserva = _reserva(cliente, esc)
    _pagar(cliente, esc, reserva, "nequi", celular="3111234567")
    r = cliente.post(f"/reservas/{reserva}/pagos/codigo", json={"codigo": BUENO}, headers=esc.laura.h)
    assert _error(r)[:2] == (409, "PAGO_SIN_CODIGO")
    assert _pagar(cliente, esc, reserva).json()["error"]["codigo"] == "PAGO_EN_CURSO"
    assert db.scalar(select(func.count(Pago.id)).where(Pago.reserva_id == reserva)) == 1


def test_el_corte_de_wompi_se_cuenta_como_falla(cliente, esc, mesa, pago):  # noqa: F811
    mesa.al_codigo = lambda *_: Respuesta(500, b"")
    assert _error(_codigo(cliente, esc, pago, OTRO))[:2] == (503, "PASARELA_NO_RESPONDE")
    mesa.al_codigo = None
    assert _codigo(cliente, esc, pago, BUENO).json()["tipo"] == "boletos_emitidos"
