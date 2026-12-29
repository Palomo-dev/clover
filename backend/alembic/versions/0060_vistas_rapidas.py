"""Los videos que la persona pasó en menos de 3 segundos se guardan aparte: no cuentan como vistas.

Revisión: 0060
Anterior: 0059
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0060"
down_revision: str | None = "0059"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("soc_vistas", sa.Column("rapida", sa.Boolean(), server_default="false", nullable=False))


def downgrade() -> None:
    op.drop_column("soc_vistas", "rapida")
