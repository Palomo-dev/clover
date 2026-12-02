"""Une la cadena del núcleo con la rama del módulo integrado `social_contenido` (no cambia el esquema).

La cabeza del núcleo era `0013` (merge de `soporte_control`); la rama `social_contenido` cuelga de `0007`.

Revisión: 0014
Anterior: 0013, social_contenido_0001
"""

from collections.abc import Sequence

revision: str = "0014"
down_revision: str | tuple[str, ...] | None = ("0013", "social_contenido_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
