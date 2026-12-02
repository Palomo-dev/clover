"""Arnés de las pruebas de social_mensajes (agregado por la integradora al integrar el módulo).

El módulo se construyó con el sustituto de `relaciones` (todos pueden escribir, nadie sigue a nadie). Integrado junto
a `social_contenido`, el proveedor real aplica «Quién puede escribirte» (un comprador, por defecto, solo recibe de
quien él sigue), y las escenas de estas pruebas no crean seguimientos. Para que cada prueba siga probando la lógica
del módulo, aquí `relaciones` vuelve al sustituto, salvo en las pruebas marcadas `relaciones_reales`
(`test_integracion.py`), que prueban el módulo con el proveedor real.
"""

from collections.abc import Iterator

import pytest

from app.core import proveedores


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "relaciones_reales: usa el proveedor `relaciones` real (social_contenido)")


@pytest.fixture(autouse=True)
def _relaciones_sustituto(request: pytest.FixtureRequest) -> Iterator[None]:
    if request.node.get_closest_marker("relaciones_reales"):
        yield
        return
    anterior = proveedores._registrados.pop("relaciones", None)
    try:
        yield
    finally:
        if anterior is not None:
            proveedores.registrar("relaciones", anterior)
