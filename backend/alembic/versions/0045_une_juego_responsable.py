"""Une la cadena del núcleo con la rama del módulo integrado `juego_responsable` (no cambia el esquema).

La cabeza del núcleo era `0044`; la rama `juego_responsable` cuelga de `0042` y llega hasta `juego_responsable_0001`.

Revisión: 0045
Anterior: 0044, juego_responsable_0001
"""

from collections.abc import Sequence

revision: str = "0045"
down_revision: str | tuple[str, ...] | None = ("0044", "juego_responsable_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
