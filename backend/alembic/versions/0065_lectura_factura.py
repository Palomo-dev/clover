"""Lo que se leyó de la factura de un premio y cómo quedó frente a lo que escribió quien rifa.

Revisión: 0065
Anterior: 0064
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0065"
down_revision: str | None = "0064"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("evidencias_rifa", sa.Column("lectura", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("evidencias_rifa", "lectura")
