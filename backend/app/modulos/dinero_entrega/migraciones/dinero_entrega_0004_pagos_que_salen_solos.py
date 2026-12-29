"""Pagos que salen solos: cuándo sale cada desembolso, qué se comprobó y quién lo frenó. Aditiva.

Revisión: dinero_entrega_0004
Anterior: respaldo_0001
Creada: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "dinero_entrega_0004"
down_revision: str | None = "respaldo_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "de_desembolsos"


def upgrade() -> None:
    op.add_column(T, sa.Column("programado_para", sa.DateTime(timezone=True), nullable=True))
    op.add_column(T, sa.Column("evaluacion", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column(T, sa.Column("frenado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column(T, sa.Column("frenado_por", sa.Uuid(), nullable=True))
    op.add_column(T, sa.Column("frenado_motivo", sa.Text(), nullable=True))
    op.add_column(T, sa.Column("aprobado_por_sistema", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    op.create_foreign_key(op.f("fk_de_desembolsos_frenado_por_usuarios"), T, "usuarios", ["frenado_por"], ["id"])
    op.create_check_constraint(
        op.f("ck_de_desembolsos_un_solo_aprobador"), T, "NOT (aprobado_por_sistema AND aprobado_por IS NOT NULL)"
    )
    op.create_index(
        "ix_de_desembolsos_programado",
        T,
        ["programado_para"],
        unique=False,
        postgresql_where=sa.text("programado_para IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_de_desembolsos_programado", table_name=T)
    op.drop_constraint(op.f("ck_de_desembolsos_un_solo_aprobador"), T, type_="check")
    op.drop_constraint(op.f("fk_de_desembolsos_frenado_por_usuarios"), T, type_="foreignkey")
    for columna in (
        "aprobado_por_sistema",
        "frenado_motivo",
        "frenado_por",
        "frenado_en",
        "evaluacion",
        "programado_para",
    ):
        op.drop_column(T, columna)
