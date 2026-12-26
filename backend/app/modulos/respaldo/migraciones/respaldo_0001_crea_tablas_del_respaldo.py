"""crea tablas del respaldo

Revisión: respaldo_0001
Anterior: 0029
Creada: 2026-12-25 00:58:05.210600
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "respaldo_0001"
down_revision: str | None = "0029"
branch_labels: str | Sequence[str] | None = ("respaldo",)
depends_on: str | Sequence[str] | None = None


MODO = "ck_rifas_poliza_modo_valido"


def upgrade() -> None:
    # `rifas.poliza_modo` admite «respaldo»: el paso «Entrega respaldada» se cumple con el respaldo o con la póliza.
    op.drop_constraint(op.f(MODO), "rifas", type_="check")
    op.create_check_constraint(op.f(MODO), "rifas", "poliza_modo IN ('aliada', 'propia', 'respaldo')")
    op.execute("CREATE SEQUENCE res_caso_seq START WITH 1")
    op.create_table(
        "res_respaldos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("codigo", sa.String(length=16), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=24), nullable=False),
        sa.Column("cubre_hasta", sa.BigInteger(), nullable=False),
        sa.Column("dias_entrega", sa.SmallInteger(), nullable=False),
        sa.Column("compromiso_version", sa.String(length=16), nullable=True),
        sa.Column("compromiso_texto", sa.Text(), nullable=True),
        sa.Column("compromiso_huella", sa.String(length=64), nullable=True),
        sa.Column("firmado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("firmado_por", sa.Uuid(), nullable=True),
        sa.Column("firmante_nombre", sa.String(length=160), nullable=True),
        sa.Column("codigo_firma_huella", sa.String(length=64), nullable=True),
        sa.Column("codigo_firma_enviado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("codigo_firma_vence_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("codigo_firma_intentos", sa.SmallInteger(), nullable=False),
        sa.Column("tope_pedido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("tope_aprobado", sa.BigInteger(), nullable=True),
        sa.Column("poliza", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("poliza_estado", sa.String(length=16), nullable=True),
        sa.Column("poliza_revisada_por", sa.Uuid(), nullable=True),
        sa.Column("activado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cerrado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("usos", sa.SmallInteger(), nullable=False),
        sa.Column("motivo_final", sa.Text(), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'firmado', 'activo', 'por_vencer', 'en_uso', 'compra_aprobada', "
            "'entregado_por_clover', 'cerrado', 'anulado')",
            name=op.f("ck_res_respaldos_estado_valido"),
        ),
        sa.CheckConstraint(
            "estado NOT IN ('firmado', 'activo', 'por_vencer', 'en_uso', 'compra_aprobada', 'entregado_por_clover') "
            "OR firmado_en IS NOT NULL",
            name=op.f("ck_res_respaldos_vigente_con_firma"),
        ),
        sa.CheckConstraint(
            "poliza_estado IN ('en_revision', 'aceptada', 'rechazada')",
            name=op.f("ck_res_respaldos_poliza_estado_valido"),
        ),
        sa.CheckConstraint("cubre_hasta >= 0", name=op.f("ck_res_respaldos_cubre_hasta_no_negativo")),
        sa.CheckConstraint("usos >= 0", name=op.f("ck_res_respaldos_usos_no_negativo")),
        sa.ForeignKeyConstraint(["firmado_por"], ["usuarios.id"], name=op.f("fk_res_respaldos_firmado_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["poliza_revisada_por"], ["usuarios.id"], name=op.f("fk_res_respaldos_poliza_revisada_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_res_respaldos_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_res_respaldos_rifador_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_res_respaldos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_res_respaldos_codigo")),
        sa.UniqueConstraint("rifa_id", name=op.f("uq_res_respaldos_rifa_id")),
    )
    op.create_index("ix_res_respaldos_estado", "res_respaldos", ["estado"], unique=False)
    op.create_index("ix_res_respaldos_rifador", "res_respaldos", ["rifador_id"], unique=False)
    op.create_table(
        "res_casos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'CR-' || lpad(nextval('res_caso_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("respaldo_id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("entrega_id", sa.Uuid(), nullable=False),
        sa.Column("ganador_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=20), nullable=False),
        sa.Column("motivo", sa.String(length=16), nullable=False),
        sa.Column("detalle", sa.String(length=500), nullable=True),
        sa.Column("direccion", sa.String(length=200), nullable=False),
        sa.Column("pedido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("cotizacion", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("cotizado_por", sa.Uuid(), nullable=True),
        sa.Column("valor_compra", sa.BigInteger(), nullable=True),
        sa.Column("respuesta_ganador", sa.String(length=16), nullable=True),
        sa.Column("respuesta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aprobacion_id", sa.Uuid(), nullable=True),
        sa.Column("primera_por", sa.Uuid(), nullable=True),
        sa.Column("segunda_por", sa.Uuid(), nullable=True),
        sa.Column("aprobada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("de_ventas", sa.BigInteger(), nullable=False),
        sa.Column("de_fondo", sa.BigInteger(), nullable=False),
        sa.Column("cobrado", sa.BigInteger(), nullable=False),
        sa.Column("cita_fecha", sa.Date(), nullable=True),
        sa.Column("cita_franja", sa.String(length=16), nullable=True),
        sa.Column("recibido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("entregado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("entregado_por", sa.Uuid(), nullable=True),
        sa.Column("factura_ref", sa.String(length=40), nullable=True),
        sa.Column("cancelado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelado_motivo", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "estado IN ('por_llamar', 'por_cotizar', 'espera_ganador', 'por_aprobar', 'compra_aprobada', "
            "'entregado', 'cancelado')",
            name=op.f("ck_res_casos_estado_valido"),
        ),
        sa.CheckConstraint(
            "estado NOT IN ('compra_aprobada', 'entregado') OR (aprobada_en IS NOT NULL AND primera_por IS NOT NULL "
            "AND segunda_por IS NOT NULL AND primera_por <> segunda_por AND de_ventas + de_fondo = valor_compra)",
            name=op.f("ck_res_casos_compra_con_dos_personas"),
        ),
        sa.CheckConstraint(
            "motivo IN ('no_entregado', 'otra_cosa', 'danado')", name=op.f("ck_res_casos_motivo_valido")
        ),
        sa.CheckConstraint("cobrado >= 0 AND cobrado <= de_fondo", name=op.f("ck_res_casos_cobrado_valido")),
        sa.CheckConstraint("de_ventas >= 0 AND de_fondo >= 0", name=op.f("ck_res_casos_partes_no_negativas")),
        sa.CheckConstraint("valor_compra IS NULL OR valor_compra > 0", name=op.f("ck_res_casos_valor_compra_positivo")),
        sa.ForeignKeyConstraint(
            ["aprobacion_id"], ["aprobaciones.id"], name=op.f("fk_res_casos_aprobacion_id_aprobaciones")
        ),
        sa.ForeignKeyConstraint(["cotizado_por"], ["usuarios.id"], name=op.f("fk_res_casos_cotizado_por_usuarios")),
        sa.ForeignKeyConstraint(["entrega_id"], ["de_entregas.id"], name=op.f("fk_res_casos_entrega_id_de_entregas")),
        sa.ForeignKeyConstraint(["entregado_por"], ["usuarios.id"], name=op.f("fk_res_casos_entregado_por_usuarios")),
        sa.ForeignKeyConstraint(["ganador_id"], ["usuarios.id"], name=op.f("fk_res_casos_ganador_id_usuarios")),
        sa.ForeignKeyConstraint(["primera_por"], ["usuarios.id"], name=op.f("fk_res_casos_primera_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["respaldo_id"], ["res_respaldos.id"], name=op.f("fk_res_casos_respaldo_id_res_respaldos")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_res_casos_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["segunda_por"], ["usuarios.id"], name=op.f("fk_res_casos_segunda_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_res_casos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_res_casos_codigo")),
    )
    op.create_index("ix_res_casos_estado", "res_casos", ["estado"], unique=False)
    op.create_index("ix_res_casos_respaldo", "res_casos", ["respaldo_id"], unique=False)
    op.create_index(
        "uq_res_casos_entrega_abierto",
        "res_casos",
        ["entrega_id"],
        unique=True,
        postgresql_where=sa.text("estado <> 'cancelado'"),
    )
    op.create_table(
        "res_cobros",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("caso_id", sa.Uuid(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("referencia", sa.String(length=40), nullable=False),
        sa.Column("registrado_por", sa.Uuid(), nullable=False),
        sa.Column("registrado_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("valor > 0", name=op.f("ck_res_cobros_valor_positivo")),
        sa.ForeignKeyConstraint(["caso_id"], ["res_casos.id"], name=op.f("fk_res_cobros_caso_id_res_casos")),
        sa.ForeignKeyConstraint(
            ["registrado_por"], ["usuarios.id"], name=op.f("fk_res_cobros_registrado_por_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_res_cobros")),
        sa.UniqueConstraint("referencia", name=op.f("uq_res_cobros_referencia")),
    )
    op.create_index(op.f("ix_res_cobros_caso_id"), "res_cobros", ["caso_id"], unique=False)
    op.create_table(
        "res_llamadas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("caso_id", sa.Uuid(), nullable=False),
        sa.Column("resultado", sa.String(length=20), nullable=False),
        sa.Column("nota", sa.String(length=500), nullable=True),
        sa.Column("hecha_por", sa.Uuid(), nullable=False),
        sa.Column("hecha_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "resultado IN ('va_a_entregar', 'no_va_a_entregar', 'no_contesto')",
            name=op.f("ck_res_llamadas_resultado_valido"),
        ),
        sa.ForeignKeyConstraint(["caso_id"], ["res_casos.id"], name=op.f("fk_res_llamadas_caso_id_res_casos")),
        sa.ForeignKeyConstraint(["hecha_por"], ["usuarios.id"], name=op.f("fk_res_llamadas_hecha_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_res_llamadas")),
    )
    op.create_index(op.f("ix_res_llamadas_caso_id"), "res_llamadas", ["caso_id"], unique=False)


def downgrade() -> None:
    op.execute("UPDATE rifas SET poliza_modo = NULL WHERE poliza_modo = 'respaldo'")
    op.drop_constraint(op.f(MODO), "rifas", type_="check")
    op.create_check_constraint(op.f(MODO), "rifas", "poliza_modo IN ('aliada', 'propia')")
    op.drop_index(op.f("ix_res_llamadas_caso_id"), table_name="res_llamadas")
    op.drop_table("res_llamadas")
    op.drop_index(op.f("ix_res_cobros_caso_id"), table_name="res_cobros")
    op.drop_table("res_cobros")
    op.drop_index(
        "uq_res_casos_entrega_abierto", table_name="res_casos", postgresql_where=sa.text("estado <> 'cancelado'")
    )
    op.drop_index("ix_res_casos_respaldo", table_name="res_casos")
    op.drop_index("ix_res_casos_estado", table_name="res_casos")
    op.drop_table("res_casos")
    op.drop_index("ix_res_respaldos_rifador", table_name="res_respaldos")
    op.drop_index("ix_res_respaldos_estado", table_name="res_respaldos")
    op.drop_table("res_respaldos")
    op.execute("DROP SEQUENCE res_caso_seq")
