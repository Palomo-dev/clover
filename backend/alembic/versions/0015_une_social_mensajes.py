"""Une la cadena del núcleo con la rama del módulo integrado `social_mensajes` (no cambia el esquema).

La cabeza del núcleo era `0014` (merge de `social_contenido`); la rama `social_mensajes` cuelga de `0007`.

Revisión: 0015
Anterior: 0014, social_mensajes_0001
"""

from collections.abc import Sequence

revision: str = "0015"
down_revision: str | tuple[str, ...] | None = ("0014", "social_mensajes_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
