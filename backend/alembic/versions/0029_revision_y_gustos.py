"""Revisión automática en semáforo y Descubrir según el gusto (encargo del 24/12/2026).

Tablas `rev_*` y `soc_*`, el análisis de cada video y la huella del número de cuenta (con secreto) para saber si dos
rifadores usan la misma. Los pesos viejos de Descubrir (`soc_feed_*`) se borran: los nuevos los siembra el catálogo.

Revisión: 0029
Anterior: 0028
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0029"
down_revision: str | None = "0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(sa.schema.CreateSequence(sa.Sequence("rev_revision_codigo_seq")))
    op.create_table(
        "rev_cambios_area",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("area", sa.String(length=16), nullable=False),
        sa.Column("desde", sa.String(length=16), nullable=False),
        sa.Column("hacia", sa.String(length=16), nullable=False),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=False),
        sa.Column("explicacion", sa.Text(), nullable=False),
        sa.Column("por", sa.Uuid(), nullable=True),
        sa.Column("aprobado_por", sa.Uuid(), nullable=True),
        sa.Column("en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "area IN ('identidad', 'papeles', 'videos', 'rifas')", name=op.f("ck_rev_cambios_area_area_valido")
        ),
        sa.CheckConstraint(
            "hacia IN ('apagada', 'observacion', 'encendida')", name=op.f("ck_rev_cambios_area_hacia_valido")
        ),
        sa.ForeignKeyConstraint(
            ["aprobado_por"], ["usuarios.id"], name=op.f("fk_rev_cambios_area_aprobado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["por"], ["usuarios.id"], name=op.f("fk_rev_cambios_area_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rev_cambios_area")),
    )
    op.create_index("ix_rev_cambios_area", "rev_cambios_area", ["area", "en"], unique=False)
    op.create_table(
        "rev_revisiones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'RV-' || lpad(nextval('rev_revision_codigo_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("area", sa.String(length=16), nullable=False),
        sa.Column("objeto_id", sa.String(length=64), nullable=False),
        sa.Column("objeto_codigo", sa.String(length=64), nullable=False),
        sa.Column("objeto_nombre", sa.String(length=160), nullable=True),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("modo", sa.String(length=16), nullable=False),
        sa.Column("color", sa.String(length=10), nullable=True),
        sa.Column("accion", sa.String(length=24), nullable=False),
        sa.Column("condiciones", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("version_reglas", sa.String(length=32), nullable=True),
        sa.Column("minimos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("sin_analisis", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("intentos", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("reintentar_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revisada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision_persona", sa.String(length=12), nullable=True),
        sa.Column("decidida_por", sa.Uuid(), nullable=True),
        sa.Column("decidida_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "accion <> 'aprobada_sola' OR color = 'verde'", name=op.f("ck_rev_revisiones_solo_lo_claro_pasa_solo")
        ),
        sa.CheckConstraint(
            "accion IN ('pendiente', 'solo_anotada', 'aprobada_sola', 'lista_para_aprobar', 'a_una_persona', "
            "'frenada', 'descartada')",
            name=op.f("ck_rev_revisiones_accion_valido"),
        ),
        sa.CheckConstraint(
            "area <> 'rifas' OR accion <> 'aprobada_sola'", name=op.f("ck_rev_revisiones_rifa_la_aprueba_una_persona")
        ),
        sa.CheckConstraint(
            "area IN ('identidad', 'papeles', 'videos', 'rifas')", name=op.f("ck_rev_revisiones_area_valido")
        ),
        sa.CheckConstraint(
            "color IS NULL OR color IN ('verde', 'amarillo', 'rojo')", name=op.f("ck_rev_revisiones_color_valido")
        ),
        sa.CheckConstraint(
            "decision_persona IS NULL OR decision_persona IN ('aprobo', 'no_aprobo')",
            name=op.f("ck_rev_revisiones_decision_valida"),
        ),
        sa.CheckConstraint(
            "modo IN ('apagada', 'observacion', 'encendida')", name=op.f("ck_rev_revisiones_modo_valido")
        ),
        sa.ForeignKeyConstraint(
            ["decidida_por"], ["usuarios.id"], name=op.f("fk_rev_revisiones_decidida_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_rev_revisiones_rifador_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rev_revisiones")),
        sa.UniqueConstraint("codigo", name=op.f("uq_rev_revisiones_codigo")),
    )
    op.create_index("ix_rev_revisiones_area_dia", "rev_revisiones", ["area", "creada_en"], unique=False)
    op.create_index("ix_rev_revisiones_objeto", "rev_revisiones", ["area", "objeto_id", "creada_en"], unique=False)
    op.create_index(
        "ix_rev_revisiones_pendientes",
        "rev_revisiones",
        ["reintentar_en"],
        unique=False,
        postgresql_where=sa.text("reintentar_en IS NOT NULL"),
    )
    op.create_index(op.f("ix_rev_revisiones_rifador_id"), "rev_revisiones", ["rifador_id"], unique=False)
    op.create_table(
        "soc_gustos_persona",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("aprender", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("cierran_pronto", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("nuevas", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("distinto", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("ajustes", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'"), nullable=False),
        sa.Column("aprendido", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'"), nullable=False),
        sa.Column("calculado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("pendiente", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("borrado_en", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_gustos_persona_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", name=op.f("pk_soc_gustos_persona")),
    )
    op.create_table(
        "soc_gustos_senales",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("tipo", sa.String(length=12), nullable=False),
        sa.Column("objeto_id", sa.Uuid(), nullable=False),
        sa.Column("categoria", sa.String(length=40), nullable=False),
        sa.Column("fuerza", sa.Float(), nullable=False),
        sa.Column("en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "tipo IN ('vista', 'guardado', 'compartido', 'pregunta', 'compra', 'descarte')",
            name=op.f("ck_soc_gustos_senales_tipo_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_soc_gustos_senales_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "tipo", "objeto_id", "categoria", name=op.f("pk_soc_gustos_senales")),
    )
    op.create_index("ix_soc_gustos_senales_en", "soc_gustos_senales", ["en"], unique=False)
    op.create_table(
        "soc_listas_descubrir",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=True),
        sa.Column("clave", sa.String(length=40), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("videos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("corte", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("apartados", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"],
            ["usuarios.id"],
            name=op.f("fk_soc_listas_descubrir_usuario_id_usuarios"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_soc_listas_descubrir")),
    )
    op.create_index("ix_soc_listas_descubrir_clave", "soc_listas_descubrir", ["clave", "creada_en"], unique=False)
    op.create_index("ix_soc_listas_descubrir_creada", "soc_listas_descubrir", ["creada_en"], unique=False)
    op.create_index(op.f("ix_soc_listas_descubrir_usuario_id"), "soc_listas_descubrir", ["usuario_id"], unique=False)
    op.create_table(
        "rev_muestras",
        sa.Column("revision_id", sa.Uuid(), nullable=False),
        sa.Column("area", sa.String(length=16), nullable=False),
        sa.Column("origen", sa.String(length=12), nullable=False),
        sa.Column("elegida_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("condicion", sa.String(length=40), nullable=True),
        sa.Column("explicacion", sa.Text(), nullable=True),
        sa.Column("mirada_por", sa.Uuid(), nullable=True),
        sa.Column("mirada_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "estado <> 'error' OR explicacion IS NOT NULL", name=op.f("ck_rev_muestras_error_con_explicacion")
        ),
        sa.CheckConstraint("estado IN ('pendiente', 'bien', 'error')", name=op.f("ck_rev_muestras_estado_valido")),
        sa.CheckConstraint("origen IN ('azar', 'reportes')", name=op.f("ck_rev_muestras_origen_valido")),
        sa.ForeignKeyConstraint(["mirada_por"], ["usuarios.id"], name=op.f("fk_rev_muestras_mirada_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["revision_id"],
            ["rev_revisiones.id"],
            name=op.f("fk_rev_muestras_revision_id_rev_revisiones"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("revision_id", name=op.f("pk_rev_muestras")),
    )
    op.create_index("ix_rev_muestras_area_estado", "rev_muestras", ["area", "estado", "elegida_en"], unique=False)
    op.create_table(
        "soc_rifas_pulso",
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("personas", sa.Integer(), nullable=False),
        sa.Column("interes", sa.Float(), nullable=False),
        sa.Column("calculado_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_soc_rifas_pulso_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("rifa_id", name=op.f("pk_soc_rifas_pulso")),
    )
    op.create_table(
        "soc_video_premios",
        sa.Column("video_id", sa.Uuid(), nullable=False),
        sa.Column("premio_id", sa.Uuid(), nullable=False),
        sa.Column("desde", sa.SmallInteger(), nullable=True),
        sa.Column("hasta", sa.SmallInteger(), nullable=True),
        sa.Column("seguridad_pb", sa.SmallInteger(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("revisado_por", sa.Uuid(), nullable=True),
        sa.Column("revisado_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "estado IN ('reconocido', 'por_confirmar', 'confirmado', 'no_aparece')",
            name=op.f("ck_soc_video_premios_estado_valido"),
        ),
        sa.CheckConstraint(
            "desde IS NULL OR (desde >= 0 AND hasta > desde)", name=op.f("ck_soc_video_premios_segundos_en_orden")
        ),
        sa.ForeignKeyConstraint(
            ["premio_id"],
            ["premios_rifa.id"],
            name=op.f("fk_soc_video_premios_premio_id_premios_rifa"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["revisado_por"], ["usuarios.id"], name=op.f("fk_soc_video_premios_revisado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["video_id"], ["soc_videos.id"], name=op.f("fk_soc_video_premios_video_id_soc_videos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("video_id", "premio_id", name=op.f("pk_soc_video_premios")),
    )
    op.create_index(
        "ix_soc_video_premios_por_confirmar",
        "soc_video_premios",
        ["video_id"],
        unique=False,
        postgresql_where=sa.text("estado = 'por_confirmar'"),
    )
    op.add_column("cuentas_bancarias", sa.Column("huella_numero", sa.String(length=64), nullable=True))
    op.create_index(op.f("ix_cuentas_bancarias_huella_numero"), "cuentas_bancarias", ["huella_numero"], unique=False)
    op.add_column("soc_videos", sa.Column("analisis", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.execute("DELETE FROM parametros WHERE clave LIKE 'soc_feed_%'")


def downgrade() -> None:
    op.drop_column("soc_videos", "analisis")
    op.drop_index(op.f("ix_cuentas_bancarias_huella_numero"), table_name="cuentas_bancarias")
    op.drop_column("cuentas_bancarias", "huella_numero")
    op.drop_index(
        "ix_soc_video_premios_por_confirmar",
        table_name="soc_video_premios",
        postgresql_where=sa.text("estado = 'por_confirmar'"),
    )
    op.drop_table("soc_video_premios")
    op.drop_table("soc_rifas_pulso")
    op.drop_index("ix_rev_muestras_area_estado", table_name="rev_muestras")
    op.drop_table("rev_muestras")
    op.drop_index(op.f("ix_soc_listas_descubrir_usuario_id"), table_name="soc_listas_descubrir")
    op.drop_index("ix_soc_listas_descubrir_creada", table_name="soc_listas_descubrir")
    op.drop_index("ix_soc_listas_descubrir_clave", table_name="soc_listas_descubrir")
    op.drop_table("soc_listas_descubrir")
    op.drop_index("ix_soc_gustos_senales_en", table_name="soc_gustos_senales")
    op.drop_table("soc_gustos_senales")
    op.drop_table("soc_gustos_persona")
    op.drop_index(op.f("ix_rev_revisiones_rifador_id"), table_name="rev_revisiones")
    op.drop_index(
        "ix_rev_revisiones_pendientes",
        table_name="rev_revisiones",
        postgresql_where=sa.text("reintentar_en IS NOT NULL"),
    )
    op.drop_index("ix_rev_revisiones_objeto", table_name="rev_revisiones")
    op.drop_index("ix_rev_revisiones_area_dia", table_name="rev_revisiones")
    op.drop_table("rev_revisiones")
    op.drop_index("ix_rev_cambios_area", table_name="rev_cambios_area")
    op.drop_table("rev_cambios_area")
    op.execute(sa.schema.DropSequence(sa.Sequence("rev_revision_codigo_seq")))
