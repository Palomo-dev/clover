"""Une la cadena del núcleo con la rama del módulo integrado `dinero_entrega` (no cambia el esquema).

Desde aquí la rama `dinero_entrega` es parte de la historia del núcleo: su carpeta de migraciones se carga siempre
porque el módulo está en INTEGRADOS.

Revisión: 0009
Anterior: 0008, dinero_entrega_0001
"""

from collections.abc import Sequence

revision: str = "0009"
down_revision: str | tuple[str, ...] | None = ("0008", "dinero_entrega_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
