"""A3 (revisión de dinero, 2026-12): un contracargo de una compra de varios boletos. Total, parcial que dice el número y
parcial que no lo dice; antes y después de liquidar. Lo perdido se descuenta una sola vez y el libro cuadra."""

import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select

from app.core.db import nueva_sesion
from app.modulos.boletos.modelos import Boleto
from app.modulos.dinero_entrega import avisos, contracargos
from app.modulos.dinero_entrega.modelos import Contracargo
from app.modulos.dinero_entrega.proveedores import aviso_firmado
from tests.dinero_entrega import ayudas as a

COMPRA = [500, 501, 502]  # 3 boletos de $80.000 en un solo pago
CASOS = {
    "total": ({}, set(COMPRA), 240_000),
    "con_numero": ({"monto": 80_000, "numero": 501}, {501}, 80_000),
    "sin_numero": ({"monto": 80_000}, set(), 80_000),
    "numero_de_otra_compra": ({"monto": 80_000, "numero": 427}, set(), 80_000),
}


def _anulados(db) -> set[int]:
    db.expire_all()
    return set(db.scalars(select(Boleto.numero).where(Boleto.estado == "anulado")))


def _perder(cliente, esc, pago, datos: dict) -> dict:
    r = cliente.post(
        "/ensayo/pasarela/contracargos",
        headers=esc.eq.camila.h,
        json={"pago_referencia": pago.referencia, "referencia_contracargo": "CB-A3", **datos},
    )
    assert r.json()["efecto"] == "contracargo_registrado", r.text
    codigo = cliente.get("/admin/finanzas/contracargos", headers=esc.eq.camila.h).json()["items"][0]["id"]
    r = cliente.post(
        f"/ensayo/pasarela/contracargos/{codigo}/resultado", headers=esc.eq.camila.h, json={"resultado": "perdido"}
    )
    assert r.json()["efecto"] == "contracargo_perdido", r.text
    return cliente.get(f"/admin/finanzas/contracargos/{codigo}", headers=esc.eq.camila.h).json()


@pytest.mark.parametrize("cuando", ["antes", "despues"])
@pytest.mark.parametrize("caso", list(CASOS))
def test_contracargo_de_una_compra_de_varios(cliente, db, caso, cuando):
    datos, anulados, valor = CASOS[caso]
    esc = a.escenario(cliente, db, vendidos_extra=0)  # Laura tiene el 427, que gana
    pago = a.comprar(cliente, db, esc.rifa, esc.laura, COMPRA)
    if cuando == "antes":
        cc = _perder(cliente, esc, pago, datos)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    liq = a.liquidar(cliente, esc)
    if cuando == "despues":
        cc = _perder(cliente, esc, pago, datos)

    assert _anulados(db) == anulados
    assert cc["valor"] == valor and cc["boletos"] == sorted(anulados or COMPRA)
    assert (cc["revision"] == "parcial_sin_numero") is (not anulados)
    fuera = len(anulados) if cuando == "antes" else 0
    assert liq["ventas"] == (4 - fuera) * 80_000
    # Antes de liquidar, el boleto anulado ya no suma en las ventas: solo se descuenta lo que no cubrió ninguno.
    descuento = valor - fuera * 80_000
    ruta = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}"
    d = cliente.get(ruta, headers=esc.eq.camila.h).json()
    assert d["valor"] == liq["desembolso"] - descuento
    assert sum(x["valor"] for x in d["ajustes"]) == descuento

    cliente.post(f"{ruta}/solicitud", headers=esc.eq.camila.h)
    r = cliente.post(f"{ruta}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 200, r.text
    a.aviso_banco(cliente, r.json()["movimiento"], esc.eq.camila)
    for cuenta in ("custodia_compradores", "rifador_por_pagar", "contracargos_en_disputa", "perdidas_contracargos"):
        assert a.saldo(db, cuenta, esc.rifa.id) == 0, cuenta
    a.libro_cuadra(db)


def test_el_mismo_contracargo_dos_veces_a_la_vez(cliente, db, monkeypatch):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    db.commit()
    barrera = threading.Barrier(2)
    bloquear = contracargos.pagos.bloquear

    def _a_la_vez(*x):
        barrera.wait(timeout=30)
        return bloquear(*x)

    monkeypatch.setattr(contracargos.pagos, "bloquear", _a_la_vez)
    aviso = {
        "tipo": "contracargo",
        "pago_referencia": esc.pago.referencia,
        "referencia_contracargo": "CB-DOS",
        "monto": None,
    }

    def llegar(_: int) -> str:
        with nueva_sesion() as s:
            return avisos.procesar(s, "pasarela", *aviso_firmado(aviso))["efecto"]

    with ThreadPoolExecutor(2) as ex:
        assert sorted(ex.map(llegar, range(2))) == ["contracargo_registrado", "sin_cambios"]
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Contracargo)) == 1
    assert a.saldo(db, "contracargos_en_disputa", esc.rifa.id) == 80_000
    a.libro_cuadra(db)


def test_si_otra_persona_ya_decidio_el_error_lo_dice(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = a.comprar(cliente, db, esc.rifa, esc.laura, COMPRA)
    r = cliente.post(
        "/ensayo/pasarela/contracargos",
        headers=esc.eq.camila.h,
        json={"pago_referencia": pago.referencia, "referencia_contracargo": "CB-DOS"},
    )
    assert r.json()["efecto"] == "contracargo_registrado", r.text
    codigo = cliente.get("/admin/finanzas/contracargos", headers=esc.eq.camila.h).json()["items"][0]["id"]
    ruta = f"/admin/finanzas/contracargos/{codigo}"
    evidencia = {"evidencias": ["boleto_nominativo"]}
    assert cliente.post(f"{ruta}/respuesta", headers=esc.eq.camila.h, json=evidencia).status_code == 200
    r = cliente.post(f"{ruta}/respuesta", headers=esc.eq.daniel.h, json=evidencia)
    assert r.status_code == 409, r.text
    assert r.json()["error"]["mensaje"] == "Camila R. ya decidió este caso. Actualiza la página para verlo."


def test_dos_contracargos_del_mismo_pago_no_descuentan_mas_de_lo_pagado(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = a.comprar(cliente, db, esc.rifa, esc.laura, COMPRA)
    for ref, datos in (("CB-1", {"monto": 80_000, "numero": 500}), ("CB-2", {})):
        cliente.post(
            "/ensayo/pasarela/contracargos",
            headers=esc.eq.camila.h,
            json={"pago_referencia": pago.referencia, "referencia_contracargo": ref, **datos},
        )
    for x in cliente.get("/admin/finanzas/contracargos", headers=esc.eq.camila.h).json()["items"]:
        cliente.post(
            f"/ensayo/pasarela/contracargos/{x['id']}/resultado", headers=esc.eq.camila.h, json={"resultado": "perdido"}
        )
    assert _anulados(db) == set(COMPRA)
    assert a.saldo(db, "custodia_compradores", esc.rifa.id) == -80_000  # queda el boleto 427
    assert a.saldo(db, "perdidas_contracargos", esc.rifa.id) == 80_000
    a.libro_cuadra(db)
