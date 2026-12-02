from collections.abc import Iterator

import pytest

from app.modulos.transparencia import adaptadores


@pytest.fixture(autouse=True)
def _adaptadores_limpios() -> Iterator[None]:
    adaptadores.restablecer()
    yield
    adaptadores.restablecer()
