"""Qué producto, marca y tipo de contenido tiene cada video, y el detalle que se le aprende a cada persona.

Revisión: 0063
Anterior: 0062
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0063"
down_revision: str | None = "0062"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

D, V, G = "soc_premios_detalle", "soc_video_contenido", "soc_gustos_persona"
ORIGENES = "('declarado', 'reconocido', 'persona')"
JSONB = postgresql.JSONB(astext_type=sa.Text())


def upgrade() -> None:
    op.create_table(
        D,
        sa.Column("premio_id", sa.Uuid(), nullable=False),
        sa.Column("producto", sa.String(length=40), nullable=True),
        sa.Column("producto_origen", sa.String(length=12), nullable=True),
        sa.Column("producto_pb", sa.SmallInteger(), nullable=True),
        sa.Column("marca", sa.String(length=40), nullable=True),
        sa.Column("marca_origen", sa.String(length=12), nullable=True),
        sa.Column("marca_pb", sa.SmallInteger(), nullable=True),
        sa.Column("sugerido", JSONB, nullable=True),
        sa.Column("huella", sa.String(length=32), nullable=False),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revisado_por", sa.Uuid(), nullable=True),
        sa.CheckConstraint(f"producto_origen IN {ORIGENES}", name=op.f(f"ck_{D}_producto_origen_valido")),
        sa.CheckConstraint(f"marca_origen IN {ORIGENES}", name=op.f(f"ck_{D}_marca_origen_valido")),
        sa.ForeignKeyConstraint(
            ["premio_id"], ["premios_rifa.id"], name=op.f(f"fk_{D}_premio_id_premios_rifa"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["revisado_por"], ["usuarios.id"], name=op.f(f"fk_{D}_revisado_por_usuarios")),
        sa.PrimaryKeyConstraint("premio_id", name=op.f(f"pk_{D}")),
    )
    op.create_index(f"ix_{D}_por_confirmar", D, ["premio_id"], postgresql_where=sa.text("sugerido IS NOT NULL"))
    op.create_table(
        V,
        sa.Column("video_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=8), nullable=False),
        sa.Column("formato", sa.String(length=24), nullable=True),
        sa.Column("formato_origen", sa.String(length=12), nullable=True),
        sa.Column("visto", JSONB, server_default=sa.text("'{}'"), nullable=False),
        sa.Column("version", sa.SmallInteger(), nullable=False),
        sa.Column("intentos", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("analizado_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("estado IN ('listo', 'fallo')", name=op.f(f"ck_{V}_estado_valido")),
        sa.ForeignKeyConstraint(
            ["video_id"], ["soc_videos.id"], name=op.f(f"fk_{V}_video_id_soc_videos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("video_id", name=op.f(f"pk_{V}")),
    )
    op.add_column(G, sa.Column("detalle", JSONB, server_default=sa.text("'{}'"), nullable=False))
    op.add_column(G, sa.Column("detalle_fuera", JSONB, server_default=sa.text("'[]'"), nullable=False))


def downgrade() -> None:
    op.drop_column(G, "detalle_fuera")
    op.drop_column(G, "detalle")
    op.drop_table(V)
    op.drop_table(D)
