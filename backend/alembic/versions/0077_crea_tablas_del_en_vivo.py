"""Crea las tablas del en vivo del rifador: transmisiones, comentarios, me gusta, recordatorios y reportes.

Revisión: 0077
Anterior: 0076
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0077"
down_revision: str | None = "0076"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "viv_en_vivos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("programado_para", sa.DateTime(timezone=True), nullable=True),
        sa.Column("prueba_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("inicio_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fin_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fin_motivo", sa.String(length=16), nullable=True),
        sa.Column("senal_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("avisar", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("fijado_id", sa.BigInteger(), nullable=True),
        sa.Column("pico", sa.Integer(), server_default="0", nullable=False),
        sa.Column("estudio", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'"), nullable=False),
        sa.Column("resumen", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("grabacion", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("grabacion_hasta", sa.Date(), nullable=True),
        sa.Column("corte_motivo", sa.String(length=40), nullable=True),
        sa.Column("corte_detalle", sa.Text(), nullable=True),
        sa.Column("corte_por", sa.Uuid(), nullable=True),
        sa.Column("levantado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("levantado_por", sa.Uuid(), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('programado', 'en_prueba', 'en_vivo', 'terminado', 'cortado', 'cancelado')",
            name=op.f("ck_viv_en_vivos_estado_valido"),
        ),
        sa.ForeignKeyConstraint(["corte_por"], ["usuarios.id"], name=op.f("fk_viv_en_vivos_corte_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["levantado_por"], ["usuarios.id"], name=op.f("fk_viv_en_vivos_levantado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_viv_en_vivos_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_viv_en_vivos_rifador_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_viv_en_vivos")),
    )
    op.create_index(op.f("ix_viv_en_vivos_rifa_id"), "viv_en_vivos", ["rifa_id"], unique=False)
    op.create_index("ix_viv_en_vivos_rifador", "viv_en_vivos", ["rifador_id", "creado_en"], unique=False)
    op.create_index(
        "uq_viv_en_vivos_abierto",
        "viv_en_vivos",
        ["rifa_id"],
        unique=True,
        postgresql_where=sa.text("estado IN ('programado', 'en_prueba', 'en_vivo')"),
    )
    op.create_table(
        "viv_callados",
        sa.Column("en_vivo_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["en_vivo_id"],
            ["viv_en_vivos.id"],
            name=op.f("fk_viv_callados_en_vivo_id_viv_en_vivos"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_viv_callados_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("en_vivo_id", "usuario_id", name=op.f("pk_viv_callados")),
    )
    op.create_table(
        "viv_comentarios",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("en_vivo_id", sa.Uuid(), nullable=False),
        sa.Column("autor_id", sa.Uuid(), nullable=False),
        sa.Column("del_rifador", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("de_clover", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("texto", sa.String(length=200), nullable=False),
        sa.Column("responde_a", sa.BigInteger(), nullable=True),
        sa.Column("en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("quitado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("quitado_por", sa.Uuid(), nullable=True),
        sa.ForeignKeyConstraint(["autor_id"], ["usuarios.id"], name=op.f("fk_viv_comentarios_autor_id_usuarios")),
        sa.ForeignKeyConstraint(
            ["en_vivo_id"],
            ["viv_en_vivos.id"],
            name=op.f("fk_viv_comentarios_en_vivo_id_viv_en_vivos"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["quitado_por"], ["usuarios.id"], name=op.f("fk_viv_comentarios_quitado_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_viv_comentarios")),
    )
    op.create_index("ix_viv_comentarios_en_vivo", "viv_comentarios", ["en_vivo_id", "id"], unique=False)
    op.create_table(
        "viv_me_gusta",
        sa.Column("en_vivo_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["en_vivo_id"],
            ["viv_en_vivos.id"],
            name=op.f("fk_viv_me_gusta_en_vivo_id_viv_en_vivos"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_viv_me_gusta_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("en_vivo_id", "usuario_id", name=op.f("pk_viv_me_gusta")),
    )
    op.create_table(
        "viv_presencias",
        sa.Column("en_vivo_id", sa.Uuid(), nullable=False),
        sa.Column("sesion", sa.Uuid(), nullable=False),
        sa.Column("ultima_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["en_vivo_id"],
            ["viv_en_vivos.id"],
            name=op.f("fk_viv_presencias_en_vivo_id_viv_en_vivos"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("en_vivo_id", "sesion", name=op.f("pk_viv_presencias")),
    )
    op.create_table(
        "viv_recordatorios",
        sa.Column("en_vivo_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["en_vivo_id"],
            ["viv_en_vivos.id"],
            name=op.f("fk_viv_recordatorios_en_vivo_id_viv_en_vivos"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_viv_recordatorios_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("en_vivo_id", "usuario_id", name=op.f("pk_viv_recordatorios")),
    )
    op.create_table(
        "viv_reportes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("en_vivo_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("comentario_id", sa.BigInteger(), nullable=True),
        sa.Column("motivo", sa.String(length=40), nullable=False),
        sa.Column("detalle", sa.String(length=500), nullable=True),
        sa.Column("en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("resuelto_por", sa.Uuid(), nullable=True),
        sa.Column("resuelto_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "estado IN ('abierto', 'con_corte', 'sin_falta')", name=op.f("ck_viv_reportes_estado_valido")
        ),
        sa.ForeignKeyConstraint(
            ["comentario_id"], ["viv_comentarios.id"], name=op.f("fk_viv_reportes_comentario_id_viv_comentarios")
        ),
        sa.ForeignKeyConstraint(
            ["en_vivo_id"], ["viv_en_vivos.id"], name=op.f("fk_viv_reportes_en_vivo_id_viv_en_vivos")
        ),
        sa.ForeignKeyConstraint(["resuelto_por"], ["usuarios.id"], name=op.f("fk_viv_reportes_resuelto_por_usuarios")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_viv_reportes_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_viv_reportes")),
        sa.UniqueConstraint(
            "en_vivo_id",
            "usuario_id",
            "comentario_id",
            name=op.f("uq_viv_reportes_en_vivo_id"),
            postgresql_nulls_not_distinct=True,
        ),
    )


def downgrade() -> None:
    op.drop_table("viv_reportes")
    op.drop_table("viv_recordatorios")
    op.drop_table("viv_presencias")
    op.drop_table("viv_me_gusta")
    op.drop_index("ix_viv_comentarios_en_vivo", table_name="viv_comentarios")
    op.drop_table("viv_comentarios")
    op.drop_table("viv_callados")
    op.drop_index(
        "uq_viv_en_vivos_abierto",
        table_name="viv_en_vivos",
        postgresql_where=sa.text("estado IN ('programado', 'en_prueba', 'en_vivo')"),
    )
    op.drop_index("ix_viv_en_vivos_rifador", table_name="viv_en_vivos")
    op.drop_index(op.f("ix_viv_en_vivos_rifa_id"), table_name="viv_en_vivos")
    op.drop_table("viv_en_vivos")
