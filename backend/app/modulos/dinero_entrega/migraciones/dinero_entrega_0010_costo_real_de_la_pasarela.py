"""El costo que la pasarela reporta por cada movimiento y el que se asentó al conciliar. Aditiva.

Revisión: dinero_entrega_0010
Anterior: 0054
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0010"
down_revision: str | None = "0054"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("de_lineas_corte", sa.Column("costo", sa.BigInteger(), nullable=True))
    op.add_column("de_conciliaciones", sa.Column("costo_pasarela", sa.BigInteger(), nullable=True))


def downgrade() -> None:
    op.drop_column("de_conciliaciones", "costo_pasarela")
    op.drop_column("de_lineas_corte", "costo")
