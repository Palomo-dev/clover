"""huellas de los PDF del boleto que ya se entregaron

Revisión: transparencia_0002
Anterior: transparencia_0001
Creada: 2026-12-24 22:10:00

El PDF del boleto cambia si se reprograma el sorteo, llega la autorización o cambia el diseño. El archivo que alguien ya
guardó debe seguir dando «coincide», así que se conservan las huellas anteriores.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "transparencia_0002"
down_revision: str | None = "transparencia_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("trn_huellas", sa.Column("hashes_pdf_previos", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("trn_huellas", "hashes_pdf_previos")
