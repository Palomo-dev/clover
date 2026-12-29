from collections.abc import Iterator

import pytest

from app.modulos.regalos.lector import simulado
from app.modulos.transparencia import adaptadores


@pytest.fixture(autouse=True)
def _limpios() -> Iterator[None]:
    adaptadores.restablecer()
    simulado.limpiar()
    yield
    adaptadores.restablecer()
    simulado.limpiar()
