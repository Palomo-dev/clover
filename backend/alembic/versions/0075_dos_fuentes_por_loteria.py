"""Todas las loterías se confirman solas: Clover lee dos páginas de cada una (pedido el 30/12/2026).

La segunda página ya no es Colombia.com, que no deja usar lo suyo en un servicio comercial, sino GanaGana; en Bogotá, cuya
página oficial no deja entrar a los programas, la primera es JER. Cómo se lee cada una está en `sorteos/fuentes.py`.

Revisión: 0075
Anterior: 0074
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0075"
down_revision: str | None = "0074"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LOTERIAS = "('tolima', 'huila', 'manizales', 'bogota', 'medellin', 'boyaca')"


def upgrade() -> None:
    op.execute(f"UPDATE fuentes_loteria SET habilitada = true WHERE loteria_codigo IN {LOTERIAS}")  # noqa: S608


def downgrade() -> None:
    op.execute(
        f"UPDATE fuentes_loteria SET habilitada = false WHERE loteria_codigo IN {LOTERIAS} "  # noqa: S608
        "AND (fuente = 2 OR loteria_codigo = 'bogota')"
    )
