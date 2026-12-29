"""Qué parte de la compra reclamó el banco en un contracargo y cuánto cubrieron los boletos anulados. Aditiva.

Revisión: dinero_entrega_0006
Anterior: dinero_entrega_0005
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0006"
down_revision: str | None = "dinero_entrega_0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

C = "de_contracargos"


def upgrade() -> None:
    op.add_column(C, sa.Column("alcance", sa.String(length=8), nullable=False, server_default="pago"))
    op.add_column(C, sa.Column("valor_cargado", sa.BigInteger(), nullable=True))
    op.add_column(C, sa.Column("valor_anulado", sa.BigInteger(), nullable=True))
    op.create_check_constraint(op.f("ck_de_contracargos_alcance_valido"), C, "alcance IN ('pago', 'boleto', 'parcial')")
    # Los que ya se cerraron conservan lo que se hizo con ellos: un boleto anulado cubría todo el contracargo.
    op.execute(
        "UPDATE de_contracargos SET alcance = 'boleto' FROM pagos p "
        "WHERE p.id = de_contracargos.pago_id AND de_contracargos.valor < p.monto"
    )
    op.execute(
        "UPDATE de_contracargos SET valor_cargado = valor, "
        "valor_anulado = CASE WHEN anulacion_boleto = 'hecha' THEN valor ELSE 0 END "
        "WHERE estado IN ('aceptado', 'perdido')"
    )
    # Abiertos y parciales de una compra de varios: el boleto se había adivinado. Que lo mire una persona.
    op.execute(
        "UPDATE de_contracargos SET alcance = 'parcial', boleto_id = NULL, "
        "revision = coalesce(revision, 'parcial_sin_numero') "
        "WHERE alcance = 'boleto' AND estado IN ('por_responder', 'respondido') "
        "AND (SELECT count(*) FROM boletos b WHERE b.pago_id = de_contracargos.pago_id) > 1"
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_de_contracargos_alcance_valido"), C, type_="check")
    for columna in ("valor_anulado", "valor_cargado", "alcance"):
        op.drop_column(C, columna)
