"""El límite de consultas pasa de la memoria de cada proceso a la base. Aditiva.

Revisión: 0052
Anterior: dinero_entrega_0009
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0052"
down_revision: str | None = "dinero_entrega_0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "consultas_recientes"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("clave", sa.String(length=64), nullable=False),
        sa.Column("momentos", postgresql.ARRAY(postgresql.TIMESTAMP(timezone=True)), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("clave", name=op.f("pk_consultas_recientes")),
        prefixes=["UNLOGGED"],
    )


def downgrade() -> None:
    op.drop_table(T)
