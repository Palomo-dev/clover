"""Dos motivos dejan de decir la cifra: el porcentaje y el máximo al mes se cambian en el panel. Solo datos.

Revisión: 0041
Anterior: 0040
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0041"
down_revision: str | None = "0040"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TEXTOS = [
    ("Faltan los derechos del 14 % o no están conciliados", "Faltan los derechos de explotación o no están conciliados"),
    ("Supera el máximo de 2 rifas al mes", "Supera el máximo de rifas al mes"),
]


def _cambiar(pares: list[tuple[str, str]]) -> None:
    for antes, ahora in pares:
        op.get_bind().execute(
            sa.text("UPDATE motivos SET texto = :ahora WHERE texto = :antes"), {"antes": antes, "ahora": ahora}
        )


def upgrade() -> None:
    _cambiar(TEXTOS)


def downgrade() -> None:
    _cambiar([(ahora, antes) for antes, ahora in TEXTOS])
