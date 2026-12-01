"""eventos_auditoria.actor_rol admite 120 caracteres (una persona puede tener varios roles del panel).

Ampliar un varchar no reescribe filas ni dispara los disparadores de la bitácora (que siguen impidiendo
UPDATE y DELETE).

Revisión: 0006
Anterior: 0005
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("eventos_auditoria", "actor_rol", type_=sa.String(length=120), existing_type=sa.String(length=32))


def downgrade() -> None:
    op.alter_column("eventos_auditoria", "actor_rol", type_=sa.String(length=32), existing_type=sa.String(length=120))
