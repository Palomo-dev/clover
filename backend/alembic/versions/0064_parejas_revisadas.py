"""Dos personas que se parecen y no son la misma: lo dijo alguien del equipo y no se vuelve a avisar.

Revisión: 0064
Anterior: 0063
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0064"
down_revision: str | None = "0063"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "ide_parejas_revisadas"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("uno_id", sa.Uuid(), nullable=False),
        sa.Column("otro_id", sa.Uuid(), nullable=False),
        sa.Column("verificacion_id", sa.Uuid(), nullable=False),
        sa.Column("revisada_por", sa.Uuid(), nullable=False),
        sa.Column("revisada_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("uno_id < otro_id", name=op.f(f"ck_{T}_en_orden")),
        sa.ForeignKeyConstraint(["uno_id"], ["usuarios.id"], name=op.f(f"fk_{T}_uno_id_usuarios"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["otro_id"], ["usuarios.id"], name=op.f(f"fk_{T}_otro_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["verificacion_id"],
            ["verificaciones_identidad.id"],
            name=op.f(f"fk_{T}_verificacion_id_verificaciones_identidad"),
        ),
        sa.ForeignKeyConstraint(["revisada_por"], ["usuarios.id"], name=op.f(f"fk_{T}_revisada_por_usuarios")),
        sa.PrimaryKeyConstraint("uno_id", "otro_id", name=op.f(f"pk_{T}")),
    )
    op.create_index(op.f(f"ix_{T}_otro_id"), T, ["otro_id"])


def downgrade() -> None:
    op.drop_table(T)
