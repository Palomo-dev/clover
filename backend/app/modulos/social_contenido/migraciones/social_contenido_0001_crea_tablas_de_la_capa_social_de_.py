"""crea tablas de la capa social de contenido

Revisión: social_contenido_0001
Anterior: 0007
Creada: 2026-12-01 14:38:38.277797
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "social_contenido_0001"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = ("social_contenido",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Códigos públicos VD-00001 y PR-00001.
    op.execute(sa.schema.CreateSequence(sa.Sequence("soc_video_codigo_seq", start=1)))
    op.execute(sa.schema.CreateSequence(sa.Sequence("soc_pregunta_codigo_seq", start=1)))
    op.create_table(
        "soc_bloqueos",
        sa.Column("bloqueador_id", sa.Uuid(), nullable=False),
        sa.Column("bloqueado_id", sa.Uuid(), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("bloqueador_id <> bloqueado_id", name=op.f("ck_soc_bloqueos_no_a_si_mismo")),
        sa.ForeignKeyConstraint(
            ["bloqueado_id"], ["usuarios.id"], name=op.f("fk_soc_bloqueos_bloqueado_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["bloqueador_id"], ["usuarios.id"], name=op.f("fk_soc_bloqueos_bloqueador_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("bloqueador_id", "bloqueado_id", name=op.f("pk_soc_bloqueos")),
    )
    op.create_index("ix_soc_bloqueos_bloqueado", "soc_bloqueos", ["bloqueado_id"], unique=False)
    op.create_table(
        "soc_perfiles",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("alias", sa.String(length=20), nullable=False),
        sa.Column("foto_ref", sa.String(length=40), nullable=True),
        sa.Column("mostrar_foto", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("mostrar_intereses", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("mostrar_siguiendo", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("mostrar_premios", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("quien_escribe", sa.String(length=12), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("alias ~ '^[a-z0-9._]{3,20}$'", name=op.f("ck_soc_perfiles_alias_formato")),
        sa.CheckConstraint(
            "quien_escribe IN ('todos', 'seguidos', 'nadie')", name=op.f("ck_soc_perfiles_quien_escribe_valido")
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_perfiles_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", name=op.f("pk_soc_perfiles")),
    )
    op.create_index("uq_soc_perfiles_alias", "soc_perfiles", [sa.literal_column("lower(alias)")], unique=True)
    op.create_table(
        "soc_seguimientos",
        sa.Column("seguidor_id", sa.Uuid(), nullable=False),
        sa.Column("seguido_id", sa.Uuid(), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("seguidor_id <> seguido_id", name=op.f("ck_soc_seguimientos_no_a_si_mismo")),
        sa.ForeignKeyConstraint(
            ["seguido_id"], ["usuarios.id"], name=op.f("fk_soc_seguimientos_seguido_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["seguidor_id"], ["usuarios.id"], name=op.f("fk_soc_seguimientos_seguidor_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("seguidor_id", "seguido_id", name=op.f("pk_soc_seguimientos")),
    )
    op.create_index("ix_soc_seguimientos_seguido", "soc_seguimientos", ["seguido_id", "creado_en"], unique=False)
    op.create_table(
        "soc_preguntas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=12),
            server_default=sa.text("'PR-' || lpad(nextval('soc_pregunta_codigo_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("autor_id", sa.Uuid(), nullable=False),
        sa.Column("texto", sa.String(length=280), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("respuesta", sa.String(length=500), nullable=True),
        sa.Column("respondida_por", sa.Uuid(), nullable=True),
        sa.Column("respondida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("respuesta_editada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("respuesta_automatica", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("oculta", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("oculta_origen", sa.String(length=12), nullable=True),
        sa.Column("oculta_motivo", sa.Text(), nullable=True),
        sa.Column("oculta_por", sa.Uuid(), nullable=True),
        sa.Column("oculta_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "oculta_origen IS NULL OR oculta_origen IN ('rifador', 'moderacion')",
            name=op.f("ck_soc_preguntas_oculta_origen_valido"),
        ),
        sa.ForeignKeyConstraint(["autor_id"], ["usuarios.id"], name=op.f("fk_soc_preguntas_autor_id_usuarios")),
        sa.ForeignKeyConstraint(["oculta_por"], ["usuarios.id"], name=op.f("fk_soc_preguntas_oculta_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["respondida_por"], ["usuarios.id"], name=op.f("fk_soc_preguntas_respondida_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_soc_preguntas_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_preguntas")),
        sa.UniqueConstraint("codigo", name=op.f("uq_soc_preguntas_codigo")),
    )
    op.create_index("ix_soc_preguntas_autor_creada", "soc_preguntas", ["autor_id", "creada_en"], unique=False)
    op.create_index("ix_soc_preguntas_rifa_creada", "soc_preguntas", ["rifa_id", "creada_en"], unique=False)
    op.create_table(
        "soc_territorios_rifa",
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("alcance", sa.String(length=16), nullable=False),
        sa.Column("departamentos", sa.ARRAY(sa.String(length=2)), nullable=False),
        sa.Column("fuente", sa.String(length=120), nullable=False),
        sa.Column("actualizado_por", sa.Uuid(), nullable=True),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "alcance = 'nacional' OR cardinality(departamentos) > 0",
            name=op.f("ck_soc_territorios_rifa_departamental_con_departamentos"),
        ),
        sa.CheckConstraint(
            "alcance IN ('nacional', 'departamental')", name=op.f("ck_soc_territorios_rifa_alcance_valido")
        ),
        sa.ForeignKeyConstraint(
            ["actualizado_por"], ["usuarios.id"], name=op.f("fk_soc_territorios_rifa_actualizado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_soc_territorios_rifa_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("rifa_id", name=op.f("pk_soc_territorios_rifa")),
    )
    op.create_table(
        "soc_videos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=12),
            server_default=sa.text("'VD-' || lpad(nextval('soc_video_codigo_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("texto", sa.String(length=150), nullable=False),
        sa.Column("archivo_ref", sa.String(length=40), nullable=False),
        sa.Column("nombre_archivo", sa.String(length=160), nullable=True),
        sa.Column("tamano", sa.BigInteger(), nullable=True),
        sa.Column("portada_ref", sa.String(length=40), nullable=True),
        sa.Column("portada_segundo", sa.SmallInteger(), nullable=True),
        sa.Column("duracion_segundos", sa.SmallInteger(), nullable=False),
        sa.Column("ancho", sa.SmallInteger(), nullable=False),
        sa.Column("alto", sa.SmallInteger(), nullable=False),
        sa.Column("fuente", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("chequeos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("riesgo", sa.String(length=8), nullable=False),
        sa.Column("recibido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responsable_id", sa.Uuid(), nullable=True),
        sa.Column("tomado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decidido_por", sa.Uuid(), nullable=True),
        sa.Column("decidido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivos_rechazo", sa.ARRAY(sa.String(length=40)), nullable=True),
        sa.Column("nota_rifador", sa.String(length=500), nullable=True),
        sa.Column("nota_interna", sa.String(length=500), nullable=True),
        sa.Column("motivo_aprobacion", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("publicado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retirado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retiro_origen", sa.String(length=12), nullable=True),
        sa.Column("retiro_motivo", sa.String(length=500), nullable=True),
        sa.Column("historial", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('en_revision', 'publicado', 'rechazado', 'retirado')", name=op.f("ck_soc_videos_estado_valido")
        ),
        sa.CheckConstraint(
            "retiro_origen IS NULL OR retiro_origen IN ('rifador', 'sistema', 'moderacion')",
            name=op.f("ck_soc_videos_retiro_origen_valido"),
        ),
        sa.CheckConstraint("riesgo IN ('alto', 'medio', 'bajo')", name=op.f("ck_soc_videos_riesgo_valido")),
        sa.CheckConstraint(
            "duracion_segundos > 0 AND ancho > 0 AND alto > 0", name=op.f("ck_soc_videos_medidas_positivas")
        ),
        sa.ForeignKeyConstraint(["decidido_por"], ["usuarios.id"], name=op.f("fk_soc_videos_decidido_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["responsable_id"], ["usuarios.id"], name=op.f("fk_soc_videos_responsable_id_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_soc_videos_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_soc_videos_rifador_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_videos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_soc_videos_codigo")),
    )
    op.create_index("ix_soc_videos_estado_publicado", "soc_videos", ["estado", "publicado_en"], unique=False)
    op.create_index("ix_soc_videos_rifa_estado", "soc_videos", ["rifa_id", "estado"], unique=False)
    op.create_index("ix_soc_videos_rifador_recibido", "soc_videos", ["rifador_id", "recibido_en"], unique=False)
    op.create_table(
        "soc_compartidos",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("video_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=True),
        sa.Column("compartido_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_compartidos_usuario_id_usuarios"), ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["video_id"], ["soc_videos.id"], name=op.f("fk_soc_compartidos_video_id_soc_videos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_compartidos")),
    )
    op.create_index(op.f("ix_soc_compartidos_video_id"), "soc_compartidos", ["video_id"], unique=False)
    op.create_table(
        "soc_descartes",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("video_id", sa.Uuid(), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_descartes_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["video_id"], ["soc_videos.id"], name=op.f("fk_soc_descartes_video_id_soc_videos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "video_id", name=op.f("pk_soc_descartes")),
    )
    op.create_table(
        "soc_guardados",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("video_id", sa.Uuid(), nullable=False),
        sa.Column("guardado_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_guardados_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["video_id"], ["soc_videos.id"], name=op.f("fk_soc_guardados_video_id_soc_videos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "video_id", name=op.f("pk_soc_guardados")),
    )
    op.create_index("ix_soc_guardados_video", "soc_guardados", ["video_id"], unique=False)
    op.create_table(
        "soc_vistas",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("video_id", sa.Uuid(), nullable=False),
        sa.Column("vista_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("segundos", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_vistas_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["video_id"], ["soc_videos.id"], name=op.f("fk_soc_vistas_video_id_soc_videos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "video_id", name=op.f("pk_soc_vistas")),
    )
    op.create_index("ix_soc_vistas_video", "soc_vistas", ["video_id"], unique=False)


def downgrade() -> None:
    # ### commands auto generated by Alembic - please adjust! ###
    op.drop_index("ix_soc_vistas_video", table_name="soc_vistas")
    op.drop_table("soc_vistas")
    op.drop_index("ix_soc_guardados_video", table_name="soc_guardados")
    op.drop_table("soc_guardados")
    op.drop_table("soc_descartes")
    op.drop_index(op.f("ix_soc_compartidos_video_id"), table_name="soc_compartidos")
    op.drop_table("soc_compartidos")
    op.drop_index("ix_soc_videos_rifador_recibido", table_name="soc_videos")
    op.drop_index("ix_soc_videos_rifa_estado", table_name="soc_videos")
    op.drop_index("ix_soc_videos_estado_publicado", table_name="soc_videos")
    op.drop_table("soc_videos")
    op.drop_table("soc_territorios_rifa")
    op.drop_index("ix_soc_preguntas_rifa_creada", table_name="soc_preguntas")
    op.drop_index("ix_soc_preguntas_autor_creada", table_name="soc_preguntas")
    op.drop_table("soc_preguntas")
    op.drop_index("ix_soc_seguimientos_seguido", table_name="soc_seguimientos")
    op.drop_table("soc_seguimientos")
    op.drop_index("uq_soc_perfiles_alias", table_name="soc_perfiles")
    op.drop_table("soc_perfiles")
    op.drop_index("ix_soc_bloqueos_bloqueado", table_name="soc_bloqueos")
    op.drop_table("soc_bloqueos")
    op.execute(sa.schema.DropSequence(sa.Sequence("soc_pregunta_codigo_seq")))
    op.execute(sa.schema.DropSequence(sa.Sequence("soc_video_codigo_seq")))
