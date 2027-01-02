"""Pagar con la llave Bre-B y con Bancolombia: los medios, lo que pone Clover para completar el precio, los correos del
banco, lo que llegó, el extracto y el boleto que se frena mientras se aclara.

La versión anterior de la API sigue sirviendo: lo nuevo nace vacío o con su valor de siempre.

Revisión: 0082
Anterior: 0081
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0082"
down_revision: str | None = "0081"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_MEDIOS = ("pse", "tarjeta", "nequi", "daviplata")
_ESTADOS = ("por_enviar", "enviada", "confirmada", "fallida")


def _uno_de(tabla: str, columna: str, valores: tuple[str, ...], nombre: str) -> None:
    op.drop_constraint(op.f(nombre), tabla, type_="check")
    lista = ", ".join(f"'{v}'" for v in valores)
    op.create_check_constraint(op.f(nombre), tabla, f"{columna} IN ({lista})")


def upgrade() -> None:
    op.create_table(
        "breb_noches",
        sa.Column("dia", sa.Date(), nullable=False),
        sa.Column("comparada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("sin_extracto", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("dia", name=op.f("pk_breb_noches")),
    )
    op.create_table(
        "breb_correos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("correo", sa.String(length=254), nullable=False),
        sa.Column("proveedor", sa.String(length=12), nullable=False),
        sa.Column("dueno", sa.String(length=120), nullable=True),
        sa.Column("banco", sa.String(length=32), nullable=False),
        sa.Column("destino_tipo", sa.String(length=8), nullable=False),
        sa.Column("destino", sa.String(length=64), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("conectado_por", sa.Uuid(), nullable=False),
        sa.Column("conectado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("codigo_gmail", sa.String(length=12), nullable=True),
        sa.Column("codigo_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("probado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("prueba_hora", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aprobado_por", sa.Uuid(), nullable=True),
        sa.Column("aprobado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("desconectado_por", sa.Uuid(), nullable=True),
        sa.Column("desconectado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("motivo_detalle", sa.String(length=500), nullable=True),
        sa.Column("ultimo_aviso_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ultimo_valor", sa.BigInteger(), nullable=True),
        sa.CheckConstraint("destino_tipo IN ('llave', 'cuenta')", name=op.f("ck_breb_correos_destino_valido")),
        sa.CheckConstraint(
            "estado IN ('por_probar', 'probado', 'activo', 'desconectado')", name=op.f("ck_breb_correos_estado_valido")
        ),
        sa.CheckConstraint("proveedor IN ('gmail', 'outlook')", name=op.f("ck_breb_correos_proveedor_valido")),
        sa.ForeignKeyConstraint(["aprobado_por"], ["usuarios.id"], name=op.f("fk_breb_correos_aprobado_por_usuarios")),
        sa.ForeignKeyConstraint(
            ["conectado_por"], ["usuarios.id"], name=op.f("fk_breb_correos_conectado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["desconectado_por"], ["usuarios.id"], name=op.f("fk_breb_correos_desconectado_por_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_breb_correos")),
    )
    op.create_index(
        "uq_breb_correos_conectado",
        "breb_correos",
        ["correo", "banco", "destino"],
        unique=True,
        postgresql_where=sa.text("estado <> 'desconectado'"),
    )
    op.create_table(
        "breb_llaves",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("llave", sa.String(length=64), nullable=False),
        sa.Column("titular", sa.String(length=120), nullable=False),
        sa.Column("banco", sa.String(length=32), nullable=False),
        sa.Column("cuenta_final", sa.String(length=4), nullable=True),
        sa.Column("qr_texto", sa.Text(), nullable=True),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("propuesta_por", sa.Uuid(), nullable=False),
        sa.Column("propuesta_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("aprobada_por", sa.Uuid(), nullable=False),
        sa.Column("aprobada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("retirada_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("estado IN ('activa', 'retirada')", name=op.f("ck_breb_llaves_estado_valido")),
        sa.ForeignKeyConstraint(["aprobada_por"], ["usuarios.id"], name=op.f("fk_breb_llaves_aprobada_por_usuarios")),
        sa.ForeignKeyConstraint(["propuesta_por"], ["usuarios.id"], name=op.f("fk_breb_llaves_propuesta_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_breb_llaves")),
    )
    op.create_index(
        "uq_breb_llaves_activa", "breb_llaves", ["estado"], unique=True, postgresql_where=sa.text("estado = 'activa'")
    )
    op.create_table(
        "breb_extractos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("llave_id", sa.Uuid(), nullable=False),
        sa.Column("banco", sa.String(length=32), nullable=False),
        sa.Column("desde", sa.Date(), nullable=False),
        sa.Column("hasta", sa.Date(), nullable=False),
        sa.Column("huella", sa.String(length=64), nullable=False),
        sa.Column("movimientos", sa.BigInteger(), nullable=False),
        sa.Column("subido_por", sa.Uuid(), nullable=False),
        sa.Column("subido_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("desde <= hasta", name=op.f("ck_breb_extractos_lapso_valido")),
        sa.ForeignKeyConstraint(["llave_id"], ["breb_llaves.id"], name=op.f("fk_breb_extractos_llave_id_breb_llaves")),
        sa.ForeignKeyConstraint(["subido_por"], ["usuarios.id"], name=op.f("fk_breb_extractos_subido_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_breb_extractos")),
    )
    op.create_table(
        "breb_cobros",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("pago_id", sa.Uuid(), nullable=False),
        sa.Column("llave_id", sa.Uuid(), nullable=False),
        sa.Column("precio", sa.BigInteger(), nullable=False),
        sa.Column("descuento", sa.SmallInteger(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("avisado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("hasta", sa.DateTime(timezone=True), nullable=False),
        sa.Column("pidio_devolucion_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("llave_devolucion", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("llave_tapada", sa.String(length=80), nullable=True),
        sa.CheckConstraint(
            "estado IN ('esperando', 'revision', 'pagado', 'vencido', 'cerrado')",
            name=op.f("ck_breb_cobros_estado_valido"),
        ),
        sa.CheckConstraint("descuento BETWEEN 1 AND 99", name=op.f("ck_breb_cobros_descuento_valido")),
        sa.CheckConstraint("valor > 0 AND valor = precio - descuento", name=op.f("ck_breb_cobros_valor_cuadra")),
        sa.ForeignKeyConstraint(["llave_id"], ["breb_llaves.id"], name=op.f("fk_breb_cobros_llave_id_breb_llaves")),
        sa.ForeignKeyConstraint(["pago_id"], ["pagos.id"], name=op.f("fk_breb_cobros_pago_id_pagos")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_breb_cobros")),
        sa.UniqueConstraint("pago_id", name=op.f("uq_breb_cobros_pago_id")),
    )
    op.create_index("ix_breb_cobros_valor", "breb_cobros", ["llave_id", "valor", "creado_en"], unique=False)
    op.create_index(
        "uq_breb_cobros_esperando",
        "breb_cobros",
        ["llave_id", "valor"],
        unique=True,
        postgresql_where=sa.text("estado = 'esperando'"),
    )
    op.create_table(
        "breb_transferencias",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("origen", sa.String(length=8), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("confiable", sa.Boolean(), nullable=False),
        sa.Column("banco", sa.String(length=32), nullable=True),
        sa.Column("correo_id", sa.Uuid(), nullable=True),
        sa.Column("llave_id", sa.Uuid(), nullable=True),
        sa.Column("valor", sa.BigInteger(), nullable=True),
        sa.Column("hora", sa.DateTime(timezone=True), nullable=False),
        sa.Column("leida_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("comprobante", sa.String(length=64), nullable=True),
        sa.Column("nombre", sa.String(length=120), nullable=True),
        sa.Column("banco_origen", sa.String(length=60), nullable=True),
        sa.Column("tarde", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("revisiones", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("motivo", sa.String(length=300), nullable=True),
        sa.Column("texto", sa.String(length=600), nullable=True),
        sa.Column("remitente", sa.String(length=254), nullable=True),
        sa.Column("buzon_id", sa.String(length=300), nullable=True),
        sa.Column("mensaje", sa.String(length=64), nullable=True),
        sa.Column("huella", sa.String(length=64), nullable=True),
        sa.Column("pago_id", sa.Uuid(), nullable=True),
        sa.Column("atendida_por", sa.Uuid(), nullable=True),
        sa.Column("atendida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("caso", sa.String(length=16), nullable=True),
        sa.Column("en_extracto_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("no_aparece_desde", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aclarada_por", sa.Uuid(), nullable=True),
        sa.CheckConstraint(
            "estado IN ('confirmada', 'por_identificar', 'valor_distinto', 'sospechosa', 'prueba', 'repetida', 'por_devolver', 'devuelta', 'descartada')",
            name=op.f("ck_breb_transferencias_estado_valido"),
        ),
        sa.CheckConstraint("origen IN ('correo', 'extracto')", name=op.f("ck_breb_transferencias_origen_valido")),
        sa.CheckConstraint("NOT confiable OR valor > 0", name=op.f("ck_breb_transferencias_valor_positivo")),
        sa.ForeignKeyConstraint(
            ["aclarada_por"], ["usuarios.id"], name=op.f("fk_breb_transferencias_aclarada_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["atendida_por"], ["usuarios.id"], name=op.f("fk_breb_transferencias_atendida_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["correo_id"], ["breb_correos.id"], name=op.f("fk_breb_transferencias_correo_id_breb_correos")
        ),
        sa.ForeignKeyConstraint(
            ["llave_id"], ["breb_llaves.id"], name=op.f("fk_breb_transferencias_llave_id_breb_llaves")
        ),
        sa.ForeignKeyConstraint(["pago_id"], ["pagos.id"], name=op.f("fk_breb_transferencias_pago_id_pagos")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_breb_transferencias")),
        sa.UniqueConstraint("buzon_id", name=op.f("uq_breb_transferencias_buzon_id")),
    )
    op.create_index(op.f("ix_breb_transferencias_correo_id"), "breb_transferencias", ["correo_id"], unique=False)
    op.create_index("ix_breb_transferencias_estado", "breb_transferencias", ["estado", "leida_en"], unique=False)
    op.create_index("ix_breb_transferencias_hora", "breb_transferencias", ["hora"], unique=False)
    op.create_index(op.f("ix_breb_transferencias_pago_id"), "breb_transferencias", ["pago_id"], unique=False)
    op.create_index(
        "uq_breb_transferencias_comprobante",
        "breb_transferencias",
        ["banco", "comprobante"],
        unique=True,
        postgresql_where=sa.text("confiable"),
    )
    op.create_index(
        "uq_breb_transferencias_huella",
        "breb_transferencias",
        ["huella"],
        unique=True,
        postgresql_where=sa.text("confiable"),
    )
    op.create_index(
        "uq_breb_transferencias_mensaje",
        "breb_transferencias",
        ["mensaje"],
        unique=True,
        postgresql_where=sa.text("confiable"),
    )
    op.create_table(
        "breb_movimientos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("extracto_id", sa.Uuid(), nullable=False),
        sa.Column("llave_id", sa.Uuid(), nullable=False),
        sa.Column("dia", sa.Date(), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("comprobante", sa.String(length=64), nullable=True),
        sa.Column("nombre", sa.String(length=120), nullable=True),
        sa.Column("huella", sa.String(length=64), nullable=False),
        sa.Column("transferencia_id", sa.Uuid(), nullable=True),
        sa.CheckConstraint("valor > 0", name=op.f("ck_breb_movimientos_valor_positivo")),
        sa.ForeignKeyConstraint(
            ["extracto_id"], ["breb_extractos.id"], name=op.f("fk_breb_movimientos_extracto_id_breb_extractos")
        ),
        sa.ForeignKeyConstraint(
            ["llave_id"], ["breb_llaves.id"], name=op.f("fk_breb_movimientos_llave_id_breb_llaves")
        ),
        sa.ForeignKeyConstraint(
            ["transferencia_id"],
            ["breb_transferencias.id"],
            name=op.f("fk_breb_movimientos_transferencia_id_breb_transferencias"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_breb_movimientos")),
        sa.UniqueConstraint("llave_id", "huella", name=op.f("uq_breb_movimientos_llave_id")),
        sa.UniqueConstraint("transferencia_id", name=op.f("uq_breb_movimientos_transferencia_id")),
    )
    op.create_index("ix_breb_movimientos_dia", "breb_movimientos", ["llave_id", "dia"], unique=False)
    op.add_column("boletos", sa.Column("frenado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("de_ordenes", sa.Column("transferencia_id", sa.Uuid(), nullable=True))
    op.alter_column(
        "de_ordenes", "estado", existing_type=sa.VARCHAR(length=12), type_=sa.String(length=16), existing_nullable=False
    )
    op.create_index(op.f("ix_de_ordenes_transferencia_id"), "de_ordenes", ["transferencia_id"], unique=False)
    op.create_foreign_key(
        op.f("fk_de_ordenes_transferencia_id_breb_transferencias"),
        "de_ordenes",
        "breb_transferencias",
        ["transferencia_id"],
        ["id"],
    )
    op.add_column("pagos", sa.Column("aporte", sa.SmallInteger(), server_default=sa.text("0"), nullable=False))
    _uno_de("pagos", "medio", (*_MEDIOS, "bre_b", "bancolombia"), "ck_pagos_medio_valido")
    op.create_check_constraint(
        op.f("ck_pagos_aporte_valido"), "pagos", "aporte = 0 OR (medio = 'bre_b' AND aporte BETWEEN 1 AND 99)"
    )
    _uno_de("de_ordenes", "estado", (*_ESTADOS, "por_transferir"), "ck_de_ordenes_estado_valido")
    op.drop_constraint(op.f("ck_de_ordenes_un_destino"), "de_ordenes", type_="check")
    op.create_check_constraint(
        op.f("ck_de_ordenes_un_destino"),
        "de_ordenes",
        "num_nonnulls(desembolso_id, destinatario_id, transferencia_id) = 1",
    )


def downgrade() -> None:
    """Solo si todavía nadie pagó con estos medios: con pagos adentro falla, y está bien que falle."""
    op.drop_constraint(op.f("ck_de_ordenes_un_destino"), "de_ordenes", type_="check")
    op.create_check_constraint(
        op.f("ck_de_ordenes_un_destino"), "de_ordenes", "(desembolso_id IS NULL) <> (destinatario_id IS NULL)"
    )
    _uno_de("de_ordenes", "estado", _ESTADOS, "ck_de_ordenes_estado_valido")
    op.drop_constraint(op.f("ck_pagos_aporte_valido"), "pagos", type_="check")
    _uno_de("pagos", "medio", _MEDIOS, "ck_pagos_medio_valido")
    op.drop_column("pagos", "aporte")
    op.drop_constraint(op.f("fk_de_ordenes_transferencia_id_breb_transferencias"), "de_ordenes", type_="foreignkey")
    op.drop_index(op.f("ix_de_ordenes_transferencia_id"), table_name="de_ordenes")
    op.alter_column(
        "de_ordenes", "estado", existing_type=sa.String(length=16), type_=sa.VARCHAR(length=12), existing_nullable=False
    )
    op.drop_column("de_ordenes", "transferencia_id")
    op.drop_column("boletos", "frenado_en")
    op.drop_index("ix_breb_movimientos_dia", table_name="breb_movimientos")
    op.drop_table("breb_movimientos")
    op.drop_index(
        "uq_breb_transferencias_mensaje", table_name="breb_transferencias", postgresql_where=sa.text("confiable")
    )
    op.drop_index(
        "uq_breb_transferencias_huella", table_name="breb_transferencias", postgresql_where=sa.text("confiable")
    )
    op.drop_index(
        "uq_breb_transferencias_comprobante", table_name="breb_transferencias", postgresql_where=sa.text("confiable")
    )
    op.drop_index(op.f("ix_breb_transferencias_pago_id"), table_name="breb_transferencias")
    op.drop_index("ix_breb_transferencias_hora", table_name="breb_transferencias")
    op.drop_index("ix_breb_transferencias_estado", table_name="breb_transferencias")
    op.drop_index(op.f("ix_breb_transferencias_correo_id"), table_name="breb_transferencias")
    op.drop_table("breb_transferencias")
    op.drop_index(
        "uq_breb_cobros_esperando", table_name="breb_cobros", postgresql_where=sa.text("estado = 'esperando'")
    )
    op.drop_index("ix_breb_cobros_valor", table_name="breb_cobros")
    op.drop_table("breb_cobros")
    op.drop_table("breb_extractos")
    op.drop_index("uq_breb_llaves_activa", table_name="breb_llaves", postgresql_where=sa.text("estado = 'activa'"))
    op.drop_table("breb_llaves")
    op.drop_index(
        "uq_breb_correos_conectado", table_name="breb_correos", postgresql_where=sa.text("estado <> 'desconectado'")
    )
    op.drop_table("breb_correos")
    op.drop_table("breb_noches")
