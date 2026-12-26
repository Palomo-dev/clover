"""Enlaces de grupo con vencimiento: `msj_conversaciones.enlace_vence_en`.

Los enlaces activos de antes reciben los 7 días del valor inicial (`grupo_enlace_dias`), contados desde hoy. Uno
desactivado ya no se puede volver a activar con el mismo código: se borra.

Revisión: 0032
Anterior: 0031
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0032"
down_revision: str | None = "0031"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("msj_conversaciones", sa.Column("enlace_vence_en", sa.DateTime(timezone=True), nullable=True))
    op.execute(
        "UPDATE msj_conversaciones SET enlace_vence_en = now() + interval '7 days' "
        "WHERE enlace_activo AND enlace_codigo IS NOT NULL"
    )
    op.execute("UPDATE msj_conversaciones SET enlace_codigo = NULL WHERE NOT enlace_activo")


def downgrade() -> None:
    op.drop_column("msj_conversaciones", "enlace_vence_en")
