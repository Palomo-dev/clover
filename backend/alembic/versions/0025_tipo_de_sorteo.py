"""Tipo de sorteo de la rifa: con lotería o con número aleatorio (`gna`).

- `rifas.tipo_sorteo`: lo que elige el rifador (norma §6.1 y §15.2.8). Reemplaza a `trn_config_sorteo`, que lo guardaba
  mientras el núcleo no lo tenía: se copian sus filas y se quita la tabla, para que haya un solo dato.
- `sorteos`: un sorteo con número aleatorio no tiene lotería y guarda la transacción que trajo el número (§15.2.8 y
  §15.2.12).

Revisión: 0025
Anterior: 0024
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0025"
down_revision: str | None = "0024"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TIPOS = "tipo_sorteo IN ('loteria', 'gna')"


def upgrade() -> None:
    op.add_column(
        "rifas", sa.Column("tipo_sorteo", sa.String(length=16), nullable=False, server_default=sa.text("'loteria'"))
    )
    op.create_check_constraint(op.f("ck_rifas_tipo_sorteo_valido"), "rifas", TIPOS)
    op.execute(
        "UPDATE rifas SET tipo_sorteo = c.tipo_sorteo FROM trn_config_sorteo c "
        "WHERE c.rifa_id = rifas.id AND c.tipo_sorteo <> rifas.tipo_sorteo"
    )
    op.drop_table("trn_config_sorteo")

    op.add_column(
        "sorteos", sa.Column("tipo", sa.String(length=16), nullable=False, server_default=sa.text("'loteria'"))
    )
    op.add_column("sorteos", sa.Column("transaccion", sa.String(length=130), nullable=True))
    op.alter_column("sorteos", "loteria_codigo", existing_type=sa.String(length=32), nullable=True)
    op.create_check_constraint(op.f("ck_sorteos_tipo_valido"), "sorteos", "tipo IN ('loteria', 'gna')")
    op.create_check_constraint(
        op.f("ck_sorteos_loteria_segun_tipo"), "sorteos", "(tipo = 'loteria') = (loteria_codigo IS NOT NULL)"
    )


def downgrade() -> None:
    con = op.get_bind()
    jugados = con.scalar(sa.text("SELECT count(*) FROM sorteos WHERE tipo = 'gna' AND estado = 'confirmado'"))
    if jugados:
        raise RuntimeError(
            f"Hay {jugados} sorteos con número aleatorio ya jugados: el esquema anterior no los puede guardar."
        )
    op.execute("DELETE FROM sorteos WHERE tipo = 'gna'")
    op.drop_constraint(op.f("ck_sorteos_loteria_segun_tipo"), "sorteos", type_="check")
    op.drop_constraint(op.f("ck_sorteos_tipo_valido"), "sorteos", type_="check")
    op.alter_column("sorteos", "loteria_codigo", existing_type=sa.String(length=32), nullable=False)
    op.drop_column("sorteos", "transaccion")
    op.drop_column("sorteos", "tipo")

    op.create_table(
        "trn_config_sorteo",
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("tipo_sorteo", sa.String(length=16), nullable=False),
        sa.Column("actualizado_por", sa.Uuid(), nullable=True),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(TIPOS, name=op.f("ck_trn_config_sorteo_tipo_sorteo_valido")),
        sa.ForeignKeyConstraint(
            ["actualizado_por"], ["usuarios.id"], name=op.f("fk_trn_config_sorteo_actualizado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(["rifa_id"], ["rifas.id"], name=op.f("fk_trn_config_sorteo_rifa_id_rifas")),
        sa.PrimaryKeyConstraint("rifa_id", name=op.f("pk_trn_config_sorteo")),
    )
    op.execute(
        "INSERT INTO trn_config_sorteo (rifa_id, tipo_sorteo, actualizado_en) "
        "SELECT id, tipo_sorteo, actualizada_en FROM rifas WHERE tipo_sorteo = 'gna'"
    )
    op.drop_constraint(op.f("ck_rifas_tipo_sorteo_valido"), "rifas", type_="check")
    op.drop_column("rifas", "tipo_sorteo")
