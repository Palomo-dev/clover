"""Saldos a cargo del rifador, que se descuentan de su próximo pago. Aditiva.

Revisión: dinero_entrega_0009
Anterior: dinero_entrega_0008
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0009"
down_revision: str | None = "dinero_entrega_0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "de_deudas_rifador"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'MV-' || lpad(nextval('de_movimiento_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("clave", sa.String(length=80), nullable=False),
        sa.Column("concepto", sa.String(length=200), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("saldo", sa.BigInteger(), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("saldada_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("valor > 0", name=op.f("ck_de_deudas_rifador_valor_positivo")),
        sa.CheckConstraint("saldo BETWEEN 0 AND valor", name=op.f("ck_de_deudas_rifador_saldo_valido")),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_de_deudas_rifador_rifador_id_usuarios")),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_deudas_rifador_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_deudas_rifador")),
        sa.UniqueConstraint("codigo", name=op.f("uq_de_deudas_rifador_codigo")),
        sa.UniqueConstraint("clave", name=op.f("uq_de_deudas_rifador_clave")),
    )
    op.create_index("ix_de_deudas_rifador_pendientes", T, ["rifador_id"], postgresql_where=sa.text("saldo > 0"))


def downgrade() -> None:
    op.drop_table(T)
