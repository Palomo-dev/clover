"""Señales reales de video del sorteo en vivo y cuántas personas las miran.

Revisión: 0067
Anterior: 0066
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0067"
down_revision: str | None = "0066"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MOMENTO = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.add_column("trn_transmisiones", sa.Column("proveedor_datos", sa.JSON(), nullable=True))
    op.create_table(
        "trn_presencias",
        sa.Column("transmision_id", sa.Uuid(), nullable=False),
        sa.Column("sesion", sa.Uuid(), nullable=False),
        sa.Column("destino", sa.String(10), nullable=False),
        sa.Column("dispositivo", sa.String(12), nullable=False),
        sa.Column("lugar", sa.String(60), nullable=True),
        sa.Column("primera_en", MOMENTO, nullable=False),
        sa.Column("ultima_en", MOMENTO, nullable=False),
        sa.ForeignKeyConstraint(
            ["transmision_id"],
            ["trn_transmisiones.id"],
            name=op.f("fk_trn_presencias_transmision_id_trn_transmisiones"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("transmision_id", "sesion", name=op.f("pk_trn_presencias")),
    )


def downgrade() -> None:
    op.drop_table("trn_presencias")
    op.drop_column("trn_transmisiones", "proveedor_datos")
