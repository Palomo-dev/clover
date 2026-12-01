"""usuario_roles.rol admite 24 caracteres («superadministrador» tiene 18).

Revisión: 0004
Anterior: 0003
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("usuario_roles", "rol", type_=sa.String(length=24), existing_type=sa.String(length=16))


def downgrade() -> None:
    op.alter_column("usuario_roles", "rol", type_=sa.String(length=16), existing_type=sa.String(length=24))
