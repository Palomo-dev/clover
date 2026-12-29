"""Combos: una entrega por premio, los papeles de la vivienda y el desembolso que se pide solo

- `de_entregas.premio_id` y `orden`: de qué premio es la entrega. Las que ya existen quedan con el premio 1 de su rifa.
- La restricción «una entrega activa por rifa» pasa a «una activa por premio».
- `tramite` (escritura y registro de una vivienda) y `prorrogas`.
- `de_desembolsos.pedido_automatico`: en un combo se pide solo al validar la última acta.

Bajar: de cada combo queda activa una entrega, la menos avanzada (así el pago al rifador no se libera antes de tiempo);
las otras quedan anuladas con su motivo. Se pierden los papeles de la vivienda y las prórrogas.

Revisión: dinero_entrega_0003
Anterior: 0022
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "dinero_entrega_0003"
down_revision: str | None = "0022"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ACTIVA = sa.text("estado <> 'anulada'")


def upgrade() -> None:
    op.add_column("de_entregas", sa.Column("premio_id", sa.Uuid(), nullable=True))
    op.add_column("de_entregas", sa.Column("orden", sa.SmallInteger(), server_default="1", nullable=False))
    op.add_column("de_entregas", sa.Column("tramite", postgresql.JSONB(), nullable=True))
    op.add_column(
        "de_entregas",
        sa.Column("prorrogas", postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
    )
    op.execute(
        sa.text(
            "UPDATE de_entregas e SET premio_id = p.id FROM premios_rifa p WHERE p.rifa_id = e.rifa_id AND p.orden = 1"
        )
    )
    op.create_foreign_key("fk_de_entregas_premio_id_premios_rifa", "de_entregas", "premios_rifa", ["premio_id"], ["id"])
    op.create_index("ix_de_entregas_premio_id", "de_entregas", ["premio_id"])
    op.drop_index("uq_de_entregas_rifa_activa", table_name="de_entregas")
    op.create_index(
        "uq_de_entregas_premio_activa", "de_entregas", ["rifa_id", "orden"], unique=True, postgresql_where=ACTIVA
    )
    op.add_column(
        "de_desembolsos",
        sa.Column("pedido_automatico", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("de_desembolsos", "pedido_automatico")
    op.execute(
        sa.text(
            """
            UPDATE de_entregas SET estado = 'anulada',
                   anulada_motivo = 'Se quitaron los combos: quedó una sola entrega por rifa.'
            WHERE id IN (
                SELECT id FROM (
                    SELECT id, row_number() OVER (
                        PARTITION BY rifa_id ORDER BY (estado = 'cerrada'), (estado = 'acta_por_revisar'), orden
                    ) AS puesto
                    FROM de_entregas WHERE estado <> 'anulada'
                ) t WHERE puesto > 1
            )
            """
        )
    )
    op.drop_index("uq_de_entregas_premio_activa", table_name="de_entregas")
    op.create_index("uq_de_entregas_rifa_activa", "de_entregas", ["rifa_id"], unique=True, postgresql_where=ACTIVA)
    op.drop_index("ix_de_entregas_premio_id", table_name="de_entregas")
    op.drop_constraint("fk_de_entregas_premio_id_premios_rifa", "de_entregas", type_="foreignkey")
    for columna in ("prorrogas", "tramite", "orden", "premio_id"):
        op.drop_column("de_entregas", columna)
