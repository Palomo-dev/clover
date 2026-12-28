"""Guardar qué fotos lleva cada verificación de un rifador, para que quien la revisa las vea en el panel.

Une además la rama del módulo `identidad`, que cuelga de `0045`.

Revisión: 0046
Anterior: 0045, identidad_0001
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0046"
down_revision: str | tuple[str, ...] | None = ("0045", "identidad_0001")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLA = "verificaciones_identidad"


def upgrade() -> None:
    for columna in ("cedula_frente_ref", "cedula_reverso_ref", "selfie_ref"):
        op.add_column(TABLA, sa.Column(columna, sa.String(40), nullable=True))
    op.add_column(TABLA, sa.Column("fotos_borradas_en", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for columna in ("fotos_borradas_en", "selfie_ref", "cedula_reverso_ref", "cedula_frente_ref"):
        op.drop_column(TABLA, columna)
