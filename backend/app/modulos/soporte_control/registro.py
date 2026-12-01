"""Declaración del módulo «soporte_control» (Soporte y control).

Alcance: A9, C16 (reclamos), R18 (soporte), A11 (escritura de permisos) y A12.

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md.
"""

from app.core.modulos import Modulo


def _al_iniciar() -> None:
    """Suscripciones a eventos, proveedores, propósitos de archivo, acciones de doble aprobación. Idempotente."""


MODULO = Modulo(
    nombre="soporte_control",
    descripcion="Soporte y control",
    routers=[],
    al_iniciar=_al_iniciar,
)
