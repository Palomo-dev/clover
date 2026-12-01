"""Declaración del módulo «asistente» (Asistente).

Alcance: C30, C31, R27, R28 y A16. Sin modelo externo: en ensayo las respuestas son simuladas y deterministas.

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md.
"""

from app.core.modulos import Modulo


def _al_iniciar() -> None:
    """Suscripciones a eventos, proveedores, propósitos de archivo, acciones de doble aprobación. Idempotente."""


MODULO = Modulo(
    nombre="asistente",
    descripcion="Asistente",
    routers=[],
    al_iniciar=_al_iniciar,
)
