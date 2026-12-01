"""Declaración del módulo «social_contenido» (Social: contenido).

Alcance: C17, C18, R20, R21, A13, C19, C21–C23, C20 y R26.

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md.
"""

from app.core.modulos import Modulo


def _al_iniciar() -> None:
    """Suscripciones a eventos, proveedores, propósitos de archivo, acciones de doble aprobación. Idempotente."""


MODULO = Modulo(
    nombre="social_contenido",
    descripcion="Social: contenido",
    routers=[],
    al_iniciar=_al_iniciar,
)
