"""Permiso `ensayo.herramientas` (pedido N1 del piloto): con la API en internet, `/ensayo/*` exige sesión con este
permiso. Lo tienen superadministrador y administrador. Solo datos.

Revisión: 0010
Anterior: 0009
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "INSERT INTO permisos_rol (rol, permiso) VALUES ('superadministrador', 'ensayo.herramientas'), "
        "('administrador', 'ensayo.herramientas') ON CONFLICT DO NOTHING"
    )


def downgrade() -> None:
    op.execute("DELETE FROM permisos_rol WHERE permiso = 'ensayo.herramientas'")
