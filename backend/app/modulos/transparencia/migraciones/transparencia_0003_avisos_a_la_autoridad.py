"""avisos a la autoridad que esperan correo

Revisión: transparencia_0003
Anterior: regalos_0001
Creada: 2026-12-25 02:30:00

Los avisos a la autoridad quedan guardados y pendientes mientras no haya correo configurado. El correo de ejemplo que
traía el parámetro se vacía: a un marcador no se le manda nada.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "transparencia_0003"
down_revision: str | None = "regalos_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "trn_avisos_autoridad",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=True),
        sa.Column("asunto", sa.String(length=200), nullable=False),
        sa.Column("texto", sa.Text(), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("intentos", sa.Integer(), nullable=False),
        sa.Column("enviado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("destino", sa.String(length=254), nullable=True),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_trn_avisos_autoridad_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_trn_avisos_autoridad")),
    )
    op.create_index(op.f("ix_trn_avisos_autoridad_rifa_id"), "trn_avisos_autoridad", ["rifa_id"])
    op.create_index(
        "ix_trn_avisos_autoridad_pendientes",
        "trn_avisos_autoridad",
        ["creado_en"],
        postgresql_where=sa.text("enviado_en IS NULL"),
    )
    op.execute(
        """UPDATE parametros SET valor = '""'
        WHERE clave = 'correo_autoridad' AND valor::text = '"autoridad@ensayo.clover.co"'"""
    )


def downgrade() -> None:
    op.drop_table("trn_avisos_autoridad")
