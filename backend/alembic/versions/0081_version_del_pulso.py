"""El pulso del en vivo lleva versión: lo que se quita en una copia de la API no reaparece desde otra.

Va aparte de la 0080 porque esa ya está aplicada en bases de ensayo. La versión anterior de la API sigue sirviendo.

Revisión: 0081
Anterior: 0080
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0081"
down_revision: str | None = "0080"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("viv_medidas", sa.Column("version", sa.Integer(), server_default="0", nullable=False))


def downgrade() -> None:
    op.drop_column("viv_medidas", "version")
