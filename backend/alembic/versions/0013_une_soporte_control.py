"""Une la cadena del núcleo con la rama del módulo integrado `soporte_control` (no cambia el esquema).

La cabeza del núcleo era `dinero_entrega_0002` (revisión del módulo integrado `dinero_entrega`, colgada de `0012`);
la rama `soporte_control` cuelga de `0007`.

Revisión: 0013
Anterior: dinero_entrega_0002, soporte_control_0001
"""

from collections.abc import Sequence

revision: str = "0013"
down_revision: str | tuple[str, ...] | None = ("dinero_entrega_0002", "soporte_control_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
