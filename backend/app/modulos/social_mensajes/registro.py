"""Declaración del módulo «social_mensajes» (Social: mensajes).

Alcance: C24–C28, R22–R25, C29, A14 y A15.

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md.
"""

from app.core.modulos import Modulo


def _al_iniciar() -> None:
    """Suscripciones a eventos, proveedores, propósitos de archivo, acciones de doble aprobación. Idempotente."""


MODULO = Modulo(
    nombre="social_mensajes",
    descripcion="Social: mensajes",
    routers=[],
    al_iniciar=_al_iniciar,
)
