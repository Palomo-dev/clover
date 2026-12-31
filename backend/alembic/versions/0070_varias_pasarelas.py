"""Varias pasarelas a la vez: la referencia de cada una vale solo dentro de ella.

Revisión: 0070
Anterior: 0069
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0070"
down_revision: str | None = "0069"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("uq_pagos_referencia_pasarela", "pagos", type_="unique")
    op.create_unique_constraint("uq_pagos_pasarela_referencia", "pagos", ["pasarela", "referencia_pasarela"])
    op.add_column("de_lineas_corte", sa.Column("pasarela", sa.String(24)))
    op.execute(
        "UPDATE de_lineas_corte AS l SET pasarela = c.origen FROM de_cortes_pasarela AS c WHERE c.id = l.corte_id"
    )
    op.alter_column("de_lineas_corte", "pasarela", nullable=False)
    op.drop_constraint("uq_de_lineas_corte_ref", "de_lineas_corte", type_="unique")
    op.create_unique_constraint(
        "uq_de_lineas_corte_ref", "de_lineas_corte", ["corte_id", "pasarela", "referencia_pasarela"]
    )
    op.drop_constraint("uq_de_contracargos_referencia_contracargo", "de_contracargos", type_="unique")
    op.create_unique_constraint(
        "uq_de_contracargos_pago_referencia", "de_contracargos", ["pago_id", "referencia_contracargo"]
    )


def downgrade() -> None:
    op.drop_constraint("uq_de_contracargos_pago_referencia", "de_contracargos", type_="unique")
    op.create_unique_constraint(
        "uq_de_contracargos_referencia_contracargo", "de_contracargos", ["referencia_contracargo"]
    )
    op.drop_constraint("uq_de_lineas_corte_ref", "de_lineas_corte", type_="unique")
    op.create_unique_constraint("uq_de_lineas_corte_ref", "de_lineas_corte", ["corte_id", "referencia_pasarela"])
    op.drop_column("de_lineas_corte", "pasarela")
    op.drop_constraint("uq_pagos_pasarela_referencia", "pagos", type_="unique")
    op.create_unique_constraint("uq_pagos_referencia_pasarela", "pagos", ["referencia_pasarela"])
