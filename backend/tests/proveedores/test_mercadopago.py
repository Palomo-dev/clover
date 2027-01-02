"""Mercado Pago, contra su documentación y contra una red de mentira: las llaves, los avisos, la página y devolver."""

import json
import time
from datetime import UTC, datetime, timedelta

import pytest
from pydantic import SecretStr
from sqlalchemy import func, select

from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.core.errores import ErrorClover
from app.core.externos import OrdenRechazada
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.boletos.modelos import Boleto, Reserva
from app.modulos.dinero_entrega import conciliacion, ordenes
from app.modulos.dinero_entrega.modelos import Contracargo, DestinatarioDevolucion, Devolucion, LineaCorte
from app.modulos.pagos import mercadopago, pasarela
from app.modulos.pagos.mercadopago import PasarelaMercadoPago
from app.modulos.pagos.modelos import Pago
from tests.dinero_entrega import ayudas as a
from tests.proveedores import mesas
from tests.proveedores.test_pasarela import _pagar

COBRO = pasarela.Cobro("PG-PRUEBA0001", 80_000, "tarjeta", "Boletos de Clover")


@pytest.fixture
def mesa(esc, monkeypatch):
    m = mesas.PASARELAS["mercadopago"]
    m.limpiar()
    monkeypatch.setattr(obtener_settings(), "pasarela", "mercadopago")
    monkeypatch.setattr(obtener_settings(), "url_api", "https://api.clover.test")
    yield m
    m.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))


def _compra(cliente, db, esc, numero=500) -> Pago:
    r = _pagar(cliente, esc, numero)
    assert r.status_code == 201, r.text
    db.expire_all()
    return db.scalar(select(Pago).where(Pago.referencia == r.json()["referencia"]))


def _llega(cliente, correo):
    return cliente.post("/pasarela/notificaciones", content=correo[0], headers=correo[1])


def _llaves(monkeypatch, privada: str, publica: str = "APP_USR-publica") -> None:
    monkeypatch.setattr(obtener_settings(), "mercadopago_llave_privada", SecretStr(privada))
    monkeypatch.setattr(obtener_settings(), "mercadopago_llave_publica", SecretStr(publica))


def _ordenes_de_plata(mesa) -> list[str]:
    return [url for metodo, url, _ in mesa.pedidas if metodo == "POST"]


# ---- Las llaves: fuera de producción nunca se cobra de verdad -----------------------------------------------------


@pytest.mark.parametrize("etiquetas", [["normal"], [], None, "test_user"])
def test_una_llave_de_verdad_fuera_de_produccion_no_cobra(cliente, db, esc, mesa, monkeypatch, etiquetas):
    """Empieza igual que una de prueba: se sabe porque Mercado Pago no dice que su dueño sea un usuario de prueba."""
    _llaves(monkeypatch, "APP_USR-privada")
    mesa.etiquetas = etiquetas
    p = PasarelaMercadoPago()
    with pytest.raises(pasarela.NoSeCobro):
        p.cobrar(COBRO, pasarela.DatosDeCobro(token="abcd1234"), pasarela.Pagador("L", "l@x.co", None, None))
    for hacer in (
        lambda: p.crear_cobro(COBRO),
        lambda: p.formulario("tarjeta", pasarela.Pagador("L", "l@x.co", None, None)),
        lambda: p.consultar_pago("PG-1", "123"),
        lambda: p.devolver(pasarela.OrdenDevolucion("DV-1", "PG-1", 1, "123")),
    ):
        with pytest.raises(ErrorClover) as e:
            hacer()
        assert (e.value.codigo, e.value.estado_http) == ("PASARELA_NO_CONFIGURADA", 503)
    assert _pagar(cliente, esc, 500).status_code == 503
    assert not _ordenes_de_plata(mesa)
    assert {url for _, url, _ in mesa.pedidas} == {"https://api.mercadopago.com/users/me"}


def test_si_no_se_puede_saber_de_quien_es_la_llave_no_se_cobra(mesa, monkeypatch):
    _llaves(monkeypatch, "APP_USR-privada")
    p = PasarelaMercadoPago()
    with monkeypatch.context() as m:
        mesa.se_cae(m)
        with pytest.raises(ErrorClover) as e:
            PasarelaMercadoPago().crear_cobro(COBRO)
        assert e.value.estado_http == 503
    assert p.crear_cobro(COBRO).url.startswith("https://www.mercadopago.com.co/")  # ya contestó: es de prueba
    p.crear_cobro(COBRO)
    assert sum(url.endswith("/users/me") for _, url, _ in mesa.pedidas) == 1  # se pregunta una vez por llave


@pytest.mark.parametrize(
    ("privada", "publica", "etiquetas", "sirve"),
    [
        ("APP_USR-privada", "APP_USR-publica", ["normal"], True),
        ("APP_USR-privada", "APP_USR-publica", ["test_user"], False),  # regalaría boletos con tarjetas de prueba
        ("APP_USR-privada", "TEST-publica", ["normal"], False),
        ("TEST-privada", "TEST-publica", ["normal"], False),
        ("", "", ["normal"], False),
    ],
)
def test_en_produccion_solo_sirven_las_de_verdad(mesa, monkeypatch, privada, publica, etiquetas, sirve):
    _llaves(monkeypatch, privada, publica)
    monkeypatch.setattr(obtener_settings(), "entorno", Entorno.PRODUCCION)
    mesa.etiquetas = etiquetas
    if sirve:
        assert PasarelaMercadoPago().crear_cobro(COBRO).url.startswith("https://www.mercadopago.com.co/")
        return
    with pytest.raises(ErrorClover) as e:
        PasarelaMercadoPago().crear_cobro(COBRO)
    assert e.value.codigo == "PASARELA_NO_CONFIGURADA" and not _ordenes_de_plata(mesa)


def test_un_pago_de_prueba_no_vale_en_produccion(mesa, monkeypatch):
    _llaves(monkeypatch, "APP_USR-privada")
    monkeypatch.setattr(obtener_settings(), "entorno", Entorno.PRODUCCION)
    mesa.etiquetas = ["normal"]
    p = mesa._anotar("PG-1", "approved", 80_000)
    with pytest.raises(ValueError, match="de verdad"):
        PasarelaMercadoPago().consultar_pago("PG-1", str(p["id"]))
    p["live_mode"] = True
    assert PasarelaMercadoPago().consultar_pago("PG-1", str(p["id"])).resultado == "aprobado"


def test_sin_el_secreto_de_los_avisos_no_se_empieza(mesa, monkeypatch):
    monkeypatch.setattr(obtener_settings(), "mercadopago_secreto_avisos", SecretStr(""))
    with pytest.raises(ErrorClover):
        pasarela.para_cobrar("tarjeta")


# ---- Avisos -------------------------------------------------------------------------------------------------------


def test_la_firma_se_arma_como_su_validador_oficial():
    """`sdk-python/mercadopago/webhook/validator.py`: id:{data.id};request-id:{x-request-id};ts:{ts}; en HMAC-SHA256."""
    import hashlib
    import hmac

    texto = b"id:999999999;request-id:bb56a2f1;ts:1704908010;"
    espera = hmac.new(b"s", texto, hashlib.sha256).hexdigest()
    assert mercadopago.firma_aviso("999999999", "bb56a2f1", "1704908010", "s") == espera
    sin_pedido = hmac.new(b"s", b"id:1;ts:2;", hashlib.sha256).hexdigest()
    assert mercadopago.firma_aviso("1", "", "2", "s") == sin_pedido


def test_el_aviso_solo_hace_que_se_pregunte(cliente, db, esc, mesa):
    """Lo que diga el cuerpo no viene firmado: cuenta lo que responde Mercado Pago."""
    pago = _compra(cliente, db, esc)
    p = mesa.pone(pago, "pending")
    cuerpo, cabeceras = mesa.de_pago(p)
    mentira = {**json.loads(cuerpo), "status": "approved", "action": "payment.approved"}
    r = _llega(cliente, (json.dumps(mentira).encode(), cabeceras))
    assert r.status_code == 200 and r.json()["efecto"] == "ignorado"
    p["status"] = "approved"
    assert _llega(cliente, (cuerpo, cabeceras)).json()["efecto"] == "boletos_emitidos"
    assert _llega(cliente, (cuerpo, cabeceras)).json()["duplicada"] is True
    db.expire_all()
    assert pago.referencia_pasarela == str(p["id"])
    assert db.scalar(select(func.count()).select_from(Boleto).where(Boleto.pago_id == pago.id)) == 1


@pytest.mark.parametrize("hace", [timedelta(days=2), timedelta(days=-2)])
@pytest.mark.parametrize("por", [1, 1000])
def test_una_firma_vieja_no_vale(cliente, db, esc, mesa, hace, por):
    p = mesa.pone(_compra(cliente, db, esc), "approved")
    ahora = time.time()
    viejo = mesa.de_pago(p, ts=int((ahora - hace.total_seconds()) * por))
    assert _llega(cliente, viejo).status_code == 401
    # Con una hora de atraso todavía sirve, venga en segundos o en milésimas: así repite los suyos.
    assert _llega(cliente, mesa.de_pago(p, ts=int((ahora - 3600) * por))).status_code == 200


def test_otro_secreto_no_firma(cliente, db, esc, mesa):
    p = mesa.pone(_compra(cliente, db, esc), "approved")
    antes = len(mesa.pedidas)
    assert _llega(cliente, mesa.de_pago(p, secreto="otro")).status_code == 401
    assert len(mesa.pedidas) == antes  # sin firma buena no se le pregunta nada a nadie


def test_si_no_contesta_el_aviso_se_repite(cliente, db, esc, mesa, monkeypatch):
    correo = mesa.de_pago(mesa.pone(_compra(cliente, db, esc), "approved"))
    with monkeypatch.context() as m:
        mesa.se_cae(m)
        assert _llega(cliente, correo).status_code == 503
    assert _llega(cliente, correo).json()["efecto"] == "boletos_emitidos"


def test_lo_que_no_es_de_clover_se_recibe_y_no_hace_nada(cliente, db, esc, mesa):
    _compra(cliente, db, esc)
    correos = [
        mesa.de_pago(mesa._anotar("tienda-9", "approved", 5_000)),
        mesa.firmado({"type": "merchant_order", "data": {"id": "77"}}),
    ]
    for correo in correos:
        r = _llega(cliente, correo)
        assert r.status_code == 200 and r.json()["efecto"] == "ignorado", r.text


def test_el_valor_con_centavos_no_se_redondea(mesa):
    p = mesa._anotar("PG-1", "approved", 80_000)
    p["transaction_amount"] = 80_000.5
    assert PasarelaMercadoPago().consultar_pago("PG-1", None).monto is None


@pytest.mark.parametrize(
    ("estado", "resultado"),
    [
        ("approved", "aprobado"),
        ("rejected", "rechazado"),
        ("cancelled", "rechazado"),
        ("refunded", "rechazado"),
        ("charged_back", "rechazado"),
        ("pending", "pendiente"),
        ("in_process", "pendiente"),
        ("authorized", "pendiente"),
        ("in_mediation", "pendiente"),
        ("algo_nuevo", "pendiente"),
    ],
)
def test_los_estados(mesa, estado, resultado):
    p = mesa._anotar("PG-1", estado, 80_000)
    assert PasarelaMercadoPago().consultar_pago("PG-1", None).resultado == resultado
    assert PasarelaMercadoPago().consultar_pago("PG-1", str(p["id"])).resultado == resultado


def test_manda_el_intento_que_cobro(mesa):
    for i, estado in enumerate(["rejected", "approved", "pending"]):
        mesa.pagos[str(i + 1)] = {**mesa._anotar("PG-1", estado, 80_000), "id": i + 1}
    assert PasarelaMercadoPago().consultar_pago("PG-1", None).referencia_pasarela == "2"
    with pytest.raises(pasarela.CobroDesconocido):
        PasarelaMercadoPago().consultar_pago("PG-2", None)
    with pytest.raises(LookupError):
        PasarelaMercadoPago().consultar_pago("PG-2", "2")  # es de otra compra
    with pytest.raises(LookupError):
        PasarelaMercadoPago().consultar_pago("PG-1", "../users/me")


# ---- Su página ----------------------------------------------------------------------------------------------------


def test_la_pagina_de_pago(cliente, db, esc, mesa):
    pago = _compra(cliente, db, esc)
    assert pago.detalle["url_pago"].startswith("https://sandbox.mercadopago.com.co/")  # la otra cobra de verdad
    (pagina,) = mesa.paginas
    assert pagina["items"][0]["unit_price"] == pago.monto and pagina["external_reference"] == pago.referencia
    assert {x["id"] for x in pagina["payment_methods"]["excluded_payment_types"]} == {
        "ticket", "credit_card", "debit_card",
    }  # fmt: skip
    vence = db.scalar(select(Reserva.expira_en).where(Reserva.id == pago.reserva_id)) - reloj.desplazamiento()
    dice = datetime.fromisoformat(pagina["expiration_date_to"])
    assert pagina["expires"] and abs(dice - vence) < timedelta(seconds=1) and dice > datetime.now(UTC)
    assert set(pagina["back_urls"].values()) == {f"https://api.clover.test/pagos/{pago.referencia}/vuelta"}
    llave = mesa.pedidas[-1][2]
    assert llave["X-Idempotency-Key"] == pago.referencia
    assert llave["Authorization"] == "Bearer TEST-privada-de-mentira"


# ---- Devolver, contracargos y el corte ----------------------------------------------------------------------------


def _por_devolver(cliente, db, esc, mesa, monto=79_000) -> Pago:
    """Mercado Pago cobró otro valor: se devuelve todo lo que cobró."""
    pago = _compra(cliente, db, esc)
    assert _llega(cliente, mesa.aviso("", pago, "aprobado", monto)).status_code == 200
    codigo = db.scalar(select(Devolucion.codigo))
    for quien in (esc.eq.sofia, esc.eq.daniel):
        r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json={})
        assert r.status_code == 200, r.text
    return pago


@pytest.mark.parametrize(("dice", "queda"), [("approved", "devuelta"), ("rejected", "fallida")])
def test_devuelve_y_despues_pregunta_como_termino(cliente, db, esc, mesa, dice, queda):
    pago = _por_devolver(cliente, db, esc, mesa)
    assert ordenes.enviar(db) == 1
    ((llave, hecha),) = mesa.devueltos.items()
    db.expire_all()
    dest = db.scalar(select(DestinatarioDevolucion))
    assert llave == dest.referencia_pasarela and hecha["amount"] == 79_000
    assert dest.estado == "en_pago"
    assert ordenes.preguntar(db) == 0  # todavía no es hora
    hecha["status"] = "in_process"
    reloj.fijar_desplazamiento(timedelta(hours=2))
    assert ordenes.preguntar(db) == 0
    hecha["status"] = dice
    reloj.fijar_desplazamiento(timedelta(hours=4))
    assert ordenes.preguntar(db) == 1 and ordenes.preguntar(db) == 0
    db.expire_all()
    assert dest.estado == queda and len(mesa.devueltos) == 1
    assert pago.estado == ("devuelto" if queda == "devuelta" else "por_devolver")
    a.libro_cuadra(db)


def _orden(mesa, valor=80_000, **cambios) -> pasarela.OrdenDevolucion:
    p = mesa._anotar("PG-1", "approved", 80_000)
    return pasarela.OrdenDevolucion(**{
        "referencia": "DV-1", "pago_referencia": "PG-1", "valor": valor, "pago_referencia_pasarela": str(p["id"]),
        **cambios,
    })  # fmt: skip


@pytest.mark.parametrize("valor", [80_000, 30_000])
def test_repetir_la_misma_no_devuelve_dos_veces(mesa, valor):
    orden = _orden(mesa, valor)
    assert PasarelaMercadoPago().devolver(orden) == PasarelaMercadoPago().devolver(orden)
    (hecha,) = mesa.devueltos.values()
    assert hecha["amount"] == valor


def test_solo_es_seguro_que_no_devolvio_si_no_falta_plata(mesa):
    orden = _orden(mesa)
    mesa.al_devolver = lambda _: Respuesta(400, b"{}")
    with pytest.raises(OrdenRechazada):
        PasarelaMercadoPago().devolver(orden)
    mesa.pagos[orden.pago_referencia_pasarela]["transaction_amount_refunded"] = 80_000
    with pytest.raises(ConnectionError):
        PasarelaMercadoPago().devolver(orden)
    mesa.al_devolver = lambda _: Respuesta(401, b"{}")
    with pytest.raises(ConnectionError):
        PasarelaMercadoPago().devolver(orden)


def test_no_devuelve_lo_de_otra_compra(mesa):
    for cambio in ({"pago_referencia": "PG-2"}, {"pago_referencia_pasarela": None}):
        with pytest.raises(OrdenRechazada):
            PasarelaMercadoPago().devolver(_orden(mesa, **cambio))
    assert not mesa.devueltos


def test_un_contracargo_llega_por_aviso(cliente, db, esc, mesa):
    pago = _compra(cliente, db, esc)
    p = mesa.pone(pago, "approved")
    assert _llega(cliente, mesa.de_pago(p)).status_code == 200
    mesa.reclamos["217000061307271000"] = {"id": "217000061307271000", "amount": float(pago.monto)}
    correo = mesa.firmado({"type": "topic_chargebacks_wh", "data": {"id": 217000061307271000, "payment_id": p["id"]}})
    assert _llega(cliente, correo).json()["efecto"] == "ignorado"  # ese pago no figura reclamado
    p["status"] = "charged_back"
    assert _llega(cliente, correo).json()["efecto"] == "contracargo_registrado"
    assert _llega(cliente, correo).json()["duplicada"] is True
    db.expire_all()
    cc = db.scalar(select(Contracargo))
    assert (cc.pago_id, cc.valor, cc.referencia_contracargo) == (pago.id, pago.monto, "217000061307271000")


def test_el_corte_se_arma_preguntando_por_cada_pago(cliente, db, esc, mesa):
    pagos = [_compra(cliente, db, esc, n) for n in (500, 501)]
    for pago in pagos:
        assert _llega(cliente, mesa.aviso("", pago, "aprobado")).status_code == 200
    mesa.pone(pagos[1], "refunded")  # lo devolvieron desde su panel: Clover no lo sabe
    reloj.fijar_desplazamiento(timedelta(days=1))
    conciliacion.leer_corte(db, None)
    db.commit()
    (linea,) = db.scalars(select(LineaCorte).where(LineaCorte.pasarela == "mercadopago")).all()
    assert (linea.referencia_pago, linea.monto) == (pagos[0].referencia, pagos[0].monto)
