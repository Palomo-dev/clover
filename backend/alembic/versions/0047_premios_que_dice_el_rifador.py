"""Guardar qué premios dice el rifador que salen en su video.

Es lo que marca al enviarlo, para que quien lo revisa sepa qué buscar. No reemplaza el reconocimiento ni la revisión.

Revisión: 0047
Anterior: 0046
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0047"
down_revision: str | None = "0046"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("soc_videos", sa.Column("premios_dichos", postgresql.ARRAY(sa.Uuid()), nullable=True))


def downgrade() -> None:
    op.drop_column("soc_videos", "premios_dichos")
