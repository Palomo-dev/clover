"""Crea las tablas del asistente (C30, C31, R27, R28, A16). Aditiva: no toca tablas del núcleo.

Revisión: asistente_0001
Anterior: 0007
Creada: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "asistente_0001"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = ("asistente",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "asi_consumo",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("dia", sa.Date(), nullable=False),
        sa.Column("mensajes", sa.Integer(), nullable=False),
        sa.Column("tokens_entrada", sa.BigInteger(), nullable=False),
        sa.Column("tokens_salida", sa.BigInteger(), nullable=False),
        sa.Column("costo", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_asi_consumo_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", "dia", name=op.f("pk_asi_consumo")),
    )
    op.create_table(
        "asi_conversaciones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("app", sa.String(length=16), nullable=False),
        sa.Column("contexto", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("actividad_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("borrada_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("app IN ('compradores', 'rifadores')", name=op.f("ck_asi_conversaciones_app_valido")),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_asi_conversaciones_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asi_conversaciones")),
    )
    op.create_index("ix_asi_conversaciones_usuario", "asi_conversaciones", ["usuario_id", "actividad_en"], unique=False)
    op.create_table(
        "asi_limites",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("limite_mes", sa.Integer(), nullable=False),
        sa.Column("hasta", sa.Date(), nullable=False),
        sa.Column("motivo_codigo", sa.String(length=40), nullable=False),
        sa.Column("motivo_detalle", sa.Text(), nullable=True),
        sa.Column("actor_id", sa.Uuid(), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["actor_id"], ["usuarios.id"], name=op.f("fk_asi_limites_actor_id_usuarios"), ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_asi_limites_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", name=op.f("pk_asi_limites")),
    )
    op.create_table(
        "asi_pausas",
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("hasta", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_asi_pausas_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("usuario_id", name=op.f("pk_asi_pausas")),
    )
    op.create_table(
        "asi_acciones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("conversacion_id", sa.Uuid(), nullable=True),
        sa.Column("tipo", sa.String(length=24), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("datos", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("resultado", postgresql.JSONB(astext_type=Text()), nullable=True),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("resuelta_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'confirmada', 'cancelada', 'vencida', 'deshecha')",
            name=op.f("ck_asi_acciones_estado_valido"),
        ),
        sa.CheckConstraint(
            "tipo IN ('reservar', 'aplicar_descripcion', 'aplicar_factura', 'usar_texto', 'usar_guion', 'agregar_subtitulos', 'pausar_hoy')",  # noqa: E501
            name=op.f("ck_asi_acciones_tipo_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["conversacion_id"],
            ["asi_conversaciones.id"],
            name=op.f("fk_asi_acciones_conversacion_id_asi_conversaciones"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_asi_acciones_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asi_acciones")),
    )
    op.create_index("ix_asi_acciones_usuario", "asi_acciones", ["usuario_id", "creada_en"], unique=False)
    op.create_table(
        "asi_mensajes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("orden", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("conversacion_id", sa.Uuid(), nullable=False),
        sa.Column("rol", sa.String(length=16), nullable=False),
        sa.Column("texto", sa.Text(), nullable=False),
        sa.Column("bloques", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("sugerencias", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("herramientas", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("senales", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("tokens_entrada", sa.Integer(), nullable=False),
        sa.Column("tokens_salida", sa.Integer(), nullable=False),
        sa.Column("costo", sa.Integer(), nullable=False),
        sa.Column("proveedor", sa.String(length=16), nullable=True),
        sa.Column("modelo", sa.String(length=64), nullable=True),
        sa.Column("interrumpida", sa.Boolean(), nullable=False),
        sa.Column("valoracion", sa.String(length=16), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("rol IN ('usuario', 'asistente', 'equipo')", name=op.f("ck_asi_mensajes_rol_valido")),
        sa.ForeignKeyConstraint(
            ["conversacion_id"],
            ["asi_conversaciones.id"],
            name=op.f("fk_asi_mensajes_conversacion_id_asi_conversaciones"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asi_mensajes")),
        sa.UniqueConstraint("orden", name=op.f("uq_asi_mensajes_orden")),
    )
    op.create_index("ix_asi_mensajes_conversacion", "asi_mensajes", ["conversacion_id", "orden"], unique=False)
    op.create_table(
        "asi_automaticas",
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("activa", sa.Boolean(), nullable=False),
        sa.Column("modo", sa.String(length=16), nullable=False),
        sa.Column("temas", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("temas_pausados", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("activada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("actualizada_por", sa.Uuid(), nullable=True),
        sa.Column("actualizada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("modo IN ('espera', 'al_instante')", name=op.f("ck_asi_automaticas_modo_valido")),
        sa.ForeignKeyConstraint(
            ["actualizada_por"],
            ["usuarios.id"],
            name=op.f("fk_asi_automaticas_actualizada_por_usuarios"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_asi_automaticas_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("rifa_id", name=op.f("pk_asi_automaticas")),
    )
    op.create_table(
        "asi_automaticas_registro",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("conversacion_ref", sa.String(length=64), nullable=False),
        sa.Column("mensaje_ref", sa.String(length=64), nullable=True),
        sa.Column("autor_id", sa.Uuid(), nullable=True),
        sa.Column("alias", sa.String(length=60), nullable=False),
        sa.Column("pregunta", sa.Text(), nullable=False),
        sa.Column("respuesta", sa.Text(), nullable=True),
        sa.Column("tema", sa.String(length=24), nullable=True),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("motivo", sa.String(length=40), nullable=True),
        sa.Column("responder_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("enviado_ref", sa.String(length=64), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'respondida', 'pasada', 'cancelada')",
            name=op.f("ck_asi_automaticas_registro_estado_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["autor_id"],
            ["usuarios.id"],
            name=op.f("fk_asi_automaticas_registro_autor_id_usuarios"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_asi_automaticas_registro_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asi_automaticas_registro")),
    )
    op.create_index("ix_asi_registro_pendientes", "asi_automaticas_registro", ["estado", "responder_en"], unique=False)
    op.create_index("ix_asi_registro_rifa", "asi_automaticas_registro", ["rifa_id", "creada_en"], unique=False)
    op.execute("CREATE SEQUENCE IF NOT EXISTS asi_caso_codigo_seq START 1")
    op.create_table(
        "asi_casos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'AS-' || lpad(nextval('asi_caso_codigo_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("origen", sa.String(length=24), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("riesgo", sa.String(length=8), nullable=False),
        sa.Column("fallas", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=True),
        sa.Column("conversacion_id", sa.Uuid(), nullable=True),
        sa.Column("mensaje_id", sa.Uuid(), nullable=True),
        sa.Column("registro_id", sa.Uuid(), nullable=True),
        sa.Column("rifa_id", sa.Uuid(), nullable=True),
        sa.Column("queja", postgresql.JSONB(astext_type=Text()), nullable=True),
        sa.Column("hallazgos", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("copia", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("respuesta_original", sa.Text(), nullable=False),
        sa.Column("borrador", sa.Text(), nullable=True),
        sa.Column("correccion", sa.Text(), nullable=True),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.Column("destino", sa.String(length=40), nullable=True),
        sa.Column("motivo_codigo", sa.String(length=40), nullable=True),
        sa.Column("motivo_detalle", sa.Text(), nullable=True),
        sa.Column("responsable_id", sa.Uuid(), nullable=True),
        sa.Column("aviso_enviado", sa.Boolean(), nullable=False),
        sa.Column("historial", postgresql.JSONB(astext_type=Text()), nullable=False),
        sa.Column("recibido_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("resuelto_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "estado IN ('por_revisar', 'corregida', 'escalada', 'cerrada')", name=op.f("ck_asi_casos_estado_valido")
        ),
        sa.CheckConstraint(
            "origen IN ('queja', 'duda', 'deteccion', 'automatica_reportada')", name=op.f("ck_asi_casos_origen_valido")
        ),
        sa.CheckConstraint("riesgo IN ('alto', 'medio', 'bajo')", name=op.f("ck_asi_casos_riesgo_valido")),
        sa.ForeignKeyConstraint(
            ["conversacion_id"],
            ["asi_conversaciones.id"],
            name=op.f("fk_asi_casos_conversacion_id_asi_conversaciones"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["mensaje_id"], ["asi_mensajes.id"], name=op.f("fk_asi_casos_mensaje_id_asi_mensajes"), ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["registro_id"],
            ["asi_automaticas_registro.id"],
            name=op.f("fk_asi_casos_registro_id_asi_automaticas_registro"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["responsable_id"], ["usuarios.id"], name=op.f("fk_asi_casos_responsable_id_usuarios"), ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_asi_casos_rifa_id_rifas"), ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_asi_casos_usuario_id_usuarios"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asi_casos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_asi_casos_codigo")),
    )
    op.create_index("ix_asi_casos_estado", "asi_casos", ["estado", "recibido_en"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_asi_casos_estado", table_name="asi_casos")
    op.drop_table("asi_casos")
    op.execute("DROP SEQUENCE IF EXISTS asi_caso_codigo_seq")
    op.drop_index("ix_asi_registro_pendientes", table_name="asi_automaticas_registro")
    op.drop_index("ix_asi_registro_rifa", table_name="asi_automaticas_registro")
    op.drop_table("asi_automaticas_registro")
    op.drop_table("asi_automaticas")
    op.drop_index("ix_asi_mensajes_conversacion", table_name="asi_mensajes")
    op.drop_table("asi_mensajes")
    op.drop_index("ix_asi_acciones_usuario", table_name="asi_acciones")
    op.drop_table("asi_acciones")
    op.drop_table("asi_pausas")
    op.drop_table("asi_limites")
    op.drop_index("ix_asi_conversaciones_usuario", table_name="asi_conversaciones")
    op.drop_table("asi_conversaciones")
    op.drop_table("asi_consumo")
