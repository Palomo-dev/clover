"""crea tablas de mensajes, reportes y sanciones

Revisión: social_mensajes_0001
Anterior: 0007
Creada: 2026-12-01 14:41:04.515735
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "social_mensajes_0001"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = ("social_mensajes",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE IF NOT EXISTS msj_conversacion_codigo_seq START 1")
    op.execute("CREATE SEQUENCE IF NOT EXISTS msj_reporte_codigo_seq START 1")
    op.execute("CREATE SEQUENCE IF NOT EXISTS msj_sancion_codigo_seq START 1")
    op.execute("CREATE SEQUENCE IF NOT EXISTS msj_apelacion_codigo_seq START 1")
    op.create_table(
        "msj_casos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("codigo", sa.String(length=16), nullable=False),
        sa.Column("objeto_tipo", sa.String(length=24), nullable=False),
        sa.Column("objeto_id", sa.String(length=64), nullable=False),
        sa.Column("reportado_id", sa.Uuid(), nullable=True),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("riesgo", sa.String(length=8), nullable=False),
        sa.Column("motivo_principal", sa.String(length=48), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responsable_id", sa.Uuid(), nullable=True),
        sa.Column("tomado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resuelto_por", sa.Uuid(), nullable=True),
        sa.Column("resuelto_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("sancion_id", sa.Uuid(), nullable=True),
        sa.Column("reclamo_pasado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('por_revisar', 'sancionado', 'descartado')", name=op.f("ck_msj_casos_estado_valido")
        ),
        sa.CheckConstraint("riesgo IN ('alto', 'medio', 'bajo')", name=op.f("ck_msj_casos_riesgo_valido")),
        sa.ForeignKeyConstraint(["reportado_id"], ["usuarios.id"], name=op.f("fk_msj_casos_reportado_id_usuarios")),
        sa.ForeignKeyConstraint(["responsable_id"], ["usuarios.id"], name=op.f("fk_msj_casos_responsable_id_usuarios")),
        sa.ForeignKeyConstraint(["resuelto_por"], ["usuarios.id"], name=op.f("fk_msj_casos_resuelto_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_casos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_msj_casos_codigo")),
    )
    op.create_index("ix_msj_casos_cola", "msj_casos", ["estado", "riesgo", "vence_en"], unique=False)
    op.create_index("ix_msj_casos_reportado", "msj_casos", ["reportado_id"], unique=False)
    op.create_index(
        "uq_msj_casos_objetivo_abierto",
        "msj_casos",
        ["objeto_tipo", "objeto_id"],
        unique=True,
        postgresql_where=sa.text("estado = 'por_revisar'"),
    )
    op.create_table(
        "msj_reportes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'RP-' || lpad(nextval('msj_reporte_codigo_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("caso_id", sa.Uuid(), nullable=False),
        sa.Column("reportante_id", sa.Uuid(), nullable=False),
        sa.Column("objeto_tipo", sa.String(length=24), nullable=False),
        sa.Column("objeto_id", sa.String(length=64), nullable=False),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=False),
        sa.Column("detalle", sa.Text(), nullable=True),
        sa.Column("evidencias", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("contexto", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("agregados", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["caso_id"], ["msj_casos.id"], name=op.f("fk_msj_reportes_caso_id_msj_casos")),
        sa.ForeignKeyConstraint(
            ["reportante_id"], ["usuarios.id"], name=op.f("fk_msj_reportes_reportante_id_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_reportes")),
        sa.UniqueConstraint("codigo", name=op.f("uq_msj_reportes_codigo")),
    )
    op.create_index("ix_msj_reportes_caso", "msj_reportes", ["caso_id"], unique=False)
    op.create_index(
        "ix_msj_reportes_objetivo", "msj_reportes", ["objeto_tipo", "objeto_id", "reportante_id"], unique=False
    )
    op.create_index("ix_msj_reportes_reportante", "msj_reportes", ["reportante_id", "creado_en"], unique=False)
    op.create_table(
        "msj_sanciones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'SN-' || lpad(nextval('msj_sancion_codigo_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("tipo", sa.String(length=16), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("dias", sa.BigInteger(), nullable=True),
        sa.Column("desde", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hasta", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=False),
        sa.Column("detalle_usuario", sa.Text(), nullable=False),
        sa.Column("nota_interna", sa.Text(), nullable=True),
        sa.Column("decidida_por", sa.Uuid(), nullable=True),
        sa.Column("caso_id", sa.Uuid(), nullable=True),
        sa.Column("aprobacion_id", sa.Uuid(), nullable=True),
        sa.Column("levantamiento_aprobacion_id", sa.Uuid(), nullable=True),
        sa.Column("reemplaza_a", sa.Uuid(), nullable=True),
        sa.Column("levantada_por", sa.Uuid(), nullable=True),
        sa.Column("levantada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("levantada_motivo", sa.String(length=48), nullable=True),
        sa.Column("datos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('por_aprobar', 'vigente', 'levantada', 'rechazada', 'reemplazada')",
            name=op.f("ck_msj_sanciones_estado_valido"),
        ),
        sa.CheckConstraint(
            "tipo IN ('advertencia', 'suspension', 'expulsion')", name=op.f("ck_msj_sanciones_tipo_valido")
        ),
        sa.ForeignKeyConstraint(
            ["aprobacion_id"], ["aprobaciones.id"], name=op.f("fk_msj_sanciones_aprobacion_id_aprobaciones")
        ),
        sa.ForeignKeyConstraint(["caso_id"], ["msj_casos.id"], name=op.f("fk_msj_sanciones_caso_id_msj_casos")),
        sa.ForeignKeyConstraint(["decidida_por"], ["usuarios.id"], name=op.f("fk_msj_sanciones_decidida_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["levantada_por"], ["usuarios.id"], name=op.f("fk_msj_sanciones_levantada_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["levantamiento_aprobacion_id"],
            ["aprobaciones.id"],
            name=op.f("fk_msj_sanciones_levantamiento_aprobacion_id_aprobaciones"),
        ),
        sa.ForeignKeyConstraint(
            ["reemplaza_a"], ["msj_sanciones.id"], name=op.f("fk_msj_sanciones_reemplaza_a_msj_sanciones")
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_msj_sanciones_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_sanciones")),
        sa.UniqueConstraint("codigo", name=op.f("uq_msj_sanciones_codigo")),
    )
    op.create_index("ix_msj_sanciones_usuario", "msj_sanciones", ["usuario_id", "estado"], unique=False)
    op.create_table(
        "msj_apelaciones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'AP-' || lpad(nextval('msj_apelacion_codigo_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("sancion_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("texto", sa.Text(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responsable_id", sa.Uuid(), nullable=True),
        sa.Column("resuelta_por", sa.Uuid(), nullable=True),
        sa.Column("resuelta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("respuesta", sa.Text(), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('por_resolver', 'confirmada', 'levantada', 'cambiada')",
            name=op.f("ck_msj_apelaciones_estado_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["responsable_id"], ["usuarios.id"], name=op.f("fk_msj_apelaciones_responsable_id_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["resuelta_por"], ["usuarios.id"], name=op.f("fk_msj_apelaciones_resuelta_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["sancion_id"], ["msj_sanciones.id"], name=op.f("fk_msj_apelaciones_sancion_id_msj_sanciones")
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_msj_apelaciones_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_apelaciones")),
        sa.UniqueConstraint("codigo", name=op.f("uq_msj_apelaciones_codigo")),
        sa.UniqueConstraint("sancion_id", name="uq_msj_apelaciones_sancion"),
    )
    op.create_index("ix_msj_apelaciones_estado", "msj_apelaciones", ["estado", "vence_en"], unique=False)
    op.create_table(
        "msj_conversaciones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'CV-' || lpad(nextval('msj_conversacion_codigo_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("tipo", sa.String(length=16), nullable=False),
        sa.Column("clave_par", sa.String(length=80), nullable=True),
        sa.Column("rifa_id", sa.Uuid(), nullable=True),
        sa.Column("nombre", sa.String(length=40), nullable=True),
        sa.Column("descripcion", sa.String(length=200), nullable=True),
        sa.Column("foto_ref", sa.String(length=40), nullable=True),
        sa.Column("creado_por", sa.Uuid(), nullable=True),
        sa.Column("entrada", sa.String(length=16), nullable=False),
        sa.Column("enlace_codigo", sa.String(length=12), nullable=True),
        sa.Column("enlace_activo", sa.Boolean(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("ultima_secuencia", sa.BigInteger(), nullable=False),
        sa.Column("ultimo_mensaje_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "entrada IN ('invitacion', 'seguidores')", name=op.f("ck_msj_conversaciones_entrada_valido")
        ),
        sa.CheckConstraint(
            "estado IN ('activa', 'en_revision', 'cerrada')", name=op.f("ck_msj_conversaciones_estado_valido")
        ),
        sa.CheckConstraint(
            "tipo IN ('directa', 'rifador', 'grupo', 'canal')", name=op.f("ck_msj_conversaciones_tipo_valido")
        ),
        sa.ForeignKeyConstraint(
            ["creado_por"], ["usuarios.id"], name=op.f("fk_msj_conversaciones_creado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_msj_conversaciones_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_conversaciones")),
        sa.UniqueConstraint("codigo", name=op.f("uq_msj_conversaciones_codigo")),
    )
    op.create_index("ix_msj_conversaciones_creador", "msj_conversaciones", ["creado_por", "tipo"], unique=False)
    op.create_index(
        "uq_msj_conversaciones_canal_rifa",
        "msj_conversaciones",
        ["rifa_id"],
        unique=True,
        postgresql_where=sa.text("tipo = 'canal'"),
    )
    op.create_index(
        "uq_msj_conversaciones_clave_par",
        "msj_conversaciones",
        ["clave_par"],
        unique=True,
        postgresql_where=sa.text("clave_par IS NOT NULL"),
    )
    op.create_index(
        "uq_msj_conversaciones_enlace",
        "msj_conversaciones",
        ["enlace_codigo"],
        unique=True,
        postgresql_where=sa.text("enlace_codigo IS NOT NULL"),
    )
    op.create_table(
        "msj_mensajes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("secuencia", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("conversacion_id", sa.Uuid(), nullable=False),
        sa.Column("autor_id", sa.Uuid(), nullable=True),
        sa.Column("tipo", sa.String(length=16), nullable=False),
        sa.Column("texto", sa.Text(), nullable=False),
        sa.Column("fragmentos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("original", sa.Text(), nullable=True),
        sa.Column("adjuntos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=True),
        sa.Column("titulo", sa.String(length=80), nullable=True),
        sa.Column("etiqueta", sa.String(length=80), nullable=True),
        sa.Column("en_nombre_de", sa.Uuid(), nullable=True),
        sa.Column("datos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("oculto_motivo", sa.String(length=48), nullable=True),
        sa.Column("cambiado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id_cliente", sa.String(length=64), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("estado IN ('visible', 'oculto', 'borrado')", name=op.f("ck_msj_mensajes_estado_valido")),
        sa.CheckConstraint(
            "tipo IN ('texto', 'sistema', 'rifa', 'automatico', 'novedad', 'dato_clover')",
            name=op.f("ck_msj_mensajes_tipo_valido"),
        ),
        sa.ForeignKeyConstraint(["autor_id"], ["usuarios.id"], name=op.f("fk_msj_mensajes_autor_id_usuarios")),
        sa.ForeignKeyConstraint(
            ["conversacion_id"],
            ["msj_conversaciones.id"],
            name=op.f("fk_msj_mensajes_conversacion_id_msj_conversaciones"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["en_nombre_de"], ["usuarios.id"], name=op.f("fk_msj_mensajes_en_nombre_de_usuarios")),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_msj_mensajes_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_mensajes")),
        sa.UniqueConstraint("autor_id", "id_cliente", name="uq_msj_mensajes_autor_cliente"),
        sa.UniqueConstraint("secuencia", name=op.f("uq_msj_mensajes_secuencia")),
    )
    op.create_index("ix_msj_mensajes_autor", "msj_mensajes", ["autor_id", "creado_en"], unique=False)
    op.create_index("ix_msj_mensajes_conversacion", "msj_mensajes", ["conversacion_id", "secuencia"], unique=False)
    op.create_table(
        "msj_participantes",
        sa.Column("conversacion_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("rol", sa.String(length=16), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("invitado_por", sa.Uuid(), nullable=True),
        sa.Column("invitado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("unido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("salio_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("leido_hasta", sa.BigInteger(), nullable=False),
        sa.Column("silenciada", sa.Boolean(), nullable=False),
        sa.Column("archivada", sa.Boolean(), nullable=False),
        sa.Column("marcada_no_leida", sa.Boolean(), nullable=False),
        sa.CheckConstraint(
            "estado IN ('activo', 'invitado', 'rechazo', 'salio', 'quitado')",
            name=op.f("ck_msj_participantes_estado_valido"),
        ),
        sa.CheckConstraint(
            "rol IN ('miembro', 'administrador', 'creador', 'rifador', 'lector')",
            name=op.f("ck_msj_participantes_rol_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["conversacion_id"],
            ["msj_conversaciones.id"],
            name=op.f("fk_msj_participantes_conversacion_id_msj_conversaciones"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invitado_por"], ["usuarios.id"], name=op.f("fk_msj_participantes_invitado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_msj_participantes_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("conversacion_id", "usuario_id", name=op.f("pk_msj_participantes")),
    )
    op.create_index("ix_msj_participantes_usuario", "msj_participantes", ["usuario_id", "estado"], unique=False)
    op.create_table(
        "msj_intentos",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("conversacion_id", sa.Uuid(), nullable=True),
        sa.Column("mensaje_id", sa.Uuid(), nullable=True),
        sa.Column("tipo", sa.String(length=24), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "tipo IN ('telefono', 'correo', 'enlace_pago', 'dato_pago', 'contacto', 'canal_rechazado', "
            "'nombre_rechazado', 'bloqueado_por_sancion', 'bloqueado_por_relacion')",
            name=op.f("ck_msj_intentos_tipo_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["conversacion_id"],
            ["msj_conversaciones.id"],
            name=op.f("fk_msj_intentos_conversacion_id_msj_conversaciones"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["mensaje_id"],
            ["msj_mensajes.id"],
            name=op.f("fk_msj_intentos_mensaje_id_msj_mensajes"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_msj_intentos_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_intentos")),
    )
    op.create_index("ix_msj_intentos_usuario", "msj_intentos", ["usuario_id", "creado_en"], unique=False)
    # Casos y sanciones se apuntan entre sí: esta llave va cuando ya existen las dos tablas.
    op.create_foreign_key(
        op.f("fk_msj_casos_sancion_id_msj_sanciones"), "msj_casos", "msj_sanciones", ["sancion_id"], ["id"]
    )


def downgrade() -> None:
    op.drop_constraint(op.f("fk_msj_casos_sancion_id_msj_sanciones"), "msj_casos", type_="foreignkey")
    op.drop_index("ix_msj_intentos_usuario", table_name="msj_intentos")
    op.drop_table("msj_intentos")
    op.drop_index("ix_msj_participantes_usuario", table_name="msj_participantes")
    op.drop_table("msj_participantes")
    op.drop_index("ix_msj_mensajes_conversacion", table_name="msj_mensajes")
    op.drop_index("ix_msj_mensajes_autor", table_name="msj_mensajes")
    op.drop_table("msj_mensajes")
    op.drop_index(
        "uq_msj_conversaciones_enlace",
        table_name="msj_conversaciones",
        postgresql_where=sa.text("enlace_codigo IS NOT NULL"),
    )
    op.drop_index(
        "uq_msj_conversaciones_clave_par",
        table_name="msj_conversaciones",
        postgresql_where=sa.text("clave_par IS NOT NULL"),
    )
    op.drop_index(
        "uq_msj_conversaciones_canal_rifa", table_name="msj_conversaciones", postgresql_where=sa.text("tipo = 'canal'")
    )
    op.drop_index("ix_msj_conversaciones_creador", table_name="msj_conversaciones")
    op.drop_table("msj_conversaciones")
    op.drop_index("ix_msj_apelaciones_estado", table_name="msj_apelaciones")
    op.drop_table("msj_apelaciones")
    op.drop_index("ix_msj_sanciones_usuario", table_name="msj_sanciones")
    op.drop_table("msj_sanciones")
    op.drop_index("ix_msj_reportes_reportante", table_name="msj_reportes")
    op.drop_index("ix_msj_reportes_objetivo", table_name="msj_reportes")
    op.drop_index("ix_msj_reportes_caso", table_name="msj_reportes")
    op.drop_table("msj_reportes")
    op.drop_index(
        "uq_msj_casos_objetivo_abierto", table_name="msj_casos", postgresql_where=sa.text("estado = 'por_revisar'")
    )
    op.drop_index("ix_msj_casos_reportado", table_name="msj_casos")
    op.drop_index("ix_msj_casos_cola", table_name="msj_casos")
    op.drop_table("msj_casos")
    op.execute("DROP SEQUENCE IF EXISTS msj_conversacion_codigo_seq")
    op.execute("DROP SEQUENCE IF EXISTS msj_reporte_codigo_seq")
    op.execute("DROP SEQUENCE IF EXISTS msj_sancion_codigo_seq")
    op.execute("DROP SEQUENCE IF EXISTS msj_apelacion_codigo_seq")
