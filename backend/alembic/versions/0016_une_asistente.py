"""Une la cadena del núcleo con la rama del módulo integrado `asistente` (no cambia el esquema).

La cabeza del núcleo era `0015` (merge de `social_mensajes`); la rama `asistente` cuelga de `0007`.

Revisión: 0016
Anterior: 0015, asistente_0001
"""

from collections.abc import Sequence

revision: str = "0016"
down_revision: str | tuple[str, ...] | None = ("0015", "asistente_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
