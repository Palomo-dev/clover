"""Une la cadena del núcleo con la rama del módulo integrado `piloto` (no cambia el esquema).

Revisión: 0011
Anterior: 0010, piloto_0001
"""

from collections.abc import Sequence

revision: str = "0011"
down_revision: str | tuple[str, ...] | None = ("0010", "piloto_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
