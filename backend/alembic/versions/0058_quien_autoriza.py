"""Quién autoriza cada rifa queda escrito en ella. Las que ya tienen las cinco garantías se llenan con la tabla oficial.

Revisión: 0058
Anterior: 0057
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0058"
down_revision: str | None = "0057"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EN_MINUSCULA = {"de", "del", "la", "las", "los", "el", "y"}


def _nombre(texto: str) -> str:
    """«NORTE DE SANTANDER» → «Norte de Santander», como la aplicación."""
    palabras = [
        p.lower() if i and p.lower() in EN_MINUSCULA else p[:1].upper() + p[1:].lower()
        for i, p in enumerate(texto.split())
    ]
    return " ".join(palabras)


def _autoridad(tipo: str, codigos: list[str], municipios: dict[str, str], deptos: dict[str, str]) -> tuple[str, str]:
    bogota = any(c.startswith("11") for c in codigos)
    otros = [c for c in codigos if not c.startswith("11")]
    if tipo == "pais" or not codigos:
        return "coljuegos", "Coljuegos"
    if not otros:
        return "loteria_bogota", "Lotería de Bogotá"
    uno = tipo == "municipio" and len(otros) == 1
    if uno and not bogota:
        return "alcaldia", f"Alcaldía de {_nombre(municipios.get(otros[0], otros[0]))}"
    if len({c[:2] for c in otros}) > 1 or (bogota and not uno):
        return "coljuegos", "Coljuegos"
    return "sociedad_departamental", f"Entidad de juegos de {_nombre(deptos.get(otros[0][:2], otros[0][:2]))}"


def upgrade() -> None:
    op.add_column("rifas", sa.Column("autoridad", sa.String(length=24), nullable=True))
    op.add_column("rifas", sa.Column("autoridad_nombre", sa.String(length=160), nullable=True))
    con = op.get_bind()
    rifas = con.execute(
        sa.text("SELECT id, tipo_lugar FROM rifas WHERE nivel_garantias = 'cinco_garantias' ORDER BY id")
    ).all()
    if rifas:
        lugares: dict[object, list[str]] = {}
        for rifa_id, codigo in con.execute(sa.text("SELECT rifa_id, codigo FROM rifas_lugares ORDER BY codigo")):
            lugares.setdefault(rifa_id, []).append(codigo)
        filas = con.execute(
            sa.text("SELECT codigo, nombre, departamento_codigo, departamento FROM municipios ORDER BY codigo")
        ).all()
        municipios = {f.codigo: f.nombre for f in filas}
        deptos = {f.departamento_codigo: f.departamento for f in filas}
        for rifa_id, tipo in rifas:
            clave, nombre = _autoridad(tipo, lugares.get(rifa_id, []), municipios, deptos)
            con.execute(
                sa.text("UPDATE rifas SET autoridad = :a, autoridad_nombre = :n WHERE id = :i"),
                {"a": clave, "n": nombre, "i": rifa_id},
            )
    op.create_check_constraint(
        op.f("ck_rifas_autoridad_valido"),
        "rifas",
        "autoridad IN ('alcaldia', 'loteria_bogota', 'sociedad_departamental', 'coljuegos')",
    )
    op.create_check_constraint(
        op.f("ck_rifas_autoridad_con_nombre"), "rifas", "(autoridad IS NULL) = (autoridad_nombre IS NULL)"
    )
    op.create_check_constraint(
        op.f("ck_rifas_verificada_sin_autoridad"),
        "rifas",
        "COALESCE(nivel_garantias, '') <> 'verificada' OR autoridad IS NULL",
    )


def downgrade() -> None:
    op.drop_column("rifas", "autoridad_nombre")
    op.drop_column("rifas", "autoridad")
