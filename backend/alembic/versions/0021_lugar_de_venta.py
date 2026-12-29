"""Dónde se vende cada rifa: municipios, departamentos o todo el país (decisión del usuario, 24/12/2026).

- `rifas.tipo_lugar` (`municipio`, `departamento` o `pais`), `rifas.pais` (`CO`) y `rifas.lugar_fuente`.
- `rifas_lugares`: los códigos DANE donde se vende (2 cifras el departamento, 5 el municipio). Vacía en todo el país.

Reemplaza a `soc_territorios_rifa` (solo filtraba Descubrir, por departamento): sus filas pasan aquí y la tabla se
borra, para que haya una sola verdad. Las rifas sin fila quedan en todo el país, como hasta hoy.

Bajar: devuelve la tabla anterior. Como no sabía de municipios, una rifa municipal queda con su departamento.

Revisión: 0021
Anterior: 0020
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0021"
down_revision: str | None = "0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("rifas", sa.Column("pais", sa.String(length=2), nullable=False, server_default="CO"))
    op.add_column("rifas", sa.Column("tipo_lugar", sa.String(length=12), nullable=False, server_default="pais"))
    op.add_column("rifas", sa.Column("lugar_fuente", sa.String(length=120), nullable=True))
    op.create_check_constraint(
        op.f("ck_rifas_tipo_lugar_valido"), "rifas", "tipo_lugar IN ('municipio', 'departamento', 'pais')"
    )
    op.create_table(
        "rifas_lugares",
        sa.Column("rifa_id", sa.Uuid(), sa.ForeignKey("rifas.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("codigo", sa.String(length=5), primary_key=True),
        sa.CheckConstraint("codigo ~ '^[0-9]{2}([0-9]{3})?$'", name=op.f("ck_rifas_lugares_codigo_dane")),
    )
    op.create_index("ix_rifas_lugares_codigo", "rifas_lugares", ["codigo"])
    con = op.get_bind()
    if con.scalar(sa.text("SELECT to_regclass('soc_territorios_rifa')")) is not None:
        op.execute(
            "INSERT INTO rifas_lugares (rifa_id, codigo) "
            "SELECT DISTINCT t.rifa_id, d FROM soc_territorios_rifa t, unnest(t.departamentos) d "
            "WHERE t.alcance = 'departamental'"
        )
        op.execute(
            "UPDATE rifas r SET lugar_fuente = t.fuente, "
            "tipo_lugar = CASE WHEN t.alcance = 'departamental' THEN 'departamento' ELSE 'pais' END "
            "FROM soc_territorios_rifa t WHERE t.rifa_id = r.id"
        )
        op.drop_table("soc_territorios_rifa")


def downgrade() -> None:
    op.create_table(
        "soc_territorios_rifa",
        sa.Column("rifa_id", sa.Uuid(), nullable=False),
        sa.Column("alcance", sa.String(length=16), nullable=False),
        sa.Column("departamentos", postgresql.ARRAY(sa.String(length=2)), nullable=False),
        sa.Column("fuente", sa.String(length=120), nullable=False),
        sa.Column("actualizado_por", sa.Uuid(), nullable=True),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "alcance = 'nacional' OR cardinality(departamentos) > 0",
            name=op.f("ck_soc_territorios_rifa_departamental_con_departamentos"),
        ),
        sa.CheckConstraint(
            "alcance IN ('nacional', 'departamental')", name=op.f("ck_soc_territorios_rifa_alcance_valido")
        ),
        sa.ForeignKeyConstraint(
            ["actualizado_por"], ["usuarios.id"], name=op.f("fk_soc_territorios_rifa_actualizado_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["rifa_id"], ["rifas.id"], name=op.f("fk_soc_territorios_rifa_rifa_id_rifas"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("rifa_id", name=op.f("pk_soc_territorios_rifa")),
    )
    op.execute(
        "INSERT INTO soc_territorios_rifa (rifa_id, alcance, departamentos, fuente) "
        "SELECT r.id, 'departamental', array_agg(DISTINCT left(l.codigo, 2)), "
        "COALESCE(r.lugar_fuente, 'Lugar de venta de la rifa') "
        "FROM rifas r JOIN rifas_lugares l ON l.rifa_id = r.id WHERE r.tipo_lugar <> 'pais' GROUP BY r.id"
    )
    op.drop_index("ix_rifas_lugares_codigo", table_name="rifas_lugares")
    op.drop_table("rifas_lugares")
    op.drop_constraint(op.f("ck_rifas_tipo_lugar_valido"), "rifas", type_="check")
    for columna in ("lugar_fuente", "tipo_lugar", "pais"):
        op.drop_column("rifas", columna)
