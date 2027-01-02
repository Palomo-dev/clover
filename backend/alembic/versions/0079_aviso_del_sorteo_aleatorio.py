"""«Avisarme cuando esté» el sorteo con número al azar: quién lo pidió y si ya se le avisó.

Revisión: 0079
Anterior: 0078
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0079"
down_revision: str | None = "0078"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "avisos_sorteo_aleatorio",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("pedido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("avisado_en", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["usuario_id"],
            ["usuarios.id"],
            name=op.f("fk_avisos_sorteo_aleatorio_usuario_id_usuarios"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("usuario_id", name=op.f("pk_avisos_sorteo_aleatorio")),
    )


def downgrade() -> None:
    op.drop_table("avisos_sorteo_aleatorio")
