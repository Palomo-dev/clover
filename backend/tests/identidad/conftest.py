from collections.abc import Iterator

import pytest

from app.core.config import obtener_settings
from app.modulos.identidad import lectura


@pytest.fixture
def de_verdad(monkeypatch) -> Iterator[None]:  # type: ignore[no-untyped-def]
    """El lector y el comparador propios, no los simulados del resto de las pruebas."""
    monkeypatch.setattr(obtener_settings(), "lector_documento", "propio")
    monkeypatch.setattr(obtener_settings(), "identidad", "propio")
    lectura.olvidar()
    yield
    lectura.olvidar()
