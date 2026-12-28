"""Trámites que el operador no respondió: cuántas veces se intentó y cuándo toca de nuevo. Aditiva.

Revisión: 0054
Anterior: 0053
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0054"
down_revision: str | None = "0053"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "tramites_operador"


def upgrade() -> None:
    op.add_column(T, sa.Column("intentos", sa.BigInteger(), server_default="1", nullable=False))
    op.add_column(T, sa.Column("proximo_en", sa.DateTime(timezone=True), nullable=True))
    op.create_index(
        "ix_tramites_operador_por_insistir", T, ["proximo_en"], postgresql_where=sa.text("proximo_en IS NOT NULL")
    )


def downgrade() -> None:
    op.drop_index("ix_tramites_operador_por_insistir", table_name=T)
    op.drop_column(T, "proximo_en")
    op.drop_column(T, "intentos")
