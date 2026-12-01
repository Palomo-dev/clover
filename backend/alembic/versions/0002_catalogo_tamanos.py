"""Catálogo configurable de tamaños de rifa (100 a 100.000) y resultado completo (número y serie).

- Nueva tabla `tamanos_rifa` con su regla de sorteo, estado (habilitado | por_validar) y fuente.
- `rifas.cantidad_boletos` deja de estar fija en (100, 1000, 10000): referencia el catálogo.
- El parámetro `tamanos_rifa` sale de la tabla `parametros`; entra `ancho_minimo_numero`.
- `capturas_resultado.serie` es obligatoria y de 3 cifras; `sorteos.regla` guarda la regla usada.

Revisión: 0002
Anterior: 0001
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    from app.modulos.catalogo.parametros_base import PARAMETROS_BASE, TAMANOS_RIFA_BASE

    op.create_table(
        "tamanos_rifa",
        sa.Column("cantidad", sa.BigInteger(), nullable=False),
        sa.Column("cifras", sa.SmallInteger(), nullable=False),
        sa.Column("regla", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("fuente", sa.String(length=16), nullable=False),
        sa.Column("referencia", sa.Text(), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=False),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("estado IN ('habilitado', 'por_validar')", name=op.f("ck_tamanos_rifa_estado_valido")),
        sa.CheckConstraint("fuente IN ('ley', 'supuesto')", name=op.f("ck_tamanos_rifa_fuente_valida")),
        sa.CheckConstraint(
            "cifras BETWEEN 1 AND 9 AND cantidad = (10::bigint ^ cifras)::bigint",
            name=op.f("ck_tamanos_rifa_potencia_de_10"),
        ),
        sa.PrimaryKeyConstraint("cantidad", name=op.f("pk_tamanos_rifa")),
    )
    tabla = sa.table(
        "tamanos_rifa",
        sa.column("cantidad", sa.BigInteger),
        sa.column("cifras", sa.SmallInteger),
        sa.column("regla", postgresql.JSONB),
        sa.column("estado", sa.String),
        sa.column("fuente", sa.String),
        sa.column("referencia", sa.Text),
        sa.column("descripcion", sa.Text),
    )
    op.bulk_insert(tabla, TAMANOS_RIFA_BASE)

    op.drop_constraint(op.f("ck_rifas_cantidad_valida"), "rifas", type_="check")
    op.alter_column("rifas", "cantidad_boletos", type_=sa.BigInteger(), existing_type=sa.Integer())
    op.create_foreign_key(
        op.f("fk_rifas_cantidad_boletos_tamanos_rifa"), "rifas", "tamanos_rifa", ["cantidad_boletos"], ["cantidad"]
    )

    op.execute("DELETE FROM parametros WHERE clave = 'tamanos_rifa'")
    nuevo = next(p for p in PARAMETROS_BASE if p["clave"] == "ancho_minimo_numero")
    parametros = sa.table(
        "parametros",
        sa.column("clave", sa.String),
        sa.column("valor", postgresql.JSONB),
        sa.column("unidad", sa.String),
        sa.column("fuente", sa.String),
        sa.column("referencia", sa.Text),
        sa.column("descripcion", sa.Text),
    )
    # En una base creada con la 0001 de ahora, el registro ya trae este parámetro: no se duplica.
    op.execute(postgresql.insert(parametros).values(**nuevo).on_conflict_do_nothing(index_elements=["clave"]))

    op.execute("UPDATE capturas_resultado SET serie = '000' WHERE serie IS NULL")
    op.alter_column("capturas_resultado", "serie", type_=sa.String(length=3), existing_type=sa.String(length=8),
                    nullable=False)
    op.create_check_constraint(op.f("ck_capturas_resultado_serie_tres_cifras"), "capturas_resultado",
                               "serie ~ '^[0-9]{3}$'")
    op.add_column("sorteos", sa.Column("regla", postgresql.JSONB(astext_type=sa.Text()), nullable=True))


def downgrade() -> None:
    op.drop_column("sorteos", "regla")
    op.drop_constraint(op.f("ck_capturas_resultado_serie_tres_cifras"), "capturas_resultado", type_="check")
    op.alter_column("capturas_resultado", "serie", type_=sa.String(length=8), existing_type=sa.String(length=3),
                    nullable=True)
    op.execute("DELETE FROM parametros WHERE clave = 'ancho_minimo_numero'")
    op.execute(
        "INSERT INTO parametros (clave, valor, unidad, fuente, referencia, descripcion) VALUES ('tamanos_rifa', "
        "'{\"100\": 2, \"1000\": 3, \"10000\": 4}', 'boletos→cifras', 'ley', 'Decreto 1486 de 2024', "
        "'Tamaños permitidos y cifras ganadoras.')"
    )
    op.drop_constraint(op.f("fk_rifas_cantidad_boletos_tamanos_rifa"), "rifas", type_="foreignkey")
    op.alter_column("rifas", "cantidad_boletos", type_=sa.Integer(), existing_type=sa.BigInteger())
    op.create_check_constraint(op.f("ck_rifas_cantidad_valida"), "rifas",
                               "cantidad_boletos IS NULL OR cantidad_boletos IN (100, 1000, 10000)")
    op.drop_table("tamanos_rifa")
