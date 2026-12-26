"""Compra mínima opcional por rifa (decisión del usuario, 24/12/2026).

`rifas.compra_minima`: boletos que hay que llevar como mínimo en una compra. 1 = sin mínimo (todas las que existen).
El tope (pesos y boletos) es parámetro del catálogo y lo valida el código.

Revisión: 0020
Anterior: 0019
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0020"
down_revision: str | None = "0019"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("rifas", sa.Column("compra_minima", sa.BigInteger(), nullable=False, server_default="1"))
    op.create_check_constraint(op.f("ck_rifas_compra_minima_positiva"), "rifas", "compra_minima >= 1")


def downgrade() -> None:
    op.drop_constraint(op.f("ck_rifas_compra_minima_positiva"), "rifas", type_="check")
    op.drop_column("rifas", "compra_minima")
