"""Paso sin cambios: deja la cadena del núcleo después de la entrega por premio.

`dinero_entrega_0003` depende de la tabla `premios_rifa` (0022). Con esta revisión, la próxima migración del núcleo
queda después de las dos y la historia sigue siendo una sola línea.

Revisión: 0023
Anterior: dinero_entrega_0003
"""

from collections.abc import Sequence

revision: str = "0023"
down_revision: str | None = "dinero_entrega_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
