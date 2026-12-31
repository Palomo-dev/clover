"""Wompi, contra los ejemplos de su propia documentación y contra una red de mentira."""

import hashlib
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import pytest
from pydantic import SecretStr
from sqlalchemy import select

from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.core.errores import ErrorClover
from app.modulos.boletos.modelos import Boleto, Reserva
from app.modulos.dinero_entrega import ordenes
from app.modulos.dinero_entrega.modelos import DestinatarioDevolucion, Devolucion
from app.modulos.pagos import pasarela, wompi
from app.modulos.pagos.modelos import Pago
from tests.proveedores import mesas
from tests.proveedores.test_pasarela import _pagar


@pytest.fixture
def mesa(esc, monkeypatch):
    m = mesas.PASARELAS["wompi"]
    m.limpiar()
    monkeypatch.setattr(obtener_settings(), "pasarela", "wompi")
    monkeypatch.setattr(obtener_settings(), "url_api", "https://api.clover.test")
    yield m
    m.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))


def _compra(cliente, db, esc, numero=500) -> tuple[Pago, dict[str, str]]:
    r = _pagar(cliente, esc, numero)
    assert r.status_code == 201, r.text
    url = urlsplit(r.json()["url_pasarela"])
    db.expire_all()
    pago = db.scalar(select(Pago).where(Pago.referencia == r.json()["referencia"]))
    return pago, {k: v[0] for k, v in parse_qs(url.query).items()}


@pytest.mark.parametrize(
    ("base", "vuelve"),
    [
        ("http://127.0.0.1:8000", False),
        ("http://192.168.1.3:8000", False),
        ("http://localhost:8000", False),
        ("http://[::1]:8000", False),
        ("http://mi-equipo.local:8000", True),
        ("https://api.clover.test", True),
    ],
)
def test_no_manda_a_wompi_una_direccion_que_su_cortafuegos_bloquea(cliente, db, esc, mesa, monkeypatch, base, vuelve):
    monkeypatch.setattr(obtener_settings(), "url_api", base)
    _, q = _compra(cliente, db, esc)
    assert ("redirect-url" in q) is vuelve


def test_las_firmas_se_arman_como_dice_su_documentacion():
    assert (
        wompi.firma_integridad(
            "sk8-438k4-xmxm392-sn2m", 2490000, "COP", "prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6"
        )
        == "37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5"
    )
    aviso = {
        "data": {"transaction": {"id": "1234-1610641025-49201", "status": "APPROVED", "amount_in_cents": 4490000}},
        "signature": {"properties": ["transaction.id", "transaction.status", "transaction.amount_in_cents"]},
        "timestamp": 1530291411,
    }
    # Su página da el paso a paso, y esta es su cadena. El resultado que publica (3476DDA5…) no es el SHA-256 de ella:
    # se comprueba con el primer aviso de verdad del ambiente de pruebas.
    cadena = "1234-1610641025-49201APPROVED44900001530291411prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z"
    assert (
        wompi.firma_aviso(aviso, "prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z")
        == hashlib.sha256(cadena.encode()).hexdigest()
    )


def test_el_enlace_de_pago(cliente, db, esc, mesa):
    pago, q = _compra(cliente, db, esc)
    assert (q["public-key"], q["currency"]) == ("pub_test_de-mentira", "COP")
    assert (q["reference"], int(q["amount-in-cents"])) == (pago.referencia, pago.monto * 100)
    # Después de que los números se sueltan ya no se puede pagar.
    vence = db.scalar(select(Reserva.expira_en).where(Reserva.id == pago.reserva_id)) - reloj.desplazamiento()
    assert q["expiration-time"] == f"{vence.astimezone(UTC):%Y-%m-%dT%H:%M:%S}.000Z"
    assert datetime.fromisoformat(q["expiration-time"]) > datetime.now(UTC)
    firma = wompi.firma_integridad(
        pago.referencia, pago.monto * 100, "COP", "test_integrity_de-mentira", q["expiration-time"]
    )
    assert q["signature:integrity"] == firma
    assert q["redirect-url"] == f"https://api.clover.test/pagos/{pago.referencia}/vuelta"
    # En la dirección no viaja nada de la persona ni una llave que no sea la pública.
    assert set(q) == {
        *("public-key", "currency", "amount-in-cents", "reference"),
        *("signature:integrity", "expiration-time", "redirect-url"),
    }
    assert not mesa.pedidas  # abrirla no le habla a nadie
    assert cliente.get("/entorno").json()["pago_externo"] is True


def test_al_volver_se_le_pregunta_a_wompi(cliente, db, esc, mesa):
    pago, _ = _compra(cliente, db, esc)
    t = mesa.transaccion(pago, "PENDING")
    mesa.transacciones[t["id"]] = t

    def vuelve(id_):
        r = cliente.get(f"/pagos/{pago.referencia}/vuelta", params={"id": id_}, follow_redirects=False)
        assert r.status_code == 303 and r.headers["location"].endswith(
            f"/compra/{pago.reserva_id}/pago?referencia={pago.referencia}"
        )
        db.expire_all()
        return pago.estado

    assert vuelve("1234-no-existe") == "pendiente" and pago.referencia_pasarela is None
    assert vuelve("../../merchants/x") == "pendiente"
    assert vuelve(t["id"]) == "pendiente" and pago.referencia_pasarela == t["id"]
    metodo, url, cabeceras = mesa.pedidas[-1]
    assert (metodo, url) == ("GET", f"https://sandbox.wompi.co/v1/transactions/{t['id']}")
    assert cabeceras["Authorization"] == "Bearer prv_test_de-mentira"
    t["status"] = "APPROVED"
    assert vuelve(t["id"]) == "aprobado" and vuelve(t["id"]) == "aprobado"
    # El aviso, si llega después, no emite otro boleto.
    cuerpo, cab = mesa.aviso("", pago, "aprobado")
    assert cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cab).json()["duplicada"] is True
    assert len(db.scalars(select(Boleto).where(Boleto.pago_id == pago.id)).all()) == 1


def test_no_sirve_la_transaccion_de_otro_pago(cliente, db, esc, mesa):
    uno, _ = _compra(cliente, db, esc, 500)
    otro, _ = _compra(cliente, db, esc, 501)
    t = mesa.transaccion(uno, "APPROVED")
    mesa.transacciones[t["id"]] = t
    cliente.get(f"/pagos/{otro.referencia}/vuelta", params={"id": t["id"]}, follow_redirects=False)
    db.expire_all()
    assert (uno.estado, otro.estado, otro.referencia_pasarela) == ("pendiente", "pendiente", None)


def test_lo_que_decide_el_pago_tiene_que_venir_firmado(cliente, db, esc, mesa):
    pago, _ = _compra(cliente, db, esc)
    t = mesa.transaccion(pago, "APPROVED")
    cuerpo, cab = mesa.firmado(t, signature={"properties": ["transaction.id"]})
    assert cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cab).status_code == 401
    # Un aviso de otra cosa, o de un cobro que no es de Clover, se recibe y no hace nada.
    for t2, extra in (({**t, "reference": "tienda-9"}, {}), (t, {"event": "nequi_token.updated"})):
        cuerpo, cab = mesa.firmado(t2, **extra)
        r = cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cab)
        assert r.status_code == 200 and r.json()["efecto"] == "ignorado", r.text
    db.expire_all()
    assert pago.estado == "pendiente"


def test_sin_sus_llaves_no_cobra(cliente, db, esc, mesa, monkeypatch):
    s = obtener_settings()
    for nombre in mesa.llaves:
        with monkeypatch.context() as m:
            m.setattr(s, nombre, SecretStr(""))
            with pytest.raises(ErrorClover):
                pasarela.para_cobrar("pse")
    # Las de pruebas aprueban pagos de mentira: en producción no sirven. Y las de verdad, solo allá.
    with monkeypatch.context() as m:
        m.setattr(s, "entorno", Entorno.PRODUCCION)
        with pytest.raises(ErrorClover):
            pasarela.para_cobrar("pse")
    monkeypatch.setattr(s, "wompi_llave_privada", SecretStr("prv_prod_de-mentira"))
    with pytest.raises(ErrorClover):
        pasarela.para_cobrar("pse")


def test_la_pasarela_simulada_no_decide_un_pago_de_wompi(cliente, db, esc, mesa):
    pago, _ = _compra(cliente, db, esc)
    r = cliente.post(
        f"/ensayo/pasarela/{pago.referencia}/resultado", json={"resultado": "aprobado"}, headers=esc.laura.h
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_DE_OTRA_PASARELA"


def test_una_devolucion_queda_para_una_persona(cliente, db, esc, mesa):
    pago, _ = _compra(cliente, db, esc)
    cuerpo, cab = mesa.aviso("", pago, "aprobado", 79_000)
    cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cab)
    codigo = db.scalar(select(Devolucion.codigo))
    for quien in (esc.eq.sofia, esc.eq.daniel):
        cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json={})
    ordenes.enviar(db)
    db.expire_all()
    dest = db.scalar(select(DestinatarioDevolucion))
    assert dest.estado == "fallida" and "Wompi" in dest.motivo_fallo


def test_el_corte_le_pregunta_por_cada_pago(cliente, db, esc, mesa):
    pago, _ = _compra(cliente, db, esc)
    cuerpo, cab = mesa.aviso("", pago, "aprobado")
    cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cab)
    quien, hasta = wompi.PasarelaWompi(), reloj.ahora() + timedelta(minutes=1)
    with pytest.raises(ConnectionError):  # sin su respuesta no hay reporte
        quien.leer_reporte(db, None, hasta)
    t = mesa.transaccion(pago, "APPROVED", 79_000)
    mesa.transacciones[t["id"]] = t
    (linea,) = quien.leer_reporte(db, None, hasta)
    assert (linea.referencia_pago, linea.referencia_pasarela, linea.monto) == (pago.referencia, t["id"], 79_000)
