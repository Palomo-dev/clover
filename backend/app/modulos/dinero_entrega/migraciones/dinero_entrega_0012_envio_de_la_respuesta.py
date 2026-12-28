"""El envío de la respuesta de un contracargo a la pasarela: en qué va, cuándo salió e intentos. Aditiva.

Las respuestas de antes quedan sin envío: solo se habían guardado, nunca le llegaron al banco.

Revisión: dinero_entrega_0012
Anterior: 0055
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0012"
down_revision: str | None = "0055"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

C = "de_contracargos"


def upgrade() -> None:
    op.add_column(C, sa.Column("respuesta_envio", sa.String(length=16), nullable=True))
    op.add_column(C, sa.Column("respuesta_enviada_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column(C, sa.Column("respuesta_referencia", sa.String(length=64), nullable=True))
    op.add_column(C, sa.Column("respuesta_intentos", sa.BigInteger(), server_default="0", nullable=False))
    op.add_column(C, sa.Column("respuesta_proximo_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column(C, sa.Column("respuesta_error", sa.String(length=200), nullable=True))
    op.create_check_constraint(
        op.f("ck_de_contracargos_respuesta_envio_valido"),
        C,
        "respuesta_envio IN ('por_enviar', 'enviada', 'rechazada')",
    )
    op.create_index(
        "ix_de_contracargos_por_enviar",
        C,
        ["respuesta_proximo_en"],
        postgresql_where=sa.text("respuesta_envio = 'por_enviar'"),
    )


def downgrade() -> None:
    op.drop_index("ix_de_contracargos_por_enviar", table_name=C)
    op.drop_constraint(op.f("ck_de_contracargos_respuesta_envio_valido"), C, type_="check")
    for columna in ("error", "proximo_en", "intentos", "referencia", "enviada_en", "envio"):
        op.drop_column(C, f"respuesta_{columna}")
