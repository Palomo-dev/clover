"""Guardar una rifa aunque no tenga video.

Antes se guardaba el video, así que una rifa sin video publicado no se podía guardar. `soc_rifas_guardadas` dice qué
rifas guardó cada persona; empieza con las de los videos que ya habían guardado.

Revisión: 0044
Anterior: 0043
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0044"
down_revision: str | None = "0043"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "soc_rifas_guardadas",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("guardada_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_rifas_guardadas_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_soc_rifas_guardadas_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "rifa_id", name=op.f("pk_soc_rifas_guardadas")),
    )
    op.create_index("ix_soc_rifas_guardadas_rifa", "soc_rifas_guardadas", ["rifa_id"])
    op.execute(
        "INSERT INTO soc_rifas_guardadas (usuario_id, rifa_id, guardada_en) "
        "SELECT g.usuario_id, v.rifa_id, max(g.guardado_en) FROM soc_guardados g "
        "JOIN soc_videos v ON v.id = g.video_id GROUP BY g.usuario_id, v.rifa_id"
    )


def downgrade() -> None:
    op.drop_table("soc_rifas_guardadas")
