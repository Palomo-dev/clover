"""Combos: una rifa puede tener varios premios (decisión del usuario, 24/12/2026).

- `premios_rifa`: los premios de cada rifa, con su valor, su revisión y sus datos. Una rifa normal tiene uno; un combo,
  de 2 a 5. `rifas` conserva el nombre, la categoría y el valor de la rifa entera (en un combo, la suma).
- `evidencias_rifa.premio_id`: de qué premio es cada foto y cada papel. El video es de la rifa entera.
- `rifas.es_combo`, `rifas.nombre_automatico` y `rifas.quien_paga_gastos`.
- `sop_regla_compra_masiva`: de 30 boletos a más de 100 en varias compras, si nadie lo había cambiado.

Convierte cada rifa que ya existe en una rifa con un premio, con todas sus evidencias.

Bajar: un combo queda como una rifa de un premio que vale la suma. Sus fotos y papeles se conservan todos en la rifa
(los papeles de vivienda quedan como prueba de propiedad, que es el tipo que existía).

Los parámetros y motivos nuevos los agrega la siembra del catálogo, que corre después de migrar.

Revisión: 0022
Anterior: 0021
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0022"
down_revision: str | None = "0021"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TIPOS_ANTES = "'factura', 'serial', 'propiedad', 'foto', 'video'"
TIPOS = f"{TIPOS_ANTES}, 'tradicion', 'avaluo', 'paz_y_salvo'"
PARAMETROS = (
    "combo_minimo_premios",
    "combo_maximo_premios",
    "combo_tope_sin_poliza",
    "vigencia_tradicion_dias",
    "vigencia_avaluo_meses",
    "impuesto_premio_pb",
    "prorroga_vivienda_dias",
)
LISTAS = ("aceptar_papel_premio", "rechazo_papel_premio", "prorroga_vivienda")
MOTIVOS_DEVOLVER = ("avaluo_vencido", "tradicion_vencida", "falta_paz_y_salvo", "premio_con_limitaciones")


def _restriccion_tipos(tipos: str) -> None:
    op.drop_constraint(op.f("ck_evidencias_rifa_tipo_valido"), "evidencias_rifa", type_="check")
    op.create_check_constraint(op.f("ck_evidencias_rifa_tipo_valido"), "evidencias_rifa", f"tipo IN ({tipos})")


def _regla_masiva(antes: str, despues: str) -> None:
    op.get_bind().execute(
        sa.text(
            "UPDATE parametros SET valor = CAST(:despues AS jsonb) "
            "WHERE clave = 'sop_regla_compra_masiva' AND valor = CAST(:antes AS jsonb)"
        ),
        {"antes": antes, "despues": despues},
    )


MASIVA_ANTES = '{"ventana_minutos": 10, "boletos": 30}'
MASIVA = '{"ventana_minutos": 10, "boletos": 100, "compras": 2}'


def upgrade() -> None:
    op.add_column("rifas", sa.Column("es_combo", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    op.add_column("rifas", sa.Column("nombre_automatico", sa.Boolean(), nullable=False, server_default=sa.text("true")))
    op.add_column("rifas", sa.Column("quien_paga_gastos", sa.String(length=12), nullable=True))
    op.create_check_constraint(
        op.f("ck_rifas_quien_paga_gastos_valido"), "rifas", "quien_paga_gastos IN ('rifador', 'ganador')"
    )

    op.create_table(
        "premios_rifa",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("orden", sa.SmallInteger(), nullable=False),
        sa.Column("nombre", sa.String(length=60), nullable=True),
        sa.Column("categoria", sa.String(length=60), nullable=True),
        sa.Column("descripcion", sa.String(length=600), nullable=True),
        sa.Column("valor", sa.BigInteger(), nullable=True),
        sa.Column("datos", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("estado", sa.String(length=16), nullable=False, server_default="por_revisar"),
        sa.Column("motivos", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("observacion", sa.Text(), nullable=True),
        sa.Column("revisado_por", sa.Uuid(), nullable=True),
        sa.Column("revisado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("aceptaciones", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("comprobaciones", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "estado IN ('por_revisar', 'aprobado', 'devuelto')", name=op.f("ck_premios_rifa_estado_valido")
        ),
        sa.CheckConstraint("valor IS NULL OR valor > 0", name=op.f("ck_premios_rifa_valor_positivo")),
        sa.CheckConstraint("orden >= 1", name=op.f("ck_premios_rifa_orden_positivo")),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_premios_rifa_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["revisado_por"], ["usuarios.id"], name=op.f("fk_premios_rifa_revisado_por_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_premios_rifa")),
        sa.UniqueConstraint(
            "rifa_id", "orden", name=op.f("uq_premios_rifa_orden"), deferrable=True, initially="DEFERRED"
        ),
    )
    op.create_index(op.f("ix_premios_rifa_rifa_id"), "premios_rifa", ["rifa_id"])
    op.create_index("ix_premios_rifa_categoria", "premios_rifa", ["categoria"])
    op.execute(
        "INSERT INTO premios_rifa (id, rifa_id, orden, nombre, categoria, descripcion, valor, estado, creado_en) "
        "SELECT gen_random_uuid(), r.id, 1, r.nombre_premio, r.categoria, r.descripcion, r.valor_premio, "
        "CASE WHEN r.estado = 'devuelta' THEN 'devuelto' "
        "WHEN r.estado IN ('borrador', 'en_revision', 'rechazada') "
        "OR (r.estado = 'cancelada' AND r.publicada_en IS NULL) THEN 'por_revisar' "
        "ELSE 'aprobado' END, r.creada_en FROM rifas r"
    )

    op.add_column("evidencias_rifa", sa.Column("premio_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_evidencias_rifa_premio_id_premios_rifa"),
        "evidencias_rifa",
        "premios_rifa",
        ["premio_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index(op.f("ix_evidencias_rifa_premio_id"), "evidencias_rifa", ["premio_id"])
    op.execute(
        "UPDATE evidencias_rifa e SET premio_id = p.id FROM premios_rifa p "
        "WHERE p.rifa_id = e.rifa_id AND p.orden = 1 AND e.tipo <> 'video'"
    )
    op.create_check_constraint(
        op.f("ck_evidencias_rifa_de_un_premio"), "evidencias_rifa", "tipo = 'video' OR premio_id IS NOT NULL"
    )
    _restriccion_tipos(TIPOS)
    _regla_masiva(MASIVA_ANTES, MASIVA)


def downgrade() -> None:
    _regla_masiva(MASIVA, MASIVA_ANTES)
    con = op.get_bind()
    con.execute(sa.text("DELETE FROM parametros WHERE clave = ANY(:claves)"), {"claves": list(PARAMETROS)})
    con.execute(sa.text("DELETE FROM motivos WHERE lista = ANY(:listas)"), {"listas": list(LISTAS)})
    con.execute(
        sa.text("DELETE FROM motivos WHERE lista = 'devolver_rifa' AND codigo = ANY(:codigos)"),
        {"codigos": list(MOTIVOS_DEVOLVER)},
    )
    op.execute("UPDATE evidencias_rifa SET tipo = 'propiedad' WHERE tipo IN ('tradicion', 'avaluo', 'paz_y_salvo')")
    _restriccion_tipos(TIPOS_ANTES)
    # Las fotos de la portada quedan primero, como las mostraba la rifa.
    op.execute(
        "UPDATE evidencias_rifa e SET orden = e.orden + (p.orden - 1) * 100 FROM premios_rifa p "
        "WHERE p.id = e.premio_id AND p.orden > 1"
    )
    op.drop_constraint(op.f("ck_evidencias_rifa_de_un_premio"), "evidencias_rifa", type_="check")
    op.drop_index(op.f("ix_evidencias_rifa_premio_id"), table_name="evidencias_rifa")
    op.drop_constraint(op.f("fk_evidencias_rifa_premio_id_premios_rifa"), "evidencias_rifa", type_="foreignkey")
    op.drop_column("evidencias_rifa", "premio_id")
    op.drop_index("ix_premios_rifa_categoria", table_name="premios_rifa")
    op.drop_index(op.f("ix_premios_rifa_rifa_id"), table_name="premios_rifa")
    op.drop_table("premios_rifa")
    op.drop_constraint(op.f("ck_rifas_quien_paga_gastos_valido"), "rifas", type_="check")
    for columna in ("quien_paga_gastos", "nombre_automatico", "es_combo"):
        op.drop_column("rifas", columna)
