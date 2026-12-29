"""Probar otros pesos de Descubrir con una parte de las personas, y con qué pesos se armó cada lista.

Revisión: 0066
Anterior: 0065
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0066"
down_revision: str | None = "0065"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MOMENTO = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "soc_pruebas_orden",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("pesos", postgresql.JSONB(), nullable=False),
        sa.Column("pesos_de_hoy", postgresql.JSONB(), nullable=False),
        sa.Column("parte_pb", sa.Integer(), nullable=False),
        sa.Column("empezo_en", MOMENTO, nullable=False),
        sa.Column("termina_en", MOMENTO, nullable=False),
        sa.Column("termino_en", MOMENTO, nullable=True),
        sa.Column("motivo_fin", sa.String(20), nullable=True),
        sa.Column("resultado", postgresql.JSONB(), nullable=True),
        sa.CheckConstraint("parte_pb BETWEEN 0 AND 10000", name=op.f("ck_soc_pruebas_orden_parte_valida")),
        sa.CheckConstraint(
            "motivo_fin IS NULL OR motivo_fin IN ('tiempo', 'equipo', 'cambio_de_pesos')",
            name=op.f("ck_soc_pruebas_orden_motivo_fin_valido"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_pruebas_orden")),
    )
    op.create_index(
        "uq_soc_pruebas_orden_activa",
        "soc_pruebas_orden",
        [sa.text("(termino_en IS NULL)")],
        unique=True,
        postgresql_where=sa.text("termino_en IS NULL"),
    )
    op.create_table(
        "soc_pruebas_orden_personas",
        sa.Column("prueba_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("con_otros", sa.Boolean(), nullable=False),
        sa.Column("entro_en", MOMENTO, nullable=False),
        sa.ForeignKeyConstraint(
            ["prueba_id"],
            ["soc_pruebas_orden.id"],
            name=op.f("fk_soc_pruebas_orden_personas_prueba_id_soc_pruebas_orden"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"],
            ["usuarios.id"],
            name=op.f("fk_soc_pruebas_orden_personas_usuario_id_usuarios"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("prueba_id", "usuario_id", name=op.f("pk_soc_pruebas_orden_personas")),
    )
    op.create_index("ix_soc_pruebas_orden_personas_usuario_id", "soc_pruebas_orden_personas", ["usuario_id"])
    op.add_column("soc_listas_descubrir", sa.Column("pesos", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("soc_listas_descubrir", "pesos")
    op.drop_table("soc_pruebas_orden_personas")
    op.drop_table("soc_pruebas_orden")
