"""El permiso de notificaciones de un navegador es más largo que el de un teléfono.

Revisión: 0078
Anterior: 0077
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0078"
down_revision: str | None = "0077"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column(
        "dispositivos_push",
        "token",
        type_=sa.String(length=1600),
        existing_type=sa.String(length=400),
        existing_nullable=False,
    )


def downgrade() -> None:
    op.execute("DELETE FROM dispositivos_push WHERE length(token) > 400")
    op.alter_column(
        "dispositivos_push",
        "token",
        type_=sa.String(length=400),
        existing_type=sa.String(length=1600),
        existing_nullable=False,
    )
