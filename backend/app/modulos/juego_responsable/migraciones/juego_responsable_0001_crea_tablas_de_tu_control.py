"""crea tablas de tu control

Revisión: juego_responsable_0001
Anterior: 0042
Creada: 2026-12-26 08:49:13.305039
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "juego_responsable_0001"
down_revision: str | None = "0042"
branch_labels: str | Sequence[str] | None = ("juego_responsable",)
depends_on: str | Sequence[str] | None = None

DISPAROS = """
CREATE FUNCTION jue_no_se_acorta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'No se borra (%).', TG_TABLE_NAME USING ERRCODE = 'raise_exception';
  END IF;
  IF NEW.usuario_id <> OLD.usuario_id OR NEW.inicio <> OLD.inicio THEN
    RAISE EXCEPTION 'No se cambia de persona ni de inicio (%).', TG_TABLE_NAME;
  END IF;
  IF TG_TABLE_NAME = 'jue_pausas' THEN
    IF NEW.fin < OLD.fin THEN
      RAISE EXCEPTION 'Una pausa no se puede acortar.';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.minimo_hasta < OLD.minimo_hasta OR (OLD.fin IS NULL AND NEW.fin IS NOT NULL) THEN
    RAISE EXCEPTION 'Una autoexclusión no se puede acortar.';
  END IF;
  IF OLD.estado = 'terminada' OR (NEW.estado = 'terminada' AND OLD.estado <> 'volviendo') THEN
    RAISE EXCEPTION 'Una autoexclusión solo termina cuando la persona pide volver y lo confirma.';
  END IF;
  IF OLD.documento_huella IS NOT NULL AND NEW.documento_huella IS DISTINCT FROM OLD.documento_huella THEN
    RAISE EXCEPTION 'La cédula de una autoexclusión no se cambia.';
  END IF;
  RETURN NEW;
END $$;
CREATE FUNCTION jue_solo_se_agrega() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Este registro no se borra ni se edita (%).', TG_TABLE_NAME;
END $$;
CREATE TRIGGER jue_pausas_no_se_acorta BEFORE UPDATE OR DELETE ON jue_pausas
  FOR EACH ROW EXECUTE FUNCTION jue_no_se_acorta();
CREATE TRIGGER jue_autoexclusiones_no_se_acorta BEFORE UPDATE OR DELETE ON jue_autoexclusiones
  FOR EACH ROW EXECUTE FUNCTION jue_no_se_acorta();
CREATE TRIGGER jue_consultas_solo_se_agrega BEFORE UPDATE OR DELETE ON jue_consultas
  FOR EACH ROW EXECUTE FUNCTION jue_solo_se_agrega();
"""


def upgrade() -> None:
    op.execute("CREATE SEQUENCE jue_autoexclusion_seq START WITH 1")
    op.create_table(
        "jue_autoexclusiones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'CLV-AE-' || lpad(nextval('jue_autoexclusion_seq')::text, 5, '0')"),
            nullable=False,
        ),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("pais", sa.String(length=2), nullable=False),
        sa.Column("documento_huella", sa.String(length=64), nullable=True),
        sa.Column("documento_final", sa.String(length=4), nullable=True),
        sa.Column("plazo", sa.String(length=12), nullable=False),
        sa.Column("inicio", sa.DateTime(timezone=True), nullable=False),
        sa.Column("fin", sa.DateTime(timezone=True), nullable=True),
        sa.Column("minimo_hasta", sa.DateTime(timezone=True), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("origen", sa.String(length=12), nullable=False),
        sa.Column("aplicada_por", sa.Uuid(), nullable=True),
        sa.Column("reservas_liberadas", sa.SmallInteger(), nullable=False),
        sa.Column("cumplida_avisada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("regreso_pedido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("regreso_desde", sa.DateTime(timezone=True), nullable=True),
        sa.Column("regreso_hasta", sa.DateTime(timezone=True), nullable=True),
        sa.Column("regreso_preguntado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("regreso_periodo", sa.String(length=8), nullable=True),
        sa.Column("regreso_limite", sa.BigInteger(), nullable=True),
        sa.Column("regreso_moneda", sa.String(length=3), nullable=True),
        sa.Column("terminada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado <> 'terminada' OR (terminada_en >= regreso_desde AND terminada_en <= regreso_hasta)",
            name=op.f("ck_jue_autoexclusiones_termina_confirmada"),
        ),
        sa.CheckConstraint(
            "estado = 'activa' OR (regreso_pedido_en >= minimo_hasta AND regreso_desde > regreso_pedido_en "
            "AND regreso_hasta > regreso_desde AND regreso_limite > 0 AND regreso_periodo IS NOT NULL "
            "AND regreso_moneda IS NOT NULL)",
            name=op.f("ck_jue_autoexclusiones_regreso_completo"),
        ),
        sa.CheckConstraint(
            "estado IN ('activa', 'volviendo', 'terminada')", name=op.f("ck_jue_autoexclusiones_estado_valido")
        ),
        sa.CheckConstraint(
            "origen <> 'soporte' OR aplicada_por IS NOT NULL", name=op.f("ck_jue_autoexclusiones_soporte_con_nombre")
        ),
        sa.CheckConstraint(
            "origen IN ('app', 'web', 'asistente', 'soporte', 'sistema')",
            name=op.f("ck_jue_autoexclusiones_origen_valido"),
        ),
        sa.CheckConstraint(
            "plazo IN ('6_meses', '1_ano', 'sin_fecha')", name=op.f("ck_jue_autoexclusiones_plazo_valido")
        ),
        sa.CheckConstraint("fin IS NULL OR fin = minimo_hasta", name=op.f("ck_jue_autoexclusiones_fin_es_el_minimo")),
        sa.CheckConstraint("minimo_hasta > inicio", name=op.f("ck_jue_autoexclusiones_minimo_despues")),
        sa.ForeignKeyConstraint(
            ["aplicada_por"], ["usuarios.id"], name=op.f("fk_jue_autoexclusiones_aplicada_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_jue_autoexclusiones_usuario_id_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_autoexclusiones")),
        sa.UniqueConstraint("codigo", name=op.f("uq_jue_autoexclusiones_codigo")),
    )
    op.create_index("ix_jue_autoexclusiones_documento", "jue_autoexclusiones", ["documento_huella"], unique=False)
    op.create_index("ix_jue_autoexclusiones_estado", "jue_autoexclusiones", ["estado", "minimo_hasta"], unique=False)
    op.create_index(
        "uq_jue_autoexclusiones_vigente",
        "jue_autoexclusiones",
        ["usuario_id"],
        unique=True,
        postgresql_where=sa.text("estado <> 'terminada'"),
    )
    op.create_table(
        "jue_frenadas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("motivo", sa.String(length=16), nullable=False),
        sa.Column("monto", sa.BigInteger(), nullable=False),
        sa.Column("moneda", sa.String(length=3), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "motivo IN ('limite', 'pausa', 'autoexclusion', 'verificacion')", name=op.f("ck_jue_frenadas_motivo_valido")
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_jue_frenadas_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_frenadas")),
    )
    op.create_index("ix_jue_frenadas_creada", "jue_frenadas", ["creada_en"], unique=False)
    op.create_table(
        "jue_limites",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("periodo", sa.String(length=8), nullable=False),
        sa.Column("moneda", sa.String(length=3), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("desde", sa.DateTime(timezone=True), nullable=False),
        sa.Column("obligatorio_hasta", sa.DateTime(timezone=True), nullable=True),
        sa.Column("avisado_periodo", sa.Date(), nullable=True),
        sa.Column("quitado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("periodo IN ('dia', 'semana', 'mes')", name=op.f("ck_jue_limites_periodo_valido")),
        sa.CheckConstraint("valor > 0", name=op.f("ck_jue_limites_valor_positivo")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_jue_limites_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_limites")),
    )
    op.create_index(
        "uq_jue_limites_activo",
        "jue_limites",
        ["usuario_id", "periodo", "moneda"],
        unique=True,
        postgresql_where=sa.text("quitado_en IS NULL"),
    )
    op.create_table(
        "jue_pausas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("inicio", sa.DateTime(timezone=True), nullable=False),
        sa.Column("fin", sa.DateTime(timezone=True), nullable=False),
        sa.Column("origen", sa.String(length=12), nullable=False),
        sa.Column("terminada_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "origen IN ('app', 'web', 'asistente', 'soporte', 'sistema')", name=op.f("ck_jue_pausas_origen_valido")
        ),
        sa.CheckConstraint("fin > inicio", name=op.f("ck_jue_pausas_fin_despues")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_jue_pausas_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_pausas")),
    )
    op.create_index(
        "ix_jue_pausas_por_avisar",
        "jue_pausas",
        ["fin"],
        unique=False,
        postgresql_where=sa.text("terminada_en IS NULL"),
    )
    op.create_index("ix_jue_pausas_usuario", "jue_pausas", ["usuario_id", "fin"], unique=False)
    op.create_table(
        "jue_pedidos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("canal", sa.String(length=12), nullable=False),
        sa.Column("mensaje", sa.Text(), nullable=False),
        sa.Column("desde_la_cuenta", sa.Boolean(), nullable=False),
        sa.Column("codigo_confirmado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("recibido_por", sa.Uuid(), nullable=False),
        sa.Column("recibido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resuelto_por", sa.Uuid(), nullable=True),
        sa.Column("resuelto_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "estado IN ('abierto', 'aplicado', 'descartado')", name=op.f("ck_jue_pedidos_estado_valido")
        ),
        sa.ForeignKeyConstraint(["recibido_por"], ["usuarios.id"], name=op.f("fk_jue_pedidos_recibido_por_usuarios")),
        sa.ForeignKeyConstraint(["resuelto_por"], ["usuarios.id"], name=op.f("fk_jue_pedidos_resuelto_por_usuarios")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_jue_pedidos_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_pedidos")),
    )
    op.create_index(
        "uq_jue_pedidos_abierto",
        "jue_pedidos",
        ["usuario_id"],
        unique=True,
        postgresql_where=sa.text("estado = 'abierto'"),
    )
    op.create_table(
        "jue_preguntas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("mes", sa.Date(), nullable=False),
        sa.Column("vista_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_jue_preguntas_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_preguntas")),
    )
    op.create_index("uq_jue_preguntas_mes", "jue_preguntas", ["usuario_id", "mes"], unique=True)
    op.create_table(
        "jue_cambios",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("limite_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("valor_anterior", sa.BigInteger(), nullable=True),
        sa.Column("valor_nuevo", sa.BigInteger(), nullable=True),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("pedido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmar_desde", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmar_hasta", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resuelto_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "estado IN ('aplicado', 'en_espera', 'por_confirmar', 'cancelado', 'vencido')",
            name=op.f("ck_jue_cambios_estado_valido"),
        ),
        sa.CheckConstraint(
            "valor_anterior IS NOT NULL OR valor_nuevo IS NOT NULL", name=op.f("ck_jue_cambios_dice_algo")
        ),
        sa.ForeignKeyConstraint(["limite_id"], ["jue_limites.id"], name=op.f("fk_jue_cambios_limite_id_jue_limites")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_jue_cambios_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_cambios")),
    )
    op.create_index("ix_jue_cambios_estado", "jue_cambios", ["estado", "confirmar_desde"], unique=False)
    op.create_index("ix_jue_cambios_usuario", "jue_cambios", ["usuario_id", "pedido_en"], unique=False)
    op.create_index(
        "uq_jue_cambios_abierto",
        "jue_cambios",
        ["limite_id"],
        unique=True,
        postgresql_where=sa.text("estado IN ('en_espera', 'por_confirmar')"),
    )
    op.create_table(
        "jue_consultas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("autoexclusion_id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=False),
        sa.Column("motivo_codigo", sa.String(length=40), nullable=False),
        sa.Column("explicacion", sa.Text(), nullable=False),
        sa.Column("visto_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hasta", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["actor_id"], ["usuarios.id"], name=op.f("fk_jue_consultas_actor_id_usuarios")),
        sa.ForeignKeyConstraint(
            ["autoexclusion_id"],
            ["jue_autoexclusiones.id"],
            name=op.f("fk_jue_consultas_autoexclusion_id_jue_autoexclusiones"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_consultas")),
    )
    op.create_index("ix_jue_consultas_persona", "jue_consultas", ["autoexclusion_id", "visto_en"], unique=False)
    op.create_table(
        "jue_intentos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("autoexclusion_id", sa.Uuid(), nullable=False),
        sa.Column("cuenta_id", sa.Uuid(), nullable=True),
        sa.Column("coincide", sa.String(length=12), nullable=False),
        sa.Column("estado", sa.String(length=20), nullable=False),
        sa.Column("veces", sa.SmallInteger(), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("verificacion_pedida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resuelto_por", sa.Uuid(), nullable=True),
        sa.Column("resuelto_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "coincide = 'documento' OR cuenta_id IS NOT NULL", name=op.f("ck_jue_intentos_celular_con_cuenta")
        ),
        sa.CheckConstraint("coincide IN ('documento', 'celular')", name=op.f("ck_jue_intentos_coincide_valido")),
        sa.CheckConstraint(
            "estado IN ('frenado', 'por_revisar', 'verificacion_pedida', 'otra_persona', 'misma_persona')",
            name=op.f("ck_jue_intentos_estado_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["autoexclusion_id"],
            ["jue_autoexclusiones.id"],
            name=op.f("fk_jue_intentos_autoexclusion_id_jue_autoexclusiones"),
        ),
        sa.ForeignKeyConstraint(["cuenta_id"], ["usuarios.id"], name=op.f("fk_jue_intentos_cuenta_id_usuarios")),
        sa.ForeignKeyConstraint(["resuelto_por"], ["usuarios.id"], name=op.f("fk_jue_intentos_resuelto_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_jue_intentos")),
    )
    op.create_index("ix_jue_intentos_cuenta", "jue_intentos", ["cuenta_id"], unique=False)
    op.create_index("ix_jue_intentos_estado", "jue_intentos", ["estado", "creado_en"], unique=False)
    op.create_index("uq_jue_intentos_par", "jue_intentos", ["autoexclusion_id", "cuenta_id", "coincide"], unique=True)
    # El fin solo se puede alejar y nada se borra: lo impide la base, no solo el código.
    op.execute(DISPAROS)


def downgrade() -> None:
    op.drop_index("uq_jue_intentos_par", table_name="jue_intentos")
    op.drop_index("ix_jue_intentos_estado", table_name="jue_intentos")
    op.drop_index("ix_jue_intentos_cuenta", table_name="jue_intentos")
    op.drop_table("jue_intentos")
    op.drop_index("ix_jue_consultas_persona", table_name="jue_consultas")
    op.drop_table("jue_consultas")
    op.drop_index(
        "uq_jue_cambios_abierto",
        table_name="jue_cambios",
        postgresql_where=sa.text("estado IN ('en_espera', 'por_confirmar')"),
    )
    op.drop_index("ix_jue_cambios_usuario", table_name="jue_cambios")
    op.drop_index("ix_jue_cambios_estado", table_name="jue_cambios")
    op.drop_table("jue_cambios")
    op.drop_index("uq_jue_preguntas_mes", table_name="jue_preguntas")
    op.drop_table("jue_preguntas")
    op.drop_index("uq_jue_pedidos_abierto", table_name="jue_pedidos", postgresql_where=sa.text("estado = 'abierto'"))
    op.drop_table("jue_pedidos")
    op.drop_index("ix_jue_pausas_usuario", table_name="jue_pausas")
    op.drop_index("ix_jue_pausas_por_avisar", table_name="jue_pausas", postgresql_where=sa.text("terminada_en IS NULL"))
    op.drop_table("jue_pausas")
    op.drop_index("uq_jue_limites_activo", table_name="jue_limites", postgresql_where=sa.text("quitado_en IS NULL"))
    op.drop_table("jue_limites")
    op.drop_index("ix_jue_frenadas_creada", table_name="jue_frenadas")
    op.drop_table("jue_frenadas")
    op.drop_index(
        "uq_jue_autoexclusiones_vigente",
        table_name="jue_autoexclusiones",
        postgresql_where=sa.text("estado <> 'terminada'"),
    )
    op.drop_index("ix_jue_autoexclusiones_estado", table_name="jue_autoexclusiones")
    op.drop_index("ix_jue_autoexclusiones_documento", table_name="jue_autoexclusiones")
    op.drop_table("jue_autoexclusiones")
    op.execute("DROP FUNCTION jue_no_se_acorta(), jue_solo_se_agrega()")
    op.execute("DROP SEQUENCE jue_autoexclusion_seq")
