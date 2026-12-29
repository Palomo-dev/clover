"""«Has visto varias motos, ¿quieres ver más?»: qué se le propuso a cada persona y qué contestó.

Revisión: 0062
Anterior: 0061
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0062"
down_revision: str | None = "0061"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "soc_gustos_propuestas"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("categoria", sa.String(length=40), nullable=False),
        sa.Column("propuesta_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("respuesta", sa.String(length=10), nullable=True),
        sa.Column("respondida_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "respuesta IS NULL OR respuesta IN ('si', 'no', 'ignorada')", name=op.f(f"ck_{T}_respuesta_valida")
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f(f"fk_{T}_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "categoria", name=op.f(f"pk_{T}")),
    )


def downgrade() -> None:
    op.drop_table(T)
