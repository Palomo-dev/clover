"""Lo que se leyó del certificado de Cámara y de la certificación bancaria, frente a lo que escribió el rifador.

Revisión: 0050
Anterior: 0049
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0050"
down_revision: str | None = "0049"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNAS = (
    ("perfiles_rifador", "certificado_lectura"),
    ("renovaciones_certificado", "lectura"),
    ("cuentas_bancarias", "certificacion_lectura"),
)


def upgrade() -> None:
    for tabla, columna in COLUMNAS:
        op.add_column(tabla, sa.Column(columna, JSONB()))


def downgrade() -> None:
    for tabla, columna in COLUMNAS:
        op.drop_column(tabla, columna)
