"""Bóveda: el número completo de la cuenta bancaria, cifrado, en su propia tabla.

Las cuentas `BOV-SIM-` son de cuando el número se descartaba y no hay cómo recuperarlo: las activas quedan devueltas
para que el rifador las registre otra vez. Bajar la migración las deja como estaban (y borra los números guardados).

Revisión: 0055
Anterior: dinero_entrega_0011
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0055"
down_revision: str | None = "dinero_entrega_0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "cuentas_boveda"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("ref", sa.String(length=64), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("clave_id", sa.String(length=16), nullable=False),
        sa.Column("nonce", sa.LargeBinary(), nullable=False),
        sa.Column("cifrado", sa.LargeBinary(), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("rotada_en", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["rifador_id"], ["perfiles_rifador.usuario_id"], name=op.f("fk_cuentas_boveda_rifador_id_perfiles_rifador")
        ),
        sa.PrimaryKeyConstraint("ref", name=op.f("pk_cuentas_boveda")),
    )
    op.create_index(op.f("ix_cuentas_boveda_rifador_id"), T, ["rifador_id"])
    op.create_index(op.f("ix_cuentas_boveda_clave_id"), T, ["clave_id"])
    # `verificada_en` se queda: dice cuáles estaban confirmadas y desde cuándo corría su espera.
    op.execute(
        "UPDATE cuentas_bancarias SET "
        "verificada_en = CASE WHEN confirmada THEN coalesce(verificada_en, creada_en) END, "
        "confirmada = false, devuelta_en = now(), motivo_devolucion = 'sin_numero', "
        "motivo_texto = 'Registra tu cuenta otra vez', "
        "detalle_devolucion = 'Ahora guardamos el número cifrado y el de antes no quedó completo' "
        "WHERE activa AND devuelta_en IS NULL AND boveda_ref LIKE 'BOV-SIM-%'"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE cuentas_bancarias SET confirmada = (verificada_en IS NOT NULL), devuelta_en = NULL, "
        "motivo_devolucion = NULL, motivo_texto = NULL, detalle_devolucion = NULL "
        "WHERE motivo_devolucion = 'sin_numero'"
    )
    op.drop_index(op.f("ix_cuentas_boveda_clave_id"), table_name=T)
    op.drop_index(op.f("ix_cuentas_boveda_rifador_id"), table_name=T)
    op.drop_table(T)
