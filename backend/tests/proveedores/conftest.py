from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.dinero_entrega import proveedores
from app.modulos.pagos import pasarela
from app.modulos.rifadores import boveda
from app.modulos.rifadores.modelos import CuentaBancaria
from tests.dinero_entrega import ayudas as a
from tests.proveedores.falsos import BancoDePrueba, PasarelaDePrueba


@pytest.fixture
def esc(cliente, db):
    """Una rifa publicada, sin compras."""
    return a.escenario(cliente, db, vendidos_extra=0)


@pytest.fixture
def otra_pasarela(esc, monkeypatch):
    """Clover trabajando con una pasarela que no es la simulada, elegida por configuración."""
    PasarelaDePrueba.limpiar()
    monkeypatch.setitem(pasarela.PROVEEDORES, "prueba", PasarelaDePrueba)
    monkeypatch.setattr(obtener_settings(), "pasarela", "prueba")
    yield PasarelaDePrueba
    PasarelaDePrueba.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))


@pytest.fixture
def por_pagar(cliente, db):
    """Un pago a un rifador, pedido y listo para que alguien lo apruebe."""
    esc = a.escenario(cliente, db, vendidos_extra=10)
    cuenta = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == esc.rifador.u.id))
    cuenta.boveda_ref = boveda.guardar(db, esc.rifador.u.id, "000000004321")
    db.commit()
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    a.liquidar(cliente, esc)
    url = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}"
    assert cliente.post(f"{url}/solicitud", headers=esc.eq.camila.h).status_code == 200
    return esc, url


@pytest.fixture
def otro_banco(por_pagar, monkeypatch):
    BancoDePrueba.limpiar()
    monkeypatch.setitem(proveedores.BANCOS, "prueba", BancoDePrueba)
    monkeypatch.setattr(obtener_settings(), "banco", "prueba")
    yield BancoDePrueba
    BancoDePrueba.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))
