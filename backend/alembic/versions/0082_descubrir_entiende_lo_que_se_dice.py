"""Descubrir y el revisor guardan lo que aprenden cada noche.

- `soc_redes_gustos`: cuánto vale cada pista, con su nota en el examen. No guarda nada de ninguna persona.
- `soc_video_contenido.temas`: para qué sirve el premio y desde qué segundo se dice.
- `soc_pruebas_orden.red_id`: lo aprendido que se prueba, el mismo de principio a fin.
- `soc_ajustes_vision`: lo que el reconocedor aprendió de las correcciones del panel, con sus notas.
- `soc_aprendizajes_noche`: cuántas veces se intentó aprender cada noche y, si falló, por qué.

Revisión: 0082
Anterior: 0081
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0082"
down_revision: str | None = "0081"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "soc_video_contenido",
        sa.Column("temas", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'")),
    )
    op.create_table(
        "soc_redes_gustos",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("entrenada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.SmallInteger(), nullable=False),
        sa.Column("media", sa.LargeBinary(), nullable=False),
        sa.Column("pesos", postgresql.JSONB(), nullable=False),
        sa.Column("sirve", sa.Boolean(), nullable=False),
        sa.Column("nota", sa.Float(), nullable=False),
        sa.Column("nota_de_hoy", sa.Float(), nullable=False),
        sa.Column("personas", sa.Integer(), nullable=False),
        sa.Column("vistas", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_redes_gustos")),
    )
    op.create_index("ix_soc_redes_gustos_entrenada_en", "soc_redes_gustos", ["entrenada_en"])
    op.add_column("soc_pruebas_orden", sa.Column("red_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        op.f("fk_soc_pruebas_orden_red_id_soc_redes_gustos"),
        "soc_pruebas_orden",
        "soc_redes_gustos",
        ["red_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_table(
        "soc_ajustes_vision",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aprendido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.SmallInteger(), nullable=False),
        sa.Column("ajuste", sa.LargeBinary(), nullable=False),
        sa.Column("sirve", sa.Boolean(), nullable=False),
        sa.Column("nota", sa.Float(), nullable=False),
        sa.Column("nota_de_hoy", sa.Float(), nullable=False),
        sa.Column("examen_fijo", sa.Float(), nullable=False),
        sa.Column("examen_fijo_de_hoy", sa.Float(), nullable=False),
        sa.Column("videos", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_ajustes_vision")),
    )
    op.create_index("ix_soc_ajustes_vision_aprendido_en", "soc_ajustes_vision", ["aprendido_en"])
    op.create_table(
        "soc_aprendizajes_noche",
        sa.Column("trabajo", sa.String(40), nullable=False),
        sa.Column("noche", sa.Date(), nullable=False),
        sa.Column("intentos", sa.SmallInteger(), nullable=False, server_default="0"),
        sa.Column("intento_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("listo", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("falla", sa.String(120), nullable=True),
        sa.PrimaryKeyConstraint("trabajo", "noche", name=op.f("pk_soc_aprendizajes_noche")),
    )


def downgrade() -> None:
    op.drop_table("soc_aprendizajes_noche")
    op.drop_table("soc_ajustes_vision")
    op.drop_constraint(op.f("fk_soc_pruebas_orden_red_id_soc_redes_gustos"), "soc_pruebas_orden")
    op.drop_column("soc_pruebas_orden", "red_id")
    op.drop_table("soc_redes_gustos")
    op.drop_column("soc_video_contenido", "temas")
