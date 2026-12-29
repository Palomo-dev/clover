"""Qué lado de la cédula ya sirvió en cada foto, para retomar la verificación sin repetirla.

Revisión: 0068
Anterior: 0067
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0068"
down_revision: str | None = "0067"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("archivos", sa.Column("lado_cedula", sa.String(8), nullable=True))
    op.create_check_constraint(
        op.f("ck_archivos_lado_cedula_valido"), "archivos", "lado_cedula IN ('frente', 'respaldo')"
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_archivos_lado_cedula_valido"), "archivos", type_="check")
    op.drop_column("archivos", "lado_cedula")
