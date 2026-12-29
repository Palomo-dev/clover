"""Un código al correo también sirve para la autoexclusión.

Revisión: 0042
Anterior: 0041
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0042"
down_revision: str | None = "0041"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NOMBRE = "ck_codigos_acceso_proposito_valido"


def _dejar(valores: str) -> None:
    op.drop_constraint(op.f(NOMBRE), "codigos_acceso", type_="check")
    op.create_check_constraint(op.f(NOMBRE), "codigos_acceso", f"proposito IN ({valores})")


def upgrade() -> None:
    _dejar("'ingreso', 'cuenta_bancaria', 'autoexclusion'")


def downgrade() -> None:
    op.execute("DELETE FROM codigos_acceso WHERE proposito = 'autoexclusion'")
    _dejar("'ingreso', 'cuenta_bancaria'")
