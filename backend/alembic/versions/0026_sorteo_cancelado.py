"""Un sorteo con número aleatorio se cancela con su rifa: estado `cancelado` en `trn_sorteos`.

Revisión: 0026
Anterior: 0025
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0026"
down_revision: str | None = "0025"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ANTES = (
    "'programado', 'armando', 'armado', 'solicitado', 'sin_respuesta', 'ganador', 'sin_vender', 'detenido', "
    "'suspendido', 'no_armado', 'reprogramado'"
)
NOMBRE = "ck_trn_sorteos_estado_valido"


def upgrade() -> None:
    op.drop_constraint(op.f(NOMBRE), "trn_sorteos", type_="check")
    op.create_check_constraint(op.f(NOMBRE), "trn_sorteos", f"estado IN ({ANTES}, 'cancelado')")


def downgrade() -> None:
    # El estado anterior más cercano: cerrado antes de tener un número.
    op.execute("UPDATE trn_sorteos SET estado = 'detenido' WHERE estado = 'cancelado'")
    op.drop_constraint(op.f(NOMBRE), "trn_sorteos", type_="check")
    op.create_check_constraint(op.f(NOMBRE), "trn_sorteos", f"estado IN ({ANTES})")
