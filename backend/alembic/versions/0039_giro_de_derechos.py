"""Giro de los derechos de explotación al operador: el registro con su soporte y sus dos personas.

Revisión: 0039
Anterior: 0038
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0039"
down_revision: str | None = "0038"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "de_giros_derechos"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("girado_en", sa.Date(), nullable=False),
        sa.Column("referencia", sa.String(length=64), nullable=False),
        sa.Column("soporte_ref", sa.String(length=40), nullable=False),
        sa.Column("transaccion_id", sa.Uuid(), nullable=False),
        sa.Column("aprobacion_id", sa.Uuid(), nullable=False),
        sa.Column("pedido_por", sa.Uuid(), nullable=False),
        sa.Column("aprobado_por", sa.Uuid(), nullable=False),
        sa.Column("registrado_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("valor > 0", name=op.f("ck_de_giros_derechos_valor_positivo")),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_giros_derechos_rifa_id_rifas")),
        sa.ForeignKeyConstraint(
            ["aprobacion_id"], ["aprobaciones.id"], name=op.f("fk_de_giros_derechos_aprobacion_id_aprobaciones")
        ),
        sa.ForeignKeyConstraint(["pedido_por"], ["usuarios.id"], name=op.f("fk_de_giros_derechos_pedido_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["aprobado_por"], ["usuarios.id"], name=op.f("fk_de_giros_derechos_aprobado_por_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_giros_derechos")),
        sa.UniqueConstraint("rifa_id", name=op.f("uq_de_giros_derechos_rifa_id")),
        sa.UniqueConstraint("referencia", name=op.f("uq_de_giros_derechos_referencia")),
    )
    op.create_index(op.f("ix_de_giros_derechos_soporte_ref"), T, ["soporte_ref"])


def downgrade() -> None:
    # Lo girado queda en la bitácora y en el libro; esta tabla solo lo ordena por rifa.
    op.drop_table(T)
