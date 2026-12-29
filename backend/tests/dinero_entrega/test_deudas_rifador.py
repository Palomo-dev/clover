"""A10 (revisión de dinero, 2026-12): lo que se devuelve cuando al rifador ya se le pagó, o lo que no alcanza a cubrir
su pago, queda como saldo a su cargo y se descuenta una sola vez del pago siguiente."""

from dataclasses import replace

from sqlalchemy import select

from app.modulos.dinero_entrega import desembolsos, libro
from app.modulos.dinero_entrega.modelos import Desembolso
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a
from tests.dinero_entrega.test_fallas_devoluciones import _boletos, _pagar, _pedir


def _hasta_liquidar(cliente, db, esc):
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    return a.liquidar(cliente, esc)


def _pagado(cliente, db, esc) -> int:
    url = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}"
    assert cliente.post(f"{url}/solicitud", headers=esc.eq.camila.h).status_code == 200
    d = cliente.post(f"{url}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True}).json()
    assert a.aviso_banco(cliente, d["movimiento"], esc.eq.camila).json()["efecto"] == "desembolso_transferido"
    return d["valor"]


def _otra_rifa(cliente, db, esc):
    """La siguiente rifa del mismo rifador, vendida."""
    rifa = f.crear_rifa(db, esc.rifador.u, estado="en_venta")
    db.commit()
    laura = a.Persona(*f.crear_usuario(db, nombres="Ana", apellidos="Restrepo", documento="1000004822"))
    pago = a.comprar(cliente, db, rifa, laura, [427])
    otro, _ = f.crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    f.vender_masivo(db, rifa, 10, otro, excepto={427})
    return replace(esc, rifa=rifa, pago=pago, laura=laura)


def _desembolso(db, esc) -> Desembolso:
    db.expire_all()
    return db.scalar(select(Desembolso).where(Desembolso.rifa_id == esc.rifa.id))


def _deudas(cliente, esc) -> list[dict]:
    r = cliente.get("/admin/finanzas/deudas-rifadores", headers=esc.eq.camila.h)
    assert r.status_code == 200, r.text
    return r.json()["items"]


def test_devuelto_despues_de_pagar_se_descuenta_del_siguiente_una_vez(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    aparte = a.comprar(cliente, db, esc.rifa, esc.laura, [700])
    _hasta_liquidar(cliente, db, esc)
    _pagado(cliente, db, esc)
    _pagar(cliente, esc, _pedir(cliente, esc, _boletos(db, aparte)).json()["id"])
    # Queda a cargo del rifador, a la vista de Finanzas, y las cuentas de esa rifa cierran en cero.
    assert a.saldo(db, "rifador_por_pagar", esc.rifa.id) == 0
    assert a.saldo(db, "deudas_de_rifadores") == 80_000
    (deuda,) = _deudas(cliente, esc)
    assert (deuda["valor"], deuda["saldo"], deuda["rifa"]) == (80_000, 80_000, esc.rifa.codigo)
    resumen = cliente.get("/admin/finanzas/resumen", headers=esc.eq.camila.h).json()
    assert resumen["deudas_rifadores"] == {"cantidad": 1, "saldo": 80_000}

    esc2 = _otra_rifa(cliente, db, esc)
    liq = _hasta_liquidar(cliente, db, esc2)
    r17 = cliente.get(f"/rifador/rifas/{esc2.rifa.codigo}/desembolso", headers=esc.rifador.h).json()
    assert r17["desembolso"] == liq["desembolso"] - 80_000
    assert [x["valor"] for x in r17["descuentos"]] == [80_000] and esc.rifa.codigo in r17["descuentos"][0]["concepto"]
    det = cliente.get(f"/admin/finanzas/desembolsos/{esc2.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert det["liquidacion"]["saldos_de_otras_rifas"] == 80_000
    assert det["liquidacion"]["contracargos_y_devoluciones"] == 0
    assert _pagado(cliente, db, esc2) == liq["desembolso"] - 80_000
    for rifa_id in (esc.rifa.id, esc2.rifa.id):
        assert a.saldo(db, "rifador_por_pagar", rifa_id) == 0
    assert a.saldo(db, "deudas_de_rifadores") == 0
    assert _deudas(cliente, esc)[0]["saldo"] == 0
    a.libro_cuadra(db)


def test_lo_que_no_alcanza_a_cubrir_el_pago_no_se_pierde(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    _hasta_liquidar(cliente, db, esc)
    d = desembolsos.asegurar(db, esc.rifa)
    total = d.valor + 50_000
    for _ in range(2):  # repetirlo no descuenta de nuevo
        lineas = [(libro.RIFADOR_POR_PAGAR, total, 0), (libro.DEVOLUCIONES_POR_PAGAR, 0, total)]
        libro.asentar_una_vez(db, "devolucion:X:aprobada", "Prueba", lineas, rifa_id=esc.rifa.id)
        assert desembolsos.descontar(db, esc.rifa, "devolucion:X", total, "Devolución X") is True
    db.commit()
    assert _desembolso(db, esc).valor == 0
    assert [x["valor"] for x in _desembolso(db, esc).ajustes] == [total - 50_000]
    assert a.saldo(db, "rifador_por_pagar", esc.rifa.id) == 0
    assert [x["saldo"] for x in _deudas(cliente, esc)] == [50_000]
    a.libro_cuadra(db)


def test_una_deuda_grande_se_reparte_en_varios_pagos(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    _hasta_liquidar(cliente, db, esc)
    _pagado(cliente, db, esc)
    esc2 = _otra_rifa(cliente, db, esc)
    liq2 = _hasta_liquidar(cliente, db, esc2)
    assert desembolsos.asegurar(db, esc2.rifa).valor == liq2["desembolso"]
    db.commit()
    # La deuda nace cuando el siguiente pago ya está por salir: también se descuenta de ese.
    total = liq2["desembolso"] + 30_000
    lineas = [(libro.RIFADOR_POR_PAGAR, total, 0), (libro.DEVOLUCIONES_POR_PAGAR, 0, total)]
    libro.asentar_una_vez(db, "devolucion:Y:aprobada", "Prueba", lineas, rifa_id=esc.rifa.id)
    desembolsos.descontar(db, esc.rifa, "devolucion:Y", total, "Devolución Y")
    db.commit()
    assert _desembolso(db, esc2).valor == 0
    assert a.saldo(db, "deudas_de_rifadores") == 30_000
    assert a.saldo(db, "rifador_por_pagar", esc2.rifa.id) == 0
    a.libro_cuadra(db)


def test_no_se_toca_el_pago_mientras_el_premio_no_se_entregue(cliente, db):
    """Ese dinero responde primero por su propio premio."""
    esc = a.escenario(cliente, db, vendidos_extra=10)
    _hasta_liquidar(cliente, db, esc)
    _pagado(cliente, db, esc)
    esc2 = _otra_rifa(cliente, db, esc)
    a.sortear(cliente, db, esc2)
    liq = a.liquidar(cliente, esc2)
    lineas = [(libro.RIFADOR_POR_PAGAR, 80_000, 0), (libro.DEVOLUCIONES_POR_PAGAR, 0, 80_000)]
    libro.asentar_una_vez(db, "devolucion:Z:aprobada", "Prueba", lineas, rifa_id=esc.rifa.id)
    desembolsos.descontar(db, esc.rifa, "devolucion:Z", 80_000, "Devolución Z")
    desembolsos.asegurar(db, esc2.rifa)
    db.commit()
    d = _desembolso(db, esc2)
    assert (d.estado, d.valor) == ("retenido_entrega", liq["desembolso"])
    a.hasta_acta(cliente, db, esc2)
    a.cerrar_entrega(cliente, esc2)
    d = _desembolso(db, esc2)
    assert (d.estado, d.valor) == ("por_pedir", liq["desembolso"] - 80_000)
    a.libro_cuadra(db)
