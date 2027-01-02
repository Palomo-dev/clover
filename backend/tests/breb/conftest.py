import pytest

from app.core.config import obtener_settings
from app.modulos.breb import bancos, buzon, lector
from tests.breb import ayudas


@pytest.fixture(autouse=True)
def banco(monkeypatch):
    """Un banco que no existe, con su firma. En el producto no hay ninguno hasta tener un correo de verdad."""
    monkeypatch.setitem(bancos.FORMATOS, ayudas.EJEMPLO.clave, ayudas.EJEMPLO)
    monkeypatch.setattr(lector, "consultar_dns", ayudas.dns)


@pytest.fixture
def caja(tmp_path, monkeypatch):
    """El buzón: una carpeta, como en el computador."""
    monkeypatch.setenv("CLOVER_BREB_BUZON", f"carpeta:{tmp_path}")
    monkeypatch.setenv("CLOVER_BREB_DIRECCION", ayudas.DIRECCION)
    obtener_settings.cache_clear()
    buzon._armar.cache_clear()
    (tmp_path / "entrada").mkdir()
    yield ayudas.Caja(tmp_path)
    monkeypatch.undo()
    obtener_settings.cache_clear()


@pytest.fixture
def listo(db, caja):
    return ayudas.listo(db, caja)
