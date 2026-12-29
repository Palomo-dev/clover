"""Los avisos internos que fallaron, para intentarlos de nuevo. Aditiva.

Revisión: 0053
Anterior: 0052
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0053"
down_revision: str | None = "0052"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "eventos_fallidos"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("evento", sa.String(length=64), nullable=False),
        sa.Column("suscriptor", sa.String(length=200), nullable=False),
        sa.Column("datos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("intentos", sa.BigInteger(), nullable=False),
        sa.Column("error", sa.String(length=120), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("proximo_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("estado IN ('pendiente', 'agotado')", name=op.f("ck_eventos_fallidos_estado")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_eventos_fallidos")),
    )
    op.create_index(
        "ix_eventos_fallidos_pendientes", T, ["proximo_en"], postgresql_where=sa.text("estado = 'pendiente'")
    )


def downgrade() -> None:
    op.drop_table(T)
