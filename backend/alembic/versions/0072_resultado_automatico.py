"""Resultado de la lotería leído solo, con sus dudas, y cambio de fecha del sorteo (aprobado el 30/12/2026).

- `fuentes_loteria`: las dos fuentes de cada lotería y si Clover las puede leer (la segunda pide permiso escrito).
- `lecturas_resultado`: lo que se leyó, con la copia de la página.
- `capturas_resultado`: ahora también las escribe Clover (`origen`), y la fuente 3 es el número que escribe una persona
  cuando ninguna de las dos sirve.
- `sorteos`: la duda que espera a una persona y cómo se confirmó.
- `cambios_fecha_sorteo`: cada cambio, con el antes, el después, el motivo y quién.
- `loterias.regla_festivo`: qué hace cuando su día cae en festivo.

Bajar: si Clover o una sola persona ya confirmaron resultados, esas capturas no caben en la forma vieja y no se baja.

Revisión: 0072
Anterior: 0071
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0072"
down_revision: str | None = "0071"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Las tres oficiales que publican el resultado en una página abierta. La de Bogotá no deja entrar a los programas y la
# segunda fuente es de un medio: las dos esperan un permiso por escrito.
LEEN_SOLAS = (("medellin", 1), ("manizales", 1), ("boyaca", 1))
SIGUIENTE_HABIL = ("medellin", "manizales", "bogota")


def upgrade() -> None:
    op.add_column(
        "loterias",
        sa.Column("regla_festivo", sa.String(length=16), nullable=False, server_default="sin_regla"),
    )
    op.create_check_constraint(
        op.f("ck_loterias_regla_festivo_valida"), "loterias", "regla_festivo IN ('siguiente_habil', 'sin_regla')"
    )
    op.create_table(
        "fuentes_loteria",
        sa.Column("loteria_codigo", sa.String(length=32), nullable=False),
        sa.Column("fuente", sa.SmallInteger(), nullable=False),
        sa.Column("habilitada", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("ultimo_intento_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ultima_lectura_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ultima_falla", sa.String(length=200), nullable=True),
        sa.Column("proximo_sorteo", sa.Date(), nullable=True),
        sa.CheckConstraint("fuente IN (1, 2)", name=op.f("ck_fuentes_loteria_fuente_valida")),
        sa.ForeignKeyConstraint(
            ["loteria_codigo"], ["loterias.codigo"], name=op.f("fk_fuentes_loteria_loteria_codigo_loterias")
        ),
        sa.PrimaryKeyConstraint("loteria_codigo", "fuente", name=op.f("pk_fuentes_loteria")),
    )
    op.create_table(
        "lecturas_resultado",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("loteria_codigo", sa.String(length=32), nullable=False),
        sa.Column("fuente", sa.SmallInteger(), nullable=False),
        sa.Column("nombre_fuente", sa.String(length=120), nullable=False),
        sa.Column("url", sa.String(length=300), nullable=False),
        sa.Column("fecha_sorteo", sa.Date(), nullable=False),
        sa.Column("numero_premio_mayor", sa.String(length=4), nullable=False),
        sa.Column("serie", sa.String(length=3), nullable=False),
        sa.Column("numero_sorteo", sa.String(length=12), nullable=True),
        sa.Column("texto", sa.Text(), nullable=False),
        sa.Column("copia", sa.LargeBinary(), nullable=False),
        sa.Column("copia_sha256", sa.String(length=64), nullable=False),
        sa.Column("leida_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("fuente IN (1, 2)", name=op.f("ck_lecturas_resultado_fuente_valida")),
        sa.ForeignKeyConstraint(
            ["loteria_codigo"], ["loterias.codigo"], name=op.f("fk_lecturas_resultado_loteria_codigo_loterias")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_lecturas_resultado")),
    )
    op.create_index(
        "ix_lecturas_resultado_loteria_fecha",
        "lecturas_resultado",
        ["loteria_codigo", "fecha_sorteo", "fuente", "leida_en"],
    )
    op.create_table(
        "cambios_fecha_sorteo",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("antes", sa.DateTime(timezone=True), nullable=False),
        sa.Column("despues", sa.DateTime(timezone=True), nullable=True),
        sa.Column("intento", sa.SmallInteger(), nullable=False, server_default="1"),
        sa.Column("motivo", sa.Text(), nullable=True),
        sa.Column("enlace", sa.String(length=300), nullable=True),
        sa.Column("acto", sa.String(length=80), nullable=True),
        sa.Column("aprobacion", sa.String(length=20), nullable=True),
        sa.Column("pedido_por", sa.Uuid(), nullable=True),
        sa.Column("hecho_por", sa.Uuid(), nullable=True),
        sa.Column("hecho_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "estado IN ('aplicado', 'descartado')", name=op.f("ck_cambios_fecha_sorteo_estado_valido")
        ),
        sa.CheckConstraint(
            "estado <> 'aplicado' OR (despues IS NOT NULL AND motivo IS NOT NULL)",
            name=op.f("ck_cambios_fecha_sorteo_aplicado_completo"),
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_cambios_fecha_sorteo_rifa_id_rifas")),
        sa.ForeignKeyConstraint(
            ["pedido_por"], ["usuarios.id"], name=op.f("fk_cambios_fecha_sorteo_pedido_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["hecho_por"], ["usuarios.id"], name=op.f("fk_cambios_fecha_sorteo_hecho_por_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cambios_fecha_sorteo")),
    )
    op.create_index("ix_cambios_fecha_sorteo_rifa", "cambios_fecha_sorteo", ["rifa_id", "hecho_en"])

    op.drop_constraint(op.f("ck_capturas_resultado_fuente_valida"), "capturas_resultado", type_="check")
    op.create_check_constraint(
        op.f("ck_capturas_resultado_fuente_valida"), "capturas_resultado", "fuente IN (1, 2, 3)"
    )
    op.add_column(
        "capturas_resultado",
        sa.Column("origen", sa.String(length=8), nullable=False, server_default="persona"),
    )
    op.add_column("capturas_resultado", sa.Column("lectura_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_capturas_resultado_lectura_id_lecturas_resultado"),
        "capturas_resultado",
        "lecturas_resultado",
        ["lectura_id"],
        ["id"],
    )
    op.alter_column("capturas_resultado", "capturado_por", nullable=True)
    op.create_check_constraint(
        op.f("ck_capturas_resultado_origen_valido"),
        "capturas_resultado",
        "(origen = 'persona' AND capturado_por IS NOT NULL) OR (origen = 'clover' AND lectura_id IS NOT NULL)",
    )

    op.add_column("sorteos", sa.Column("duda", sa.String(length=20), nullable=True))
    op.add_column("sorteos", sa.Column("duda_desde", sa.DateTime(timezone=True), nullable=True))
    op.add_column("sorteos", sa.Column("confirmado_como", sa.String(length=16), nullable=True))
    op.add_column(
        "sorteos",
        sa.Column("lecturas_descartadas", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'")),
    )
    op.create_check_constraint(
        op.f("ck_sorteos_duda_valida"),
        "sorteos",
        "duda IN ('no_coinciden', 'una_fuente', 'sin_lectura', 'otro_dia', 'por_confirmar')",
    )
    op.create_check_constraint(
        op.f("ck_sorteos_confirmado_como_valido"), "sorteos", "confirmado_como IN ('clover', 'una_persona', 'personas')"
    )
    op.execute("UPDATE sorteos SET confirmado_como = 'personas' WHERE estado = 'confirmado' AND tipo = 'loteria'")
    op.create_index(
        "ix_sorteos_por_jugar",
        "sorteos",
        ["loteria_codigo", "fecha_sorteo"],
        postgresql_where=sa.text("estado = 'programado' AND tipo = 'loteria'"),
    )

    con = op.get_bind()
    con.execute(
        sa.text("UPDATE loterias SET regla_festivo = 'siguiente_habil' WHERE codigo = ANY(:c)"),
        {"c": list(SIGUIENTE_HABIL)},
    )
    op.execute(
        "INSERT INTO fuentes_loteria (loteria_codigo, fuente) "
        "SELECT codigo, f FROM loterias CROSS JOIN (VALUES (1), (2)) AS n(f)"
    )
    for codigo, fuente in LEEN_SOLAS:
        con.execute(
            sa.text("UPDATE fuentes_loteria SET habilitada = true WHERE loteria_codigo = :c AND fuente = :f"),
            {"c": codigo, "f": fuente},
        )


def downgrade() -> None:
    con = op.get_bind()
    if con.scalar(sa.text("SELECT count(*) FROM capturas_resultado WHERE origen = 'clover' OR fuente = 3")):
        raise RuntimeError("Hay resultados leídos por Clover: no caben en la forma anterior. No se baja.")
    con.execute(sa.text("DELETE FROM motivos WHERE lista = 'cambio_fecha'"))
    op.drop_index("ix_sorteos_por_jugar", table_name="sorteos")
    op.drop_constraint(op.f("ck_sorteos_confirmado_como_valido"), "sorteos", type_="check")
    op.drop_constraint(op.f("ck_sorteos_duda_valida"), "sorteos", type_="check")
    for columna in ("lecturas_descartadas", "confirmado_como", "duda_desde", "duda"):
        op.drop_column("sorteos", columna)
    op.drop_constraint(op.f("ck_capturas_resultado_origen_valido"), "capturas_resultado", type_="check")
    op.alter_column("capturas_resultado", "capturado_por", nullable=False)
    op.drop_constraint(
        op.f("fk_capturas_resultado_lectura_id_lecturas_resultado"), "capturas_resultado", type_="foreignkey"
    )
    op.drop_column("capturas_resultado", "lectura_id")
    op.drop_column("capturas_resultado", "origen")
    op.drop_constraint(op.f("ck_capturas_resultado_fuente_valida"), "capturas_resultado", type_="check")
    op.create_check_constraint(op.f("ck_capturas_resultado_fuente_valida"), "capturas_resultado", "fuente IN (1, 2)")
    op.drop_index("ix_cambios_fecha_sorteo_rifa", table_name="cambios_fecha_sorteo")
    op.drop_table("cambios_fecha_sorteo")
    op.drop_index("ix_lecturas_resultado_loteria_fecha", table_name="lecturas_resultado")
    op.drop_table("lecturas_resultado")
    op.drop_table("fuentes_loteria")
    op.drop_constraint(op.f("ck_loterias_regla_festivo_valida"), "loterias", type_="check")
    op.drop_column("loterias", "regla_festivo")
