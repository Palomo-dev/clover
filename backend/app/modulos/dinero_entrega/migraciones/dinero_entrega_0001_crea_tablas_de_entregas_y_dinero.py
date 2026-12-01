"""crea tablas de entregas y dinero (módulo dinero_entrega). Solo agrega tablas `de_` y tres secuencias.

Revisión: dinero_entrega_0001
Anterior: 0007
Creada: 2026-12-01 14:11:12.817497
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "dinero_entrega_0001"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = ("dinero_entrega",)
depends_on: str | Sequence[str] | None = None


SECUENCIAS = (("de_entrega_codigo_seq", 1), ("de_acta_numero_seq", 1), ("de_movimiento_seq", 4800))


def upgrade() -> None:
    for nombre, inicio in SECUENCIAS:
        op.execute(sa.text(f"CREATE SEQUENCE IF NOT EXISTS {nombre} START WITH {inicio}"))
    op.create_table(
        "de_avisos_externos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("origen", sa.String(length=16), nullable=False),
        sa.Column("evento_id", sa.String(length=64), nullable=False),
        sa.Column("tipo", sa.String(length=32), nullable=False),
        sa.Column("referencia", sa.String(length=64), nullable=False),
        sa.Column("cuerpo", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("efecto", sa.String(length=48), nullable=True),
        sa.Column("recibido_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_avisos_externos")),
        sa.UniqueConstraint("origen", "evento_id", name="uq_de_avisos_origen_evento"),
    )
    op.create_table(
        "de_cortes_pasarela",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("fecha", sa.Date(), nullable=False),
        sa.Column("corte_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("origen", sa.String(length=16), nullable=False),
        sa.Column("leido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("leido_por", sa.Uuid(), nullable=True),
        sa.ForeignKeyConstraint(["leido_por"], ["usuarios.id"], name=op.f("fk_de_cortes_pasarela_leido_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_cortes_pasarela")),
        sa.UniqueConstraint("fecha", name=op.f("uq_de_cortes_pasarela_fecha")),
    )
    op.create_table(
        "de_lineas_corte",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("corte_id", sa.Uuid(), nullable=False),
        sa.Column("tipo", sa.String(length=12), nullable=False),
        sa.Column("referencia_pago", sa.String(length=40), nullable=False),
        sa.Column("referencia_pasarela", sa.String(length=64), nullable=False),
        sa.Column("rifa_codigo", sa.String(length=12), nullable=True),
        sa.Column("monto", sa.BigInteger(), nullable=False),
        sa.Column("ocurrido_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "tipo IN ('cobro', 'devolucion', 'contracargo')", name=op.f("ck_de_lineas_corte_tipo_valido")
        ),
        sa.ForeignKeyConstraint(
            ["corte_id"], ["de_cortes_pasarela.id"], name=op.f("fk_de_lineas_corte_corte_id_de_cortes_pasarela")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_lineas_corte")),
        sa.UniqueConstraint("corte_id", "referencia_pasarela", name="uq_de_lineas_corte_ref"),
    )
    op.create_index(op.f("ix_de_lineas_corte_corte_id"), "de_lineas_corte", ["corte_id"], unique=False)
    op.create_index("ix_de_lineas_corte_pago", "de_lineas_corte", ["referencia_pago"], unique=False)
    op.create_index(op.f("ix_de_lineas_corte_rifa_codigo"), "de_lineas_corte", ["rifa_codigo"], unique=False)
    op.create_table(
        "de_asientos",
        sa.Column("clave", sa.String(length=120), nullable=False),
        sa.Column("transaccion_id", sa.Uuid(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_asientos_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("clave", name=op.f("pk_de_asientos")),
    )
    op.create_table(
        "de_conciliaciones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("corte_id", sa.Uuid(), nullable=True),
        sa.Column("clover_boletos", sa.BigInteger(), nullable=False),
        sa.Column("clover_valor", sa.BigInteger(), nullable=False),
        sa.Column("pasarela_pagos", sa.BigInteger(), nullable=False),
        sa.Column("pasarela_valor", sa.BigInteger(), nullable=False),
        sa.Column("contracargos_cantidad", sa.BigInteger(), nullable=False),
        sa.Column("contracargos_valor", sa.BigInteger(), nullable=False),
        sa.Column("diferencia", sa.BigInteger(), nullable=False),
        sa.Column("calculada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("conciliada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("conciliada_por", sa.Uuid(), nullable=True),
        sa.Column("liquidado_banco", sa.BigInteger(), nullable=True),
        sa.CheckConstraint(
            "estado IN ('con_diferencia', 'conciliado')", name=op.f("ck_de_conciliaciones_estado_valido")
        ),
        sa.ForeignKeyConstraint(
            ["conciliada_por"], ["usuarios.id"], name=op.f("fk_de_conciliaciones_conciliada_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["corte_id"], ["de_cortes_pasarela.id"], name=op.f("fk_de_conciliaciones_corte_id_de_cortes_pasarela")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_conciliaciones_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_conciliaciones")),
        sa.UniqueConstraint("rifa_id", name=op.f("uq_de_conciliaciones_rifa_id")),
    )
    op.create_table(
        "de_desembolsos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'MV-' || lpad(nextval('de_movimiento_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("liquidacion_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=20), nullable=False),
        sa.Column("valor_liquidado", sa.BigInteger(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("ajustes", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("retenido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retencion_motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("retencion_detalle", sa.Text(), nullable=True),
        sa.Column("retenido_por", sa.Uuid(), nullable=True),
        sa.Column("pedido_por", sa.Uuid(), nullable=True),
        sa.Column("pedido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("vence", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aprobacion1_por", sa.Uuid(), nullable=True),
        sa.Column("aprobacion1_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aprobacion1_motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("aprobacion1_detalle", sa.Text(), nullable=True),
        sa.Column("aprobacion_id", sa.Uuid(), nullable=True),
        sa.Column("aprobaciones_requeridas", sa.SmallInteger(), nullable=True),
        sa.Column("aprobado_por", sa.Uuid(), nullable=True),
        sa.Column("aprobado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("referencia_banco", sa.String(length=40), nullable=True),
        sa.Column("intentos_transferencia", sa.SmallInteger(), nullable=False),
        sa.Column("cuenta_destino", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("transferido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("comprobante", sa.String(length=24), nullable=True),
        sa.Column("devuelto_motivo", sa.Text(), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('retenido_entrega', 'por_pedir', 'por_aprobar', 'aprobacion_1', 'en_transferencia', "
            "'transferido', 'devuelto_banco')",
            name=op.f("ck_de_desembolsos_estado_valido"),
        ),
        sa.CheckConstraint("valor >= 0", name=op.f("ck_de_desembolsos_valor_no_negativo")),
        sa.ForeignKeyConstraint(
            ["aprobacion1_por"], ["usuarios.id"], name=op.f("fk_de_desembolsos_aprobacion1_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["aprobacion_id"], ["aprobaciones.id"], name=op.f("fk_de_desembolsos_aprobacion_id_aprobaciones")
        ),
        sa.ForeignKeyConstraint(
            ["aprobado_por"], ["usuarios.id"], name=op.f("fk_de_desembolsos_aprobado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["liquidacion_id"], ["liquidaciones.id"], name=op.f("fk_de_desembolsos_liquidacion_id_liquidaciones")
        ),
        sa.ForeignKeyConstraint(["pedido_por"], ["usuarios.id"], name=op.f("fk_de_desembolsos_pedido_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["retenido_por"], ["usuarios.id"], name=op.f("fk_de_desembolsos_retenido_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_desembolsos_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_desembolsos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_de_desembolsos_codigo")),
        sa.UniqueConstraint("comprobante", name=op.f("uq_de_desembolsos_comprobante")),
        sa.UniqueConstraint("liquidacion_id", name=op.f("uq_de_desembolsos_liquidacion_id")),
        sa.UniqueConstraint("referencia_banco", name=op.f("uq_de_desembolsos_referencia_banco")),
        sa.UniqueConstraint("rifa_id", name=op.f("uq_de_desembolsos_rifa_id")),
    )
    op.create_table(
        "de_partidas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'MV-' || lpad(nextval('de_movimiento_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("tipo", sa.String(length=20), nullable=False),
        sa.Column("referencia", sa.String(length=64), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=True),
        sa.Column("pago_id", sa.Uuid(), nullable=True),
        sa.Column("boleto_numero", sa.BigInteger(), nullable=True),
        sa.Column("detalle", sa.Text(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("accion", sa.String(length=24), nullable=True),
        sa.Column("caso", sa.String(length=24), nullable=True),
        sa.Column("resuelta_por", sa.Uuid(), nullable=True),
        sa.Column("resuelta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("estado IN ('abierta', 'explicada', 'resuelta')", name=op.f("ck_de_partidas_estado_valido")),
        sa.CheckConstraint(
            "tipo IN ('pago_sin_boleto', 'boleto_sin_pago', 'cobro_duplicado', 'contracargo')",
            name=op.f("ck_de_partidas_tipo_valido"),
        ),
        sa.ForeignKeyConstraint(["pago_id"], ["pagos.id"], name=op.f("fk_de_partidas_pago_id_pagos")),
        sa.ForeignKeyConstraint(["resuelta_por"], ["usuarios.id"], name=op.f("fk_de_partidas_resuelta_por_usuarios")),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_partidas_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_de_partidas_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_partidas")),
        sa.UniqueConstraint("codigo", name=op.f("uq_de_partidas_codigo")),
        sa.UniqueConstraint("rifa_id", "tipo", "referencia", name="uq_de_partidas_rifa_tipo_ref"),
    )
    op.create_index(op.f("ix_de_partidas_rifa_id"), "de_partidas", ["rifa_id"], unique=False)
    op.create_table(
        "de_contracargos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'MV-' || lpad(nextval('de_movimiento_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("referencia_contracargo", sa.String(length=64), nullable=False),
        sa.Column("pago_id", sa.Uuid(), nullable=False),
        sa.Column("boleto_id", sa.Uuid(), nullable=True),
        sa.Column("rifa_id", sa.Uuid(), nullable=True),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("motivo_banco", sa.String(length=200), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("recibido_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vence", sa.DateTime(timezone=True), nullable=False),
        sa.Column("respuesta_evidencias", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("respondido_por", sa.Uuid(), nullable=True),
        sa.Column("respondido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aceptado_por", sa.Uuid(), nullable=True),
        sa.Column("aceptado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aceptado_motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("aceptado_motivo_detalle", sa.Text(), nullable=True),
        sa.Column("resuelto_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("anulacion_boleto", sa.String(length=24), nullable=True),
        sa.Column("cargado_a", sa.String(length=32), nullable=True),
        sa.CheckConstraint(
            "estado IN ('por_responder', 'respondido', 'aceptado', 'ganado', 'perdido')",
            name=op.f("ck_de_contracargos_estado_valido"),
        ),
        sa.CheckConstraint("valor > 0", name=op.f("ck_de_contracargos_valor_positivo")),
        sa.ForeignKeyConstraint(
            ["aceptado_por"], ["usuarios.id"], name=op.f("fk_de_contracargos_aceptado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["boleto_id"], ["boletos.id"], name=op.f("fk_de_contracargos_boleto_id_boletos")),
        sa.ForeignKeyConstraint(["pago_id"], ["pagos.id"], name=op.f("fk_de_contracargos_pago_id_pagos")),
        sa.ForeignKeyConstraint(
            ["respondido_por"], ["usuarios.id"], name=op.f("fk_de_contracargos_respondido_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_contracargos_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_de_contracargos_usuario_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_contracargos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_de_contracargos_codigo")),
        sa.UniqueConstraint("referencia_contracargo", name=op.f("uq_de_contracargos_referencia_contracargo")),
    )
    op.create_index(op.f("ix_de_contracargos_pago_id"), "de_contracargos", ["pago_id"], unique=False)
    op.create_index(op.f("ix_de_contracargos_rifa_id"), "de_contracargos", ["rifa_id"], unique=False)
    op.create_table(
        "de_devoluciones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'MV-' || lpad(nextval('de_movimiento_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("tipo", sa.String(length=24), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=True),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("comision", sa.BigInteger(), nullable=False),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=False),
        sa.Column("motivo_detalle", sa.Text(), nullable=False),
        sa.Column("contexto", sa.Text(), nullable=True),
        sa.Column("partida_id", sa.Uuid(), nullable=True),
        sa.Column("caso", sa.String(length=24), nullable=True),
        sa.Column("clave", sa.String(length=80), nullable=False),
        sa.Column("pedida_por", sa.Uuid(), nullable=True),
        sa.Column("pedida_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vence", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aprobacion1_por", sa.Uuid(), nullable=True),
        sa.Column("aprobacion1_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aprobacion_id", sa.Uuid(), nullable=True),
        sa.Column("aprobado_por", sa.Uuid(), nullable=True),
        sa.Column("aprobado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retenida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retencion_motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("retencion_detalle", sa.Text(), nullable=True),
        sa.Column("retenida_por", sa.Uuid(), nullable=True),
        sa.Column("pagada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('por_aprobar', 'aprobacion_1', 'en_pago', 'devuelta', 'fallida', 'anulada')",
            name=op.f("ck_de_devoluciones_estado_valido"),
        ),
        sa.CheckConstraint(
            "tipo IN ('compradores_rifa', 'cobro_duplicado', 'pago_sin_boleto', 'pago_previo_rifador', 'boleto')",
            name=op.f("ck_de_devoluciones_tipo_valido"),
        ),
        sa.CheckConstraint("valor > 0", name=op.f("ck_de_devoluciones_valor_positivo")),
        sa.ForeignKeyConstraint(
            ["aprobacion1_por"], ["usuarios.id"], name=op.f("fk_de_devoluciones_aprobacion1_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["aprobacion_id"], ["aprobaciones.id"], name=op.f("fk_de_devoluciones_aprobacion_id_aprobaciones")
        ),
        sa.ForeignKeyConstraint(
            ["aprobado_por"], ["usuarios.id"], name=op.f("fk_de_devoluciones_aprobado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["partida_id"], ["de_partidas.id"], name=op.f("fk_de_devoluciones_partida_id_de_partidas")
        ),
        sa.ForeignKeyConstraint(["pedida_por"], ["usuarios.id"], name=op.f("fk_de_devoluciones_pedida_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["retenida_por"], ["usuarios.id"], name=op.f("fk_de_devoluciones_retenida_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_devoluciones_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_devoluciones")),
        sa.UniqueConstraint("clave", name=op.f("uq_de_devoluciones_clave")),
        sa.UniqueConstraint("codigo", name=op.f("uq_de_devoluciones_codigo")),
    )
    op.create_index("ix_de_devoluciones_estado", "de_devoluciones", ["estado"], unique=False)
    op.create_index(op.f("ix_de_devoluciones_rifa_id"), "de_devoluciones", ["rifa_id"], unique=False)
    op.create_table(
        "de_devoluciones_destinatarios",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("devolucion_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("pago_id", sa.Uuid(), nullable=True),
        sa.Column("boleto_id", sa.Uuid(), nullable=True),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("referencia_pasarela", sa.String(length=48), nullable=True),
        sa.Column("devuelta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo_fallo", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'en_pago', 'devuelta', 'fallida')",
            name=op.f("ck_de_devoluciones_destinatarios_estado_valido"),
        ),
        sa.CheckConstraint("valor > 0", name=op.f("ck_de_devoluciones_destinatarios_valor_positivo")),
        sa.ForeignKeyConstraint(
            ["boleto_id"], ["boletos.id"], name=op.f("fk_de_devoluciones_destinatarios_boleto_id_boletos")
        ),
        sa.ForeignKeyConstraint(
            ["devolucion_id"],
            ["de_devoluciones.id"],
            name=op.f("fk_de_devoluciones_destinatarios_devolucion_id_de_devoluciones"),
        ),
        sa.ForeignKeyConstraint(["pago_id"], ["pagos.id"], name=op.f("fk_de_devoluciones_destinatarios_pago_id_pagos")),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_de_devoluciones_destinatarios_usuario_id_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_devoluciones_destinatarios")),
        sa.UniqueConstraint("devolucion_id", "pago_id", "boleto_id", name="uq_de_destinatario"),
        sa.UniqueConstraint("referencia_pasarela", name=op.f("uq_de_devoluciones_destinatarios_referencia_pasarela")),
    )
    op.create_index(
        op.f("ix_de_devoluciones_destinatarios_devolucion_id"),
        "de_devoluciones_destinatarios",
        ["devolucion_id"],
        unique=False,
    )
    op.create_table(
        "de_entregas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'EN-' || lpad(nextval('de_entrega_codigo_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("sorteo_id", sa.Uuid(), nullable=False),
        sa.Column("boleto_id", sa.Uuid(), nullable=False),
        sa.Column("ganador_id", sa.Uuid(), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=24), nullable=False),
        sa.Column("confirmado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("plazo_reclamo", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vencida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("pausada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("pausa_motivo", sa.Text(), nullable=True),
        sa.Column("pausada_por", sa.Uuid(), nullable=True),
        sa.Column("identidad_verificada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("identidad_modalidad", sa.String(length=16), nullable=True),
        sa.Column("propuesta_por", sa.String(length=8), nullable=True),
        sa.Column("propuesta_fecha", sa.Date(), nullable=True),
        sa.Column("propuesta_franja", sa.String(length=16), nullable=True),
        sa.Column("propuesta_lugar", sa.String(length=200), nullable=True),
        sa.Column("quien_entrega", sa.String(length=120), nullable=True),
        sa.Column("telefono_entrega", sa.String(length=16), nullable=True),
        sa.Column("propuesta_comentario", sa.String(length=200), nullable=True),
        sa.Column("propuesta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("propuestas", sa.SmallInteger(), nullable=False),
        sa.Column("direccion_ganador", sa.String(length=200), nullable=True),
        sa.Column("agendada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("declaracion_ref", sa.String(length=40), nullable=True),
        sa.Column("declaracion_estado", sa.String(length=12), nullable=False),
        sa.Column("declaracion_subida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("declaracion_subida_por", sa.Uuid(), nullable=True),
        sa.Column("declaracion_nota", sa.Text(), nullable=True),
        sa.Column("recibido_confirmado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("acta_registrada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("correccion_motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("correccion_detalle", sa.Text(), nullable=True),
        sa.Column("correccion_por", sa.Uuid(), nullable=True),
        sa.Column("correccion_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cerrada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cerrada_por", sa.Uuid(), nullable=True),
        sa.Column("revision", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("incumplimiento", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("anulada_motivo", sa.Text(), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("actualizada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "declaracion_estado IN ('pendiente', 'recibida', 'devuelta')",
            name=op.f("ck_de_entregas_declaracion_estado_valido"),
        ),
        sa.CheckConstraint(
            "estado IN ('identidad_pendiente', 'identidad_en_revision', 'identidad_rechazada', 'por_coordinar', "
            "'propuesta_rifador', 'propuesta_ganador', 'agendada', 'acta_por_revisar', 'correccion_pedida', 'cerrada', "
            "'anulada')",
            name=op.f("ck_de_entregas_estado_valido"),
        ),
        sa.CheckConstraint(
            "propuesta_por IS NULL OR propuesta_por IN ('rifador', 'ganador')",
            name=op.f("ck_de_entregas_propuesta_por"),
        ),
        sa.ForeignKeyConstraint(["boleto_id"], ["boletos.id"], name=op.f("fk_de_entregas_boleto_id_boletos")),
        sa.ForeignKeyConstraint(["cerrada_por"], ["usuarios.id"], name=op.f("fk_de_entregas_cerrada_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["correccion_por"], ["usuarios.id"], name=op.f("fk_de_entregas_correccion_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["declaracion_subida_por"], ["usuarios.id"], name=op.f("fk_de_entregas_declaracion_subida_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["ganador_id"], ["usuarios.id"], name=op.f("fk_de_entregas_ganador_id_usuarios")),
        sa.ForeignKeyConstraint(["pausada_por"], ["usuarios.id"], name=op.f("fk_de_entregas_pausada_por_usuarios")),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_entregas_rifa_id_rifas")),
        sa.ForeignKeyConstraint(["rifador_id"], ["usuarios.id"], name=op.f("fk_de_entregas_rifador_id_usuarios")),
        sa.ForeignKeyConstraint(["sorteo_id"], ["sorteos.id"], name=op.f("fk_de_entregas_sorteo_id_sorteos")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_entregas")),
        sa.UniqueConstraint("codigo", name=op.f("uq_de_entregas_codigo")),
    )
    op.create_index("ix_de_entregas_estado", "de_entregas", ["estado", "vence_en"], unique=False)
    op.create_index("ix_de_entregas_ganador", "de_entregas", ["ganador_id"], unique=False)
    op.create_index(
        "uq_de_entregas_rifa_activa",
        "de_entregas",
        ["rifa_id"],
        unique=True,
        postgresql_where=sa.text("estado <> 'anulada'"),
    )
    op.create_table(
        "de_resoluciones_no_vendido",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("sorteo_id", sa.Uuid(), nullable=False),
        sa.Column("opcion", sa.String(length=24), nullable=False),
        sa.Column("origen", sa.String(length=12), nullable=False),
        sa.Column("decidida_por", sa.Uuid(), nullable=True),
        sa.Column("decidida_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.Column("efecto", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.CheckConstraint(
            "opcion IN ('sortear_de_nuevo', 'devolver_a_compradores')",
            name=op.f("ck_de_resoluciones_no_vendido_opcion_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["decidida_por"], ["usuarios.id"], name=op.f("fk_de_resoluciones_no_vendido_decidida_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_de_resoluciones_no_vendido_rifa_id_rifas")),
        sa.ForeignKeyConstraint(
            ["sorteo_id"], ["sorteos.id"], name=op.f("fk_de_resoluciones_no_vendido_sorteo_id_sorteos")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_resoluciones_no_vendido")),
        sa.UniqueConstraint("sorteo_id", name=op.f("uq_de_resoluciones_no_vendido_sorteo_id")),
    )
    op.create_index(
        op.f("ix_de_resoluciones_no_vendido_rifa_id"), "de_resoluciones_no_vendido", ["rifa_id"], unique=False
    )
    op.create_table(
        "de_actas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "numero",
            sa.String(length=16),
            server_default=sa.text("'AE-' || lpad(nextval('de_acta_numero_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("entrega_id", sa.Uuid(), nullable=False),
        sa.Column("entregado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("lugar", sa.String(length=200), nullable=False),
        sa.Column("serial", sa.String(length=80), nullable=True),
        sa.Column("foto_premio_ref", sa.String(length=40), nullable=False),
        sa.Column("foto_con_ganador_ref", sa.String(length=40), nullable=True),
        sa.Column("tarjeta_propiedad_ref", sa.String(length=40), nullable=True),
        sa.Column("autoriza_fotos", sa.Boolean(), nullable=False),
        sa.Column("autoriza_publicar", sa.Boolean(), nullable=False),
        sa.Column("firma_entrega_ref", sa.String(length=40), nullable=False),
        sa.Column("firma_entrega_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("firma_recibe_ref", sa.String(length=40), nullable=False),
        sa.Column("firma_recibe_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("declaracion_rifador_texto", sa.Text(), nullable=False),
        sa.Column("cedula_vista_en_persona", sa.Boolean(), nullable=False),
        sa.Column("registrada_por", sa.Uuid(), nullable=False),
        sa.Column("registrada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vigente", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["entrega_id"], ["de_entregas.id"], name=op.f("fk_de_actas_entrega_id_de_entregas")),
        sa.ForeignKeyConstraint(["registrada_por"], ["usuarios.id"], name=op.f("fk_de_actas_registrada_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_actas")),
        sa.UniqueConstraint("numero", name=op.f("uq_de_actas_numero")),
    )
    op.create_index(op.f("ix_de_actas_entrega_id"), "de_actas", ["entrega_id"], unique=False)
    op.create_index("uq_de_actas_vigente", "de_actas", ["entrega_id"], unique=True, postgresql_where=sa.text("vigente"))
    op.create_table(
        "de_verificaciones_ganador",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("entrega_id", sa.Uuid(), nullable=False),
        sa.Column("intento", sa.SmallInteger(), nullable=False),
        sa.Column("resultado", sa.String(length=16), nullable=False),
        sa.Column("proveedor", sa.String(length=24), nullable=False),
        sa.Column("referencia_proveedor", sa.String(length=64), nullable=True),
        sa.Column("cedula_frente_ref", sa.String(length=40), nullable=True),
        sa.Column("cedula_reverso_ref", sa.String(length=40), nullable=True),
        sa.Column("selfie_ref", sa.String(length=40), nullable=True),
        sa.Column("biometria_autorizada", sa.Boolean(), nullable=False),
        sa.Column("documento_coincide", sa.Boolean(), nullable=True),
        sa.Column("documento_ultimos4", sa.String(length=4), nullable=True),
        sa.Column("mayor_de_edad", sa.Boolean(), nullable=True),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("foto_a_repetir", sa.String(length=24), nullable=True),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.Column("enviada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resuelta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resuelta_por", sa.Uuid(), nullable=True),
        sa.Column("datos_purgados_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "resultado IN ('aprobada', 'en_revision', 'rechazada', 'en_persona')",
            name=op.f("ck_de_verificaciones_ganador_resultado_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["entrega_id"], ["de_entregas.id"], name=op.f("fk_de_verificaciones_ganador_entrega_id_de_entregas")
        ),
        sa.ForeignKeyConstraint(
            ["resuelta_por"], ["usuarios.id"], name=op.f("fk_de_verificaciones_ganador_resuelta_por_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_verificaciones_ganador")),
        sa.UniqueConstraint("entrega_id", "intento", name="uq_de_verificaciones_intento"),
    )
    op.create_index(
        op.f("ix_de_verificaciones_ganador_entrega_id"), "de_verificaciones_ganador", ["entrega_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_de_verificaciones_ganador_entrega_id"), table_name="de_verificaciones_ganador")
    op.drop_table("de_verificaciones_ganador")
    op.drop_index("uq_de_actas_vigente", table_name="de_actas", postgresql_where=sa.text("vigente"))
    op.drop_index(op.f("ix_de_actas_entrega_id"), table_name="de_actas")
    op.drop_table("de_actas")
    op.drop_index(op.f("ix_de_resoluciones_no_vendido_rifa_id"), table_name="de_resoluciones_no_vendido")
    op.drop_table("de_resoluciones_no_vendido")
    op.drop_index(
        "uq_de_entregas_rifa_activa", table_name="de_entregas", postgresql_where=sa.text("estado <> 'anulada'")
    )
    op.drop_index("ix_de_entregas_ganador", table_name="de_entregas")
    op.drop_index("ix_de_entregas_estado", table_name="de_entregas")
    op.drop_table("de_entregas")
    op.drop_index(op.f("ix_de_devoluciones_destinatarios_devolucion_id"), table_name="de_devoluciones_destinatarios")
    op.drop_table("de_devoluciones_destinatarios")
    op.drop_index(op.f("ix_de_devoluciones_rifa_id"), table_name="de_devoluciones")
    op.drop_index("ix_de_devoluciones_estado", table_name="de_devoluciones")
    op.drop_table("de_devoluciones")
    op.drop_index(op.f("ix_de_contracargos_rifa_id"), table_name="de_contracargos")
    op.drop_index(op.f("ix_de_contracargos_pago_id"), table_name="de_contracargos")
    op.drop_table("de_contracargos")
    op.drop_index(op.f("ix_de_partidas_rifa_id"), table_name="de_partidas")
    op.drop_table("de_partidas")
    op.drop_table("de_desembolsos")
    op.drop_table("de_conciliaciones")
    op.drop_table("de_asientos")
    op.drop_index(op.f("ix_de_lineas_corte_rifa_codigo"), table_name="de_lineas_corte")
    op.drop_index("ix_de_lineas_corte_pago", table_name="de_lineas_corte")
    op.drop_index(op.f("ix_de_lineas_corte_corte_id"), table_name="de_lineas_corte")
    op.drop_table("de_lineas_corte")
    op.drop_table("de_cortes_pasarela")
    op.drop_table("de_avisos_externos")
    for nombre, _ in SECUENCIAS:
        op.execute(sa.text(f"DROP SEQUENCE IF EXISTS {nombre}"))
