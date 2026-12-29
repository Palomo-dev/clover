"""El valor que el banco dijo haber pagado, cuando no es el que se le pidió. Aditiva.

Revisión: dinero_entrega_0011
Anterior: dinero_entrega_0010
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0011"
down_revision: str | None = "dinero_entrega_0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("de_desembolsos", sa.Column("banco_dijo_valor", sa.BigInteger(), nullable=True))


def downgrade() -> None:
    op.drop_column("de_desembolsos", "banco_dijo_valor")
