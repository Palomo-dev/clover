"""Partida «valor distinto» y búsqueda de una línea de la pasarela en todos los reportes. Aditiva.

Revisión: dinero_entrega_0008
Anterior: dinero_entrega_0007
Creada: 2026-12-28
"""

from collections.abc import Sequence

from alembic import op

revision: str = "dinero_entrega_0008"
down_revision: str | None = "dinero_entrega_0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T, C = "de_partidas", "ck_de_partidas_tipo_valido"
ANTES = "'pago_sin_boleto', 'boleto_sin_pago', 'cobro_duplicado', 'contracargo'"


def upgrade() -> None:
    op.drop_constraint(op.f(C), T, type_="check")
    op.create_check_constraint(op.f(C), T, f"tipo IN ({ANTES}, 'valor_distinto')")
    op.create_index("ix_de_lineas_corte_pasarela", "de_lineas_corte", ["referencia_pasarela"])


def downgrade() -> None:
    op.drop_index("ix_de_lineas_corte_pasarela", table_name="de_lineas_corte")
    op.execute("DELETE FROM de_partidas WHERE tipo = 'valor_distinto'")
    op.drop_constraint(op.f(C), T, type_="check")
    op.create_check_constraint(op.f(C), T, f"tipo IN ({ANTES})")
