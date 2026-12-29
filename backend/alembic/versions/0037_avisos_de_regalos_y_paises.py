"""Regalos con avisos, más información en un reclamo, «Avísame cuando abran» y por qué no interesa un video.

- `reg_avisos_pedidos`: quién pidió «Avísame cuando elijan» en cada regalo.
- `reg_reclamos_informacion`: lo que se agrega a un regalo que está en revisión.
- `reg_ganadores`: qué plazo de entrega y de confirmación ya se recordó.
- `paises_intereses`: quién quiere saber cuándo abre Clover en otro país.
- `soc_descartes.motivo`: precio o combo.

Revisión: 0037
Anterior: 0035
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0037"
down_revision: str | None = "0035"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reg_avisos_pedidos",
        sa.Column("ronda_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("pedido_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["ronda_id"], ["reg_rondas.id"], name=op.f("fk_reg_avisos_pedidos_ronda_id_reg_rondas"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_reg_avisos_pedidos_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("ronda_id", "usuario_id", name=op.f("pk_reg_avisos_pedidos")),
    )
    op.create_index(op.f("ix_reg_avisos_pedidos_usuario_id"), "reg_avisos_pedidos", ["usuario_id"])
    op.create_table(
        "reg_reclamos_informacion",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ganador_id", sa.Uuid(), nullable=False),
        sa.Column("reclamo", sa.SmallInteger(), nullable=False),
        sa.Column("texto", sa.String(length=500), nullable=True),
        sa.Column("archivo_ref", sa.String(length=40), nullable=True),
        sa.Column("agregada_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["ganador_id"], ["reg_ganadores.id"], name=op.f("fk_reg_reclamos_informacion_ganador_id_reg_ganadores")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reg_reclamos_informacion")),
    )
    op.create_index(op.f("ix_reg_reclamos_informacion_ganador_id"), "reg_reclamos_informacion", ["ganador_id"])
    op.add_column("reg_ganadores", sa.Column("entrega_recordada_para", sa.DateTime(timezone=True), nullable=True))
    op.add_column("reg_ganadores", sa.Column("confirmar_recordado_para", sa.DateTime(timezone=True), nullable=True))
    op.create_table(
        "paises_intereses",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("pais", sa.String(length=2), nullable=False),
        sa.Column("pedido_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_paises_intereses_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["pais"], ["paises.codigo"], name=op.f("fk_paises_intereses_pais_paises")),
        sa.PrimaryKeyConstraint("usuario_id", "pais", name=op.f("pk_paises_intereses")),
    )
    op.create_index(op.f("ix_paises_intereses_pais"), "paises_intereses", ["pais"])
    op.add_column("soc_descartes", sa.Column("motivo", sa.String(length=10), nullable=True))
    op.create_check_constraint(
        op.f("ck_soc_descartes_motivo_valido"), "soc_descartes", "motivo IS NULL OR motivo IN ('precio', 'combo')"
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_soc_descartes_motivo_valido"), "soc_descartes", type_="check")
    op.drop_column("soc_descartes", "motivo")
    op.drop_table("paises_intereses")
    op.drop_column("reg_ganadores", "confirmar_recordado_para")
    op.drop_column("reg_ganadores", "entrega_recordada_para")
    op.drop_table("reg_reclamos_informacion")
    op.drop_table("reg_avisos_pedidos")
