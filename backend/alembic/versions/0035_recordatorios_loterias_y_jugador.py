"""Recordatorio del sorteo, página de resultados de cada lotería y dos datos más del registro de jugador.

- `avisos_recordatorios`: quién pidió que le recuerden qué sorteo.
- `loterias.resultados_url`: vacía hasta que el equipo la escriba en el panel (A11).
- `datos_jugador`: dirección de residencia y si la persona es expuesta políticamente. Optativos.

Revisión: 0035
Anterior: 0034
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0035"
down_revision: str | None = "0034"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "avisos_recordatorios",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("activado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("avisado_para", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["usuario_id"],
            ["usuarios.id"],
            name=op.f("fk_avisos_recordatorios_usuario_id_usuarios"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_avisos_recordatorios_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "rifa_id", name=op.f("pk_avisos_recordatorios")),
    )
    op.create_index(op.f("ix_avisos_recordatorios_rifa_id"), "avisos_recordatorios", ["rifa_id"])
    op.add_column("loterias", sa.Column("resultados_url", sa.String(length=300), nullable=True))
    op.add_column("datos_jugador", sa.Column("direccion", sa.String(length=160), nullable=True))
    op.add_column("datos_jugador", sa.Column("expuesta_politicamente", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("datos_jugador", "expuesta_politicamente")
    op.drop_column("datos_jugador", "direccion")
    op.drop_column("loterias", "resultados_url")
    op.drop_table("avisos_recordatorios")
