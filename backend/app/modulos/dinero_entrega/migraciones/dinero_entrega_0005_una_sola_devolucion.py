"""Un boleto o un pago está en una sola devolución vigente; contracargos por revisar. Aditiva.

Revisión: dinero_entrega_0005
Anterior: 0050
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0005"
down_revision: str | None = "0050"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "de_devoluciones_destinatarios"
C = "de_contracargos"


def upgrade() -> None:
    op.add_column(T, sa.Column("unico", sa.String(length=60), nullable=True))
    # Si ya había repetidos (la falla que esto corrige), la marca queda en la más avanzada y la otra no estorba.
    op.execute(
        """
        UPDATE de_devoluciones_destinatarios t SET unico = x.marca FROM (
            SELECT d.id,
                   coalesce('boleto:' || d.boleto_id, 'pago:' || d.pago_id) AS marca,
                   row_number() OVER (
                       PARTITION BY coalesce('b' || d.boleto_id, 'p' || d.pago_id)
                       ORDER BY (d.estado = 'devuelta') DESC, (d.estado = 'en_pago') DESC, v.pedida_en, d.id
                   ) AS puesto
            FROM de_devoluciones_destinatarios d JOIN de_devoluciones v ON v.id = d.devolucion_id
            WHERE v.estado <> 'anulada' AND v.tipo <> 'cobro_duplicado'
              AND (d.boleto_id IS NOT NULL OR d.pago_id IS NOT NULL)
        ) x WHERE x.id = t.id AND x.puesto = 1
        """
    )
    op.create_index("uq_de_destinatario_vigente", T, ["unico"], unique=True)
    op.create_index("ix_de_destinatario_pago", T, ["pago_id"])
    op.add_column(C, sa.Column("revision", sa.String(length=32), nullable=True))
    op.add_column(C, sa.Column("revisado_por", sa.Uuid(), nullable=True))
    op.add_column(C, sa.Column("revisado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column(C, sa.Column("revisado_nota", sa.Text(), nullable=True))
    op.create_foreign_key(op.f("fk_de_contracargos_revisado_por_usuarios"), C, "usuarios", ["revisado_por"], ["id"])


def downgrade() -> None:
    op.drop_constraint(op.f("fk_de_contracargos_revisado_por_usuarios"), C, type_="foreignkey")
    for columna in ("revisado_nota", "revisado_en", "revisado_por", "revision"):
        op.drop_column(C, columna)
    op.drop_index("ix_de_destinatario_pago", table_name=T)
    op.drop_index("uq_de_destinatario_vigente", table_name=T)
    op.drop_column(T, "unico")
