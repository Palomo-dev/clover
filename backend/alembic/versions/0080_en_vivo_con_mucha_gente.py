"""El en vivo con cien mil personas: cuántos miran por muestra, me gusta contados aparte y los comentarios propios.

La versión anterior de la API sigue sirviendo con esto: lo nuevo tiene valor de fábrica.

Revisión: 0080
Anterior: 0079
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0080"
down_revision: str | None = "0079"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "viv_medidas",
        sa.Column("en_vivo_id", sa.Uuid(), nullable=False),
        sa.Column("uno_de", sa.Integer(), server_default="1", nullable=False),
        sa.Column("antes", sa.Integer(), server_default="1", nullable=False),
        sa.Column("desde", sa.DateTime(timezone=True), nullable=True),
        sa.Column("me_gusta", sa.Integer(), server_default="0", nullable=False),
        sa.ForeignKeyConstraint(
            ["en_vivo_id"], ["viv_en_vivos.id"], name=op.f("fk_viv_medidas_en_vivo_id_viv_en_vivos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("en_vivo_id", name=op.f("pk_viv_medidas")),
    )
    op.execute(
        "INSERT INTO viv_medidas (en_vivo_id, me_gusta) SELECT en_vivo_id, count(*) FROM viv_me_gusta "
        "GROUP BY en_vivo_id"
    )
    op.add_column("viv_presencias", sa.Column("peso", sa.Integer(), server_default="1", nullable=False))
    op.create_index(
        "ix_viv_comentarios_de_la_casa",
        "viv_comentarios",
        ["en_vivo_id", "id"],
        postgresql_where=sa.text("del_rifador OR de_clover"),
    )


def downgrade() -> None:
    op.drop_index("ix_viv_comentarios_de_la_casa", table_name="viv_comentarios")
    op.drop_column("viv_presencias", "peso")
    op.drop_table("viv_medidas")
