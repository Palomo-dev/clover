"""El resultado de la lotería es un hecho: si el operador no responde, se confirma igual y se le insiste hasta que lo
reciba, siempre con la misma referencia para que no lo anote dos veces."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.operador import servicio as operador
from app.modulos.operador.adaptadores import OperadorSimulado
from app.modulos.operador.modelos import TramiteOperador
from app.modulos.rifas.modelos import Rifa
from app.modulos.sorteos.modelos import ReporteVentas
from tests.fabricas import cabeceras, crear_usuario, ir_a, vender
from tests.test_panel_fase2_a6 import _pedir_correccion
from tests.test_sorteos import (  # noqa: F401
    _capturar,
    _cerrar,
    _confirmar,
    _equipo,
    _jugar,
    _rifa,
    _sesiones_largas,
)

CAIDO = ErrorClover("OPERADOR_SIN_RESPUESTA", "El operador no respondió.", 503)


@pytest.fixture
def red(monkeypatch):
    """El operador falla con `error` mientras lo haya. Guarda lo que recibió bien."""
    estado: dict = {"error": CAIDO, "recibidas": [], "intentos": 0}
    registrar = OperadorSimulado.registrar_resultado

    def _registrar(self, datos):
        estado["intentos"] += 1
        if estado["error"]:
            raise estado["error"]
        estado["recibidas"].append(datos)
        return registrar(self, datos)

    monkeypatch.setattr(OperadorSimulado, "registrar_resultado", _registrar)
    return estado


def _listo(cliente, db):
    eq = _equipo(db)
    rifa, _, _ = _rifa(db)
    laura, _ = crear_usuario(db)
    vender(db, rifa, [427, 12], laura)
    vender(db, rifa, [985], crear_usuario(db)[0])
    cierre = _cerrar(cliente, rifa, eq.t_fuente1)
    ir_a(rifa.fecha_sorteo + timedelta(minutes=41))
    return eq, rifa, cierre["sorteo_id"]


def _tramites(db) -> list[TramiteOperador]:
    db.expire_all()
    q = select(TramiteOperador).where(TramiteOperador.tipo == "registrar_resultado")
    return list(db.scalars(q.order_by(TramiteOperador.creado_en)))


def _pasar(**cuanto) -> None:
    ir_a(reloj.ahora() + timedelta(**cuanto))


@pytest.mark.parametrize("error", [CAIDO, TimeoutError("sin respuesta")], ids=["503", "red"])
def test_el_resultado_se_confirma_y_se_insiste(cliente, db, red, error):
    red["error"] = error
    eq, rifa, sid = _listo(cliente, db)
    r = _jugar(cliente, sid, eq, "5427")
    assert r["estado"] == "confirmado" and r["numero_ganador"] == "0427"
    assert "operador" in r["mensaje"]
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "sorteada"
    [t] = _tramites(db)
    assert (t.estado, t.intentos) == ("fallido", 1)
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "sorteo.registro_fallido")) is not None

    assert operador.insistir(db) == 0 and red["intentos"] == 1  # todavía no le toca
    _pasar(minutes=2)
    assert operador.insistir(db) == 0 and red["intentos"] == 2  # sigue caído: espera más
    _pasar(minutes=2)
    assert operador.insistir(db) == 0 and red["intentos"] == 2
    red["error"] = None
    _pasar(minutes=5)
    assert operador.insistir(db) == 1
    [t] = _tramites(db)
    assert t.estado == "aprobado" and t.radicado.startswith("RAD-SIM-") and t.proximo_en is None
    assert [(d["numero_ganador"], d["referencia"]) for d in red["recibidas"]] == [("0427", f"{rifa.codigo}-1")]
    _pasar(days=3)
    assert operador.insistir(db) == 0 and len(red["recibidas"]) == 1


def test_no_se_rinde_y_avisa_en_la_bitacora_una_vez(cliente, db, red):
    eq, _, sid = _listo(cliente, db)
    _jugar(cliente, sid, eq, "5427")
    for _ in range(12):
        ir_a(_tramites(db)[0].proximo_en + timedelta(seconds=1))
        operador.insistir(db)
    assert red["intentos"] == 13
    avisos = select(EventoAuditoria).where(EventoAuditoria.accion == "operador.no_responde")
    assert len(list(db.scalars(avisos))) == 1
    red["error"] = None
    _pasar(days=1)
    assert operador.insistir(db) == 1


def test_una_correccion_reemplaza_al_envio_que_esperaba(cliente, db, red):
    eq, rifa, sid = _listo(cliente, db)
    _jugar(cliente, sid, eq, "5427")
    pedido = _pedir_correccion(cliente, sid, eq.t_fuente1, "4985")
    assert pedido.status_code in (200, 201, 202), pedido.text
    red["error"] = None
    r = cliente.post(
        f"/admin/sorteos/{sid}/correccion/aprobacion", headers=cabeceras(eq.t_fuente2), json={"reviso_evidencias": True}
    )
    assert r.status_code == 200, r.text
    _pasar(days=1)
    assert operador.insistir(db) == 0  # el viejo ya no sale: diría un ganador que no es
    [d] = red["recibidas"]
    assert d["numero_ganador"] == "0985" and d["correccion"] and d["referencia"].startswith(f"{rifa.codigo}-1-")


def test_el_reporte_previo_tambien_se_insiste_solo(cliente, db, monkeypatch):
    """Las ventas se cierran igual; el reporte sale cuando el operador vuelve, sin que nadie toque el botón."""
    caido, recibidas = [True], []
    reportar = OperadorSimulado.reportar_boleteria

    def _reportar(self, datos):
        if caido:
            raise CAIDO
        recibidas.append(datos)
        return reportar(self, datos)

    monkeypatch.setattr(OperadorSimulado, "reportar_boleteria", _reportar)
    eq, rifa, _ = _listo(cliente, db)
    url = f"/admin/rifas/{rifa.codigo}/reporte-previo"

    def rep():
        db.expire_all()
        return db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == rifa.id))

    assert rep().radicado_operador is None
    r = cliente.post(url, headers=cabeceras(eq.t_fuente1))  # a mano también se puede: reemplaza al que esperaba
    assert r.status_code == 200 and r.json()["enviado_al_operador"] is False
    caido.clear()
    _pasar(minutes=2)
    assert operador.insistir(db) == 1
    assert rep().radicado_operador.startswith("RAD-SIM-")
    [d] = recibidas
    assert d["vendidos"] == 3 and d["referencia"] == f"{rifa.codigo}-previo"
    r = cliente.post(url, headers=cabeceras(eq.t_fuente1))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "REPORTE_YA_ENVIADO"
    _pasar(days=1)
    assert operador.insistir(db) == 0 and len(recibidas) == 1
