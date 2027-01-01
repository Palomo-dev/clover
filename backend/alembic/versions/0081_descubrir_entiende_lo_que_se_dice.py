"""Descubrir guarda lo que aprende cada noche de todos juntos.

- `soc_redes_gustos`: cuánto vale cada pista, con su nota en el examen. No guarda nada de ninguna persona.

Revisión: 0081
Anterior: 0078
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0081"
down_revision: str | None = "0078"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "soc_redes_gustos",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("entrenada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.SmallInteger(), nullable=False),
        sa.Column("media", sa.LargeBinary(), nullable=False),
        sa.Column("pesos", postgresql.JSONB(), nullable=False),
        sa.Column("sirve", sa.Boolean(), nullable=False),
        sa.Column("nota", sa.Float(), nullable=False),
        sa.Column("nota_de_hoy", sa.Float(), nullable=False),
        sa.Column("personas", sa.Integer(), nullable=False),
        sa.Column("vistas", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_redes_gustos")),
    )
    op.create_index("ix_soc_redes_gustos_entrenada_en", "soc_redes_gustos", ["entrenada_en"])


def downgrade() -> None:
    op.drop_table("soc_redes_gustos")
