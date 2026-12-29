"""crea tablas de regalos

Revisión: regalos_0001
Anterior: dinero_entrega_0004
Creada: 2026-12-25 01:37:37.058288
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "regalos_0001"
down_revision: str | None = "dinero_entrega_0004"
branch_labels: str | Sequence[str] | None = ("regalos",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reg_rondas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("codigo", sa.String(length=20), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("consecutivo", sa.SmallInteger(), nullable=False),
        sa.Column("clave_cliente", sa.String(length=64), nullable=True),
        sa.Column("nombre", sa.String(length=80), nullable=False),
        sa.Column("tipo", sa.String(length=16), nullable=False),
        sa.Column("descripcion", sa.String(length=160), nullable=True),
        sa.Column("foto_ref", sa.String(length=40), nullable=True),
        sa.Column("vence_bono", sa.Date(), nullable=True),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("cantidad", sa.SmallInteger(), nullable=False),
        sa.Column("elegir_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ahora_mismo", sa.Boolean(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("compromiso", sa.Text(), nullable=False),
        sa.Column("compromiso_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("version", sa.String(length=16), nullable=False),
        sa.Column("lista_cerrada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("participantes", sa.BigInteger(), nullable=True),
        sa.Column("excluidos", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("huella_lista", sa.String(length=64), nullable=True),
        sa.Column("generador", sa.String(length=80), nullable=True),
        sa.Column("generador_real", sa.Boolean(), nullable=True),
        sa.Column("solicitud_ref", sa.String(length=120), nullable=True),
        sa.Column("solicitud_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reenviado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("numero_aleatorio", sa.String(length=80), nullable=True),
        sa.Column("azar_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("azar_prueba", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("puestos_usados", sa.BigInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("elegidos_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cerrado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelado_por", sa.Uuid(), nullable=True),
        sa.Column("cancelado_motivo", sa.Text(), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('programado', 'cerrado', 'solicitado', 'entregando', 'cumplido', 'cancelado')",
            name=op.f("ck_reg_rondas_estado_valido"),
        ),
        sa.CheckConstraint("tipo IN ('bono', 'producto', 'dinero')", name=op.f("ck_reg_rondas_tipo_valido")),
        sa.CheckConstraint("cantidad > 0", name=op.f("ck_reg_rondas_cantidad_positiva")),
        sa.CheckConstraint(
            "numero_aleatorio IS NULL OR huella_lista IS NOT NULL", name=op.f("ck_reg_rondas_lista_antes_que_numero")
        ),
        sa.CheckConstraint("valor > 0", name=op.f("ck_reg_rondas_valor_positivo")),
        sa.ForeignKeyConstraint(["cancelado_por"], ["usuarios.id"], name=op.f("fk_reg_rondas_cancelado_por_usuarios")),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_reg_rondas_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_reg_rondas_rifador_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reg_rondas")),
        sa.UniqueConstraint("codigo", name=op.f("uq_reg_rondas_codigo")),
        sa.UniqueConstraint("rifa_id", "consecutivo", name="uq_reg_rondas_rifa_consecutivo"),
    )
    op.create_index(
        "ix_reg_rondas_por_elegir",
        "reg_rondas",
        ["elegir_en"],
        unique=False,
        postgresql_where=sa.text("elegidos_en IS NULL"),
    )
    op.create_index("ix_reg_rondas_rifador", "reg_rondas", ["rifador_id"], unique=False)
    op.create_index("uq_reg_rondas_clave", "reg_rondas", ["rifa_id", "clave_cliente"], unique=True)
    op.create_table(
        "reg_ganadores",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ronda_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("orden", sa.SmallInteger(), nullable=False),
        sa.Column("puesto", sa.BigInteger(), nullable=False),
        sa.Column("alias", sa.String(length=90), nullable=False),
        sa.Column("boleto", sa.String(length=8), nullable=False),
        sa.Column("en_lugar_de", sa.Uuid(), nullable=True),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("elegido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("datos_vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("avisos_datos", sa.SmallInteger(), server_default=sa.text("1"), nullable=False),
        sa.Column("datos", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("datos_tapados", sa.String(length=120), nullable=True),
        sa.Column("datos_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("datos_borrar_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("datos_borrados_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("entrega_vence_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("recordatorios", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("recordado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("atrasado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ultimo_plazo_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("enviado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("a_tiempo", sa.Boolean(), nullable=True),
        sa.Column("confirmar_vence_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reclamos", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("reclamo_motivo", sa.String(length=24), nullable=True),
        sa.Column("reclamo_detalle", sa.String(length=200), nullable=True),
        sa.Column("reclamo_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reclamo_ref", sa.String(length=40), nullable=True),
        sa.Column("respuesta_rifador", sa.String(length=500), nullable=True),
        sa.Column("respuesta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("arreglo_vence_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("persona_motivo", sa.String(length=24), nullable=True),
        sa.Column("persona_desde", sa.DateTime(timezone=True), nullable=True),
        sa.Column("persona_vence_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision", sa.String(length=32), nullable=True),
        sa.Column("decision_texto", sa.Text(), nullable=True),
        sa.Column("decidido_por", sa.Uuid(), nullable=True),
        sa.Column("decidido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cerrado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cerrado_por", sa.String(length=16), nullable=True),
        sa.Column("agradecimiento", sa.String(length=200), nullable=True),
        sa.Column("agradecimiento_publico", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('por_datos', 'por_entregar', 'enviado', 'cumplido', 'vencido', 'atrasado', 'en_revision')",
            name=op.f("ck_reg_ganadores_estado_valido"),
        ),
        sa.ForeignKeyConstraint(["decidido_por"], ["usuarios.id"], name=op.f("fk_reg_ganadores_decidido_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["en_lugar_de"], ["reg_ganadores.id"], name=op.f("fk_reg_ganadores_en_lugar_de_reg_ganadores")
        ),
        sa.ForeignKeyConstraint(["ronda_id"], ["reg_rondas.id"], name=op.f("fk_reg_ganadores_ronda_id_reg_rondas")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_reg_ganadores_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reg_ganadores")),
        sa.UniqueConstraint("ronda_id", "puesto", name="uq_reg_ganadores_puesto"),
    )
    op.create_index(
        "ix_reg_ganadores_persona",
        "reg_ganadores",
        ["persona_desde"],
        unique=False,
        postgresql_where=sa.text("persona_desde IS NOT NULL"),
    )
    op.create_index("ix_reg_ganadores_usuario", "reg_ganadores", ["usuario_id"], unique=False)
    op.create_index(
        "ix_reg_ganadores_vivos",
        "reg_ganadores",
        ["estado"],
        unique=False,
        postgresql_where=sa.text("estado NOT IN ('cumplido', 'vencido')"),
    )
    op.create_table(
        "reg_participantes",
        sa.Column("ronda_id", sa.Uuid(), nullable=False),
        sa.Column("puesto", sa.BigInteger(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("clave", sa.String(length=24), nullable=False),
        sa.Column("alias", sa.String(length=90), nullable=False),
        sa.Column("boleto", sa.String(length=8), nullable=False),
        sa.ForeignKeyConstraint(
            ["ronda_id"], ["reg_rondas.id"], name=op.f("fk_reg_participantes_ronda_id_reg_rondas"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_reg_participantes_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("ronda_id", "puesto", name=op.f("pk_reg_participantes")),
        sa.UniqueConstraint("ronda_id", "usuario_id", name="uq_reg_participantes_persona"),
    )
    op.create_index(op.f("ix_reg_participantes_usuario_id"), "reg_participantes", ["usuario_id"], unique=False)
    op.create_table(
        "reg_frenos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ganador_id", sa.Uuid(), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("desde", sa.DateTime(timezone=True), nullable=False),
        sa.Column("levantado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("levantado_por", sa.Uuid(), nullable=True),
        sa.Column("levantado_motivo", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["ganador_id"], ["reg_ganadores.id"], name=op.f("fk_reg_frenos_ganador_id_reg_ganadores")
        ),
        sa.ForeignKeyConstraint(["levantado_por"], ["usuarios.id"], name=op.f("fk_reg_frenos_levantado_por_usuarios")),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_reg_frenos_rifador_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reg_frenos")),
        sa.UniqueConstraint("ganador_id", name=op.f("uq_reg_frenos_ganador_id")),
    )
    op.create_index(op.f("ix_reg_frenos_rifador_id"), "reg_frenos", ["rifador_id"], unique=False)
    op.create_table(
        "reg_pruebas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ganador_id", sa.Uuid(), nullable=False),
        sa.Column("archivo_ref", sa.String(length=40), nullable=False),
        sa.Column("huella_archivo", sa.String(length=64), nullable=False),
        sa.Column("lectura", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("chequeos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("mostrar_en_canal", sa.Boolean(), nullable=False),
        sa.Column("subida_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decidida_por", sa.Uuid(), nullable=True),
        sa.Column("decidida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "estado IN ('coincide', 'a_persona', 'aceptada', 'rechazada')", name=op.f("ck_reg_pruebas_estado_valido")
        ),
        sa.ForeignKeyConstraint(["decidida_por"], ["usuarios.id"], name=op.f("fk_reg_pruebas_decidida_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["ganador_id"], ["reg_ganadores.id"], name=op.f("fk_reg_pruebas_ganador_id_reg_ganadores")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reg_pruebas")),
    )
    op.create_index(op.f("ix_reg_pruebas_ganador_id"), "reg_pruebas", ["ganador_id"], unique=False)
    op.create_index("ix_reg_pruebas_huella", "reg_pruebas", ["huella_archivo"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_reg_pruebas_huella", table_name="reg_pruebas")
    op.drop_index(op.f("ix_reg_pruebas_ganador_id"), table_name="reg_pruebas")
    op.drop_table("reg_pruebas")
    op.drop_index(op.f("ix_reg_frenos_rifador_id"), table_name="reg_frenos")
    op.drop_table("reg_frenos")
    op.drop_index(op.f("ix_reg_participantes_usuario_id"), table_name="reg_participantes")
    op.drop_table("reg_participantes")
    op.drop_index(
        "ix_reg_ganadores_vivos",
        table_name="reg_ganadores",
        postgresql_where=sa.text("estado NOT IN ('cumplido', 'vencido')"),
    )
    op.drop_index("ix_reg_ganadores_usuario", table_name="reg_ganadores")
    op.drop_index(
        "ix_reg_ganadores_persona", table_name="reg_ganadores", postgresql_where=sa.text("persona_desde IS NOT NULL")
    )
    op.drop_table("reg_ganadores")
    op.drop_index("uq_reg_rondas_clave", table_name="reg_rondas")
    op.drop_index("ix_reg_rondas_rifador", table_name="reg_rondas")
    op.drop_index("ix_reg_rondas_por_elegir", table_name="reg_rondas", postgresql_where=sa.text("elegidos_en IS NULL"))
    op.drop_table("reg_rondas")
