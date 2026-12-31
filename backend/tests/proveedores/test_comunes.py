"""C6: lo que cualquier pasarela y cualquier banco tienen que aguantar. Todo proveedor nuevo pasa por aquí."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select, update

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.avisos import canales
from app.modulos.boletos.modelos import Boleto
from app.modulos.dinero_entrega import ordenes, proveedores
from app.modulos.dinero_entrega.modelos import Desembolso, Devolucion, OrdenDinero
from app.modulos.pagos import pasarela, pendientes
from app.modulos.pagos.modelos import Pago
from tests.dinero_entrega import ayudas as a
from tests.proveedores import mesas
from tests.proveedores.falsos import BancoDePrueba, PasarelaDePrueba


def test_todo_proveedor_registrado_tiene_su_mesa():
    assert set(pasarela.PROVEEDORES) <= set(mesas.PASARELAS), "Falta la mesa de una pasarela en tests/proveedores"
    assert set(proveedores.BANCOS) <= set(mesas.BANCOS), "Falta la mesa de un banco en tests/proveedores"
    reales = {("push", n) for n, c in canales.PUSH.items() if c().real}
    reales |= {("sms", n) for n, c in canales.SMS.items() if c().real}
    assert reales <= set(mesas.CANALES), "Falta la mesa de quien manda notificaciones o SMS en tests/proveedores"


def _adelantar(horas: int = 2) -> None:
    reloj.fijar_desplazamiento(reloj.desplazamiento() + timedelta(hours=horas))


def _falsas(cuerpo: bytes, cabeceras: dict[str, str], tocado=None):
    """El mismo aviso con la firma cambiada, sin firma y con el contenido tocado después de firmar."""
    yield cuerpo, {k: "0" * len(v) for k, v in cabeceras.items()}
    yield cuerpo, {}
    yield tocado((cuerpo, cabeceras)) if tocado else (cuerpo + b" ", cabeceras)


# ---- Pasarelas ----------------------------------------------------------------------------------------------------


@pytest.fixture(params=sorted(set(pasarela.PROVEEDORES) | set(mesas.PASARELAS)))
def mesa(request, esc, monkeypatch):
    m = mesas.PASARELAS[request.param]
    m.limpiar()
    monkeypatch.setitem(pasarela.PROVEEDORES, "prueba", PasarelaDePrueba)
    monkeypatch.setattr(obtener_settings(), "pasarela", request.param)
    yield m
    m.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))


@pytest.fixture
def pago(cliente, db, esc, mesa) -> Pago:
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [500]}, headers=esc.laura.h)
    r = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=esc.laura.h)
    assert r.status_code == 201, r.text
    db.expire_all()
    return db.scalar(select(Pago).where(Pago.referencia == r.json()["referencia"]))


def _llega(cliente, correo):
    cuerpo, cabeceras = correo
    return cliente.post("/pasarela/notificaciones", content=cuerpo, headers=cabeceras)


def _quedo(db, pago) -> tuple[str, int, list[int]]:
    """(estado del pago, boletos, valores por devolver)"""
    db.expire_all()
    boletos = db.scalar(select(func.count()).select_from(Boleto).where(Boleto.pago_id == pago.id))
    a.libro_cuadra(db)
    return pago.estado, boletos, list(db.scalars(select(Devolucion.valor)))


def _pasa_el_tiempo(db, pago) -> None:
    """Para volver a preguntar por un pago cuenta la hora de la base, no la del reloj de ensayo."""
    db.expire_all()
    detalle = dict(pago.detalle or {})
    if "consulta" in detalle:
        detalle["consulta"] = {**detalle["consulta"], "cuando": "2020-01-01T00:00:00+00:00"}
    viejo = func.now() - timedelta(minutes=10)
    db.execute(update(Pago).where(Pago.id == pago.id).values(creado_en=viejo, detalle=detalle))
    db.commit()


def test_pasarela_aviso_repetido(cliente, db, mesa, pago):
    correo = mesa.aviso("ev-1", pago, "aprobado")
    assert _llega(cliente, correo).json()["duplicada"] is False
    for _ in range(3):
        r = _llega(cliente, correo)
        assert r.status_code == 200 and r.json()["duplicada"] is True, r.text
    assert _quedo(db, pago) == ("aprobado", 1, [])


@pytest.mark.parametrize(
    ("orden", "queda"),
    [
        (("aprobado", "rechazado"), ("aprobado", 1, [])),
        (("rechazado", "aprobado"), ("por_devolver", 0, [80_000])),
        (("rechazado", "aprobado", "rechazado", "aprobado"), ("por_devolver", 0, [80_000])),
    ],
)
def test_pasarela_avisos_desordenados(cliente, db, mesa, pago, orden, queda):
    for i, resultado in enumerate(orden):
        assert _llega(cliente, mesa.aviso(f"ev-{i}", pago, resultado)).status_code == 200
    assert _quedo(db, pago) == queda


def test_pasarela_firma_falsa(cliente, db, mesa, pago):
    for falso in _falsas(*mesa.aviso("ev-1", pago, "aprobado"), getattr(mesa, "tocado", None)):
        r = _llega(cliente, falso)
        assert r.status_code == 401 and r.json()["error"]["codigo"] == "FIRMA_INVALIDA", r.text
    assert _quedo(db, pago) == ("pendiente", 0, [])
    # El intento falso no gasta el aviso: el verdadero entra.
    assert _llega(cliente, mesa.aviso("ev-1", pago, "aprobado")).json()["efecto"] == "boletos_emitidos"


@pytest.mark.parametrize("monto", [100, 79_000, 160_000])
def test_pasarela_otro_monto(cliente, db, mesa, pago, monto):
    assert _llega(cliente, mesa.aviso("ev-1", pago, "aprobado", monto)).status_code == 200
    assert _quedo(db, pago) == ("por_devolver", 0, [monto])


def test_pasarela_no_contesta(cliente, db, mesa, pago, monkeypatch):
    mesa.dice(pago, "aprobado")
    _pasa_el_tiempo(db, pago)
    with monkeypatch.context() as m:
        mesa.se_cae(m)
        assert pendientes.preguntar(db) == 0
    assert _quedo(db, pago) == ("pendiente", 0, []) and pago.detalle["consulta"]["veces"] == 1
    assert pendientes.preguntar(db) == 0  # no se le pregunta sin parar
    _pasa_el_tiempo(db, pago)
    assert pendientes.preguntar(db) == 1 and _quedo(db, pago) == ("aprobado", 1, [])


def test_pasarela_no_contesta_una_devolucion(cliente, db, esc, mesa, pago, monkeypatch):
    """No se sabe si la recibió: se le repite la misma, con la misma referencia, para que no devuelva dos veces."""
    if not getattr(mesa, "recibe_devoluciones", True):
        pytest.skip("Esta pasarela no recibe devoluciones: su prueba dice qué pasa.")
    _llega(cliente, mesa.aviso("ev-1", pago, "aprobado", 79_000))
    codigo = db.scalar(select(Devolucion.codigo))
    for quien in (esc.eq.sofia, esc.eq.daniel):
        r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json={})
        assert r.status_code == 200, r.text
    with monkeypatch.context() as m:
        mesa.se_cae(m)
        assert ordenes.enviar(db) == 0
    referencia = db.scalar(select(OrdenDinero.referencia))
    _adelantar()
    assert ordenes.enviar(db) == 1 and ordenes.enviar(db) == 0
    db.expire_all()
    assert list(db.scalars(select(OrdenDinero.referencia))) == [referencia]
    a.libro_cuadra(db)


def test_pasarela_respuesta_desconocida(cliente, db, mesa, pago):
    r = _llega(cliente, mesa.aviso_desconocido("ev-1", pago))
    assert r.status_code < 500, r.text
    mesa.dice(pago, "algo_nuevo")
    _pasa_el_tiempo(db, pago)
    assert pendientes.preguntar(db) == 0
    assert _quedo(db, pago) == ("pendiente", 0, [])
    mesa.dice(pago, "rechazado")  # y no deja trabado el pago
    _pasa_el_tiempo(db, pago)
    assert pendientes.preguntar(db) == 1 and _quedo(db, pago) == ("rechazado", 0, [])


# ---- Bancos -------------------------------------------------------------------------------------------------------


@pytest.fixture(params=sorted(set(proveedores.BANCOS) | set(mesas.BANCOS)))
def mesa_banco(request, por_pagar, monkeypatch):
    m = mesas.BANCOS[request.param]
    m.limpiar()
    monkeypatch.setitem(proveedores.BANCOS, "prueba", BancoDePrueba)
    monkeypatch.setattr(obtener_settings(), "banco", request.param)
    yield m
    m.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))


@pytest.fixture
def aprobado(cliente, db, por_pagar, mesa_banco) -> Desembolso:
    esc, url = por_pagar
    r = cliente.post(f"{url}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 200, r.text
    db.expire_all()
    return db.scalar(select(Desembolso))


@pytest.fixture
def enviado(db, aprobado) -> Desembolso:
    assert ordenes.enviar(db) == 1
    db.expire_all()
    return aprobado


def _avisa(cliente, correo):
    cuerpo, cabeceras = correo
    return cliente.post("/dinero/avisos/banco", content=cuerpo, headers=cabeceras)


def _salio(db, d) -> tuple[str, bool]:
    """(estado del pago al rifador, si el libro dice que salió del banco, una sola vez)"""
    db.expire_all()
    a.libro_cuadra(db)
    saldo = a.saldo(db, "banco_clover", d.rifa_id)
    assert saldo in (0, -d.valor)
    return d.estado, saldo != 0


def test_banco_aviso_repetido(cliente, db, mesa_banco, enviado):
    correo = mesa_banco.aviso("m-1", enviado.referencia_banco, "pagada", enviado.valor)
    assert _avisa(cliente, correo).json()["efecto"] == "desembolso_transferido"
    for _ in range(3):
        r = _avisa(cliente, correo)
        assert r.status_code == 200 and r.json()["duplicado"] is True, r.text
    assert _salio(db, enviado) == ("transferido", True)


@pytest.mark.parametrize(
    ("orden", "queda"),
    [(("pagada", "devuelta"), ("transferido", True)), (("devuelta", "pagada"), ("devuelto_banco", False))],
)
def test_banco_avisos_desordenados(cliente, db, mesa_banco, enviado, orden, queda):
    for i, resultado in enumerate(orden):
        correo = mesa_banco.aviso(f"m-{i}", enviado.referencia_banco, resultado, enviado.valor)
        assert _avisa(cliente, correo).status_code == 200
    assert _salio(db, enviado) == queda


def test_banco_firma_falsa(cliente, db, mesa_banco, enviado):
    verdadero = mesa_banco.aviso("m-1", enviado.referencia_banco, "pagada", enviado.valor)
    for falso in _falsas(*verdadero):
        r = _avisa(cliente, falso)
        assert r.status_code == 401 and r.json()["error"]["codigo"] == "FIRMA_INVALIDA", r.text
    assert _salio(db, enviado) == ("en_transferencia", False)
    assert _avisa(cliente, verdadero).json()["efecto"] == "desembolso_transferido"


@pytest.mark.parametrize("cambio", [-1, 1])
def test_banco_otro_valor(cliente, db, mesa_banco, enviado, cambio):
    correo = mesa_banco.aviso("m-1", enviado.referencia_banco, "pagada", enviado.valor + cambio)
    assert _avisa(cliente, correo).json()["efecto"] == "por_revisar"
    assert _salio(db, enviado) == ("en_transferencia", False)


def test_banco_no_contesta(db, mesa_banco, aprobado, monkeypatch):
    with monkeypatch.context() as m:
        mesa_banco.se_cae(m)
        assert ordenes.enviar(db) == 0
    referencia = db.scalar(select(OrdenDinero.referencia))
    _adelantar()
    assert ordenes.enviar(db) == 1
    db.expire_all()
    assert list(db.scalars(select(OrdenDinero.referencia))) == [referencia]  # la misma orden, no otra
    mesa_banco.dice(referencia, "pagada", aprobado.valor)
    _adelantar()
    with monkeypatch.context() as m:
        mesa_banco.se_cae(m)
        assert ordenes.preguntar(db) == 0 and _salio(db, aprobado) == ("en_transferencia", False)
    _adelantar()
    assert ordenes.preguntar(db) == 1 and _salio(db, aprobado) == ("transferido", True)


def test_banco_respuesta_desconocida(cliente, db, mesa_banco, enviado):
    ref = enviado.referencia_banco
    assert _avisa(cliente, mesa_banco.aviso_desconocido("m-1", ref, enviado.valor)).status_code < 500
    mesa_banco.dice(ref, "en_estudio", enviado.valor)
    _adelantar()
    assert ordenes.preguntar(db) == 0 and _salio(db, enviado) == ("en_transferencia", False)
    mesa_banco.dice(ref, "pagada", enviado.valor)
    _adelantar()
    assert ordenes.preguntar(db) == 1 and _salio(db, enviado) == ("transferido", True)
