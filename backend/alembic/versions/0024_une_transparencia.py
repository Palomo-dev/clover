"""Une la cadena del núcleo con la rama del módulo integrado `transparencia` (no cambia el esquema).

La cabeza del núcleo era `0023`; la rama `transparencia` cuelga de `0015` y llega hasta `transparencia_0002`.

Revisión: 0024
Anterior: 0023, transparencia_0002
"""

from collections.abc import Sequence

revision: str = "0024"
down_revision: str | tuple[str, ...] | None = ("0023", "transparencia_0002")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
