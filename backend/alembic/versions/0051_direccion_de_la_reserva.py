"""Huella (con secreto) de la dirección desde donde se apartó sin sesión: sirve para el tope por dirección. Aditiva.

Revisión: 0051
Anterior: dinero_entrega_0006
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0051"
down_revision: str | None = "dinero_entrega_0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("reservas", sa.Column("direccion_huella", sa.String(length=64), nullable=True))
    op.create_index(
        "ix_reservas_apartados",
        "reservas",
        ["rifa_id", "usuario_id", "direccion_huella"],
        postgresql_where=sa.text("estado = 'activa'"),
    )


def downgrade() -> None:
    op.drop_index("ix_reservas_apartados", table_name="reservas")
    op.drop_column("reservas", "direccion_huella")
