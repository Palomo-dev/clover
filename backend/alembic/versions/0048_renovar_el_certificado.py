"""Certificado de Cámara de Comercio nuevo que manda una empresa ya verificada, mientras alguien lo revisa.

Revisión: 0048
Anterior: 0047
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0048"
down_revision: str | None = "0047"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLA = "renovaciones_certificado"


def upgrade() -> None:
    op.create_table(
        TABLA,
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("rifador_id", sa.Uuid(), sa.ForeignKey("perfiles_rifador.usuario_id"), nullable=False),
        sa.Column("archivo_ref", sa.String(120), nullable=False),
        sa.Column("estado", sa.String(16), nullable=False),
        sa.Column("enviada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resuelta_en", sa.DateTime(timezone=True)),
        sa.Column("resuelta_por", sa.Uuid(), sa.ForeignKey("usuarios.id")),
        sa.Column("motivo_codigo", sa.String(48)),
        sa.Column("motivo", sa.Text()),
        sa.Column("motivo_detalle", sa.Text()),
        sa.CheckConstraint("estado IN ('en_revision', 'aprobada', 'devuelta')", name="estado"),
        sa.CheckConstraint("(estado = 'en_revision') = (resuelta_en IS NULL)", name="resuelta_con_fecha"),
        sa.CheckConstraint("estado <> 'devuelta' OR motivo IS NOT NULL", name="devuelta_con_motivo"),
    )
    op.create_index("ix_renovaciones_certificado_rifador_id", TABLA, ["rifador_id"])
    op.create_index(
        "uq_renovaciones_certificado_en_revision",
        TABLA,
        ["rifador_id"],
        unique=True,
        postgresql_where=sa.text("estado = 'en_revision'"),
    )


def downgrade() -> None:
    op.drop_table(TABLA)
