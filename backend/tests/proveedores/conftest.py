from datetime import timedelta

import pytest

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.pagos import pasarela
from tests.dinero_entrega import ayudas as a
from tests.proveedores.falsos import PasarelaDePrueba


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
