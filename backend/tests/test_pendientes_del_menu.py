"""El número del menú es el de la pantalla: la cola cuenta lo mismo que se ve al abrirla."""

import uuid
from datetime import date, timedelta

import pytest

from app.core import reloj
from app.modulos.sorteos.modelos import Duda, Sorteo
from tests import fabricas
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador, en_bogota, ir_a
from tests.test_sorteos import _sesion_larga


@pytest.fixture(autouse=True)
def _reloj_y_sesiones(monkeypatch, cliente):  # el cliente, al arrancar, pone el reloj en hora: va primero
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)
    ir_a(en_bogota(date(2026, 12, 28), "10:00"))


def _sorteo(db, rifa, dias: int, intento: int = 1, **campos) -> Sorteo:
    s = Sorteo(
        id=uuid.uuid4(),
        rifa_id=rifa.id,
        intento=intento,
        loteria_codigo="medellin",
        fecha_sorteo=reloj.ahora() + timedelta(days=dias),
        cifras=3,
        **{"estado": "programado", **campos},
    )
    db.add(s)
    return s


def test_sorteos_cuenta_lo_que_espera_a_una_persona(cliente, db):
    rifador, _ = crear_rifador(db)
    _, t = crear_admin(db)
    h = cabeceras(t)
    a6 = lambda: cliente.get("/admin/pendientes", headers=h).json()["A6"]  # noqa: E731

    def rifa(estado, nombre, **campos):
        return crear_rifa(db, rifador, estado=estado, nombre=nombre, **campos)

    # Nada que hacer: todavía no juega, Clover sigue leyendo la página, ya se confirmó.
    _sorteo(db, rifa("ventas_cerradas", "Por jugar"), 3)
    _sorteo(db, rifa("ventas_cerradas", "Leyendo"), -1)
    _sorteo(db, rifa("sorteada", "Lista"), -9, estado="confirmado")
    # No se vendió el ganador, y ya tiene su segundo sorteo programado.
    otra_vez = rifa("ganador_no_vendido", "Se sortea de nuevo")
    _sorteo(db, otra_vez, -9, estado="confirmado")
    _sorteo(db, otra_vez, 5, intento=2)
    db.commit()
    assert a6() == {"pendientes": 0, "vencen_hoy": 0, "vencidos": 0, "mas_antiguo": None}

    # Con duda decide una persona, y el plazo es el mediodía siguiente.
    _sorteo(db, rifa("ventas_cerradas", "Con duda"), -1, duda=Duda.SIN_LECTURA, duda_desde=reloj.ahora())
    db.commit()
    x = a6()
    assert (x["pendientes"], x["vencen_hoy"], x["vencidos"]) == (1, 1, 0) and x["mas_antiguo"].startswith("2026-12-27")

    # El ganador no se vendió y falta la fecha nueva.
    _sorteo(db, rifa("ganador_no_vendido", "Sin fecha"), -2, estado="confirmado")
    db.commit()
    assert a6()["pendientes"] == 2

    # Un cambio de fecha que espera la segunda firma, aunque la rifa siga en venta.
    en_venta = rifa("en_venta", "Con cambio pedido", fecha_sorteo=date(2027, 1, 15))
    db.commit()
    assert a6()["pendientes"] == 2
    r = cliente.post(
        f"/admin/rifas/{en_venta.codigo}/fecha-sorteo/pedido",
        headers=h,
        json={"fecha": "2027-01-22", "motivo": "La lotería aplazó su sorteo una semana", "acto": "Acto 0412 de 2026"},
    )
    assert r.status_code == 201, r.text
    assert a6()["pendientes"] == 3


def test_autorizaciones_cuenta_lo_que_muestra_su_cola(cliente, db):
    rifador, _ = crear_rifador(db)
    _, t = crear_admin(db)
    for estado, nivel in (("aprobada", "cinco_garantias"), ("radicada", "cinco_garantias"), ("aprobada", "verificada")):
        crear_rifa(db, rifador, estado=estado, nivel=nivel, nombre=f"Moto {estado} {nivel}")
    db.commit()
    cola = cliente.get("/admin/tramites", headers=cabeceras(t)).json()
    a5 = cliente.get("/admin/pendientes", headers=cabeceras(t)).json()["A5"]
    assert a5["pendientes"] == cola["total"] == 2 and a5["mas_antiguo"]
