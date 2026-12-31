"""Dos loterías más: Tolima, los lunes, y Huila, los martes (pedidas el 30/12/2026).

Clover lee solo la página oficial de las dos; la segunda fuente espera el permiso por escrito, como en las demás.

- Tolima: cuando el lunes es festivo juega el siguiente día hábil.
- Huila: cuando el martes es festivo juega el día ANTERIOR (su calendario de 2027: el sorteo del martes 20 de julio es
  el lunes 19). Esa regla no existe en Clover, así que queda «no se sabe» y lo resuelve una persona.

En una base nueva ya vienen de la revisión 0001: por eso nada se repite.

Revisión: 0074
Anterior: 0073
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0074"
down_revision: str | None = "0073"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NUEVAS = (  # código, nombre, día (lunes = 0), hora, si es festivo
    ("tolima", "Lotería del Tolima", 0, "22:30", "siguiente_habil"),
    ("huila", "Lotería del Huila", 1, "23:00", "sin_regla"),
)


def upgrade() -> None:
    con = op.get_bind()
    for codigo, nombre, dia, hora, festivo in NUEVAS:
        con.execute(
            sa.text(
                "INSERT INTO loterias (codigo, nombre, dia_semana, hora_sorteo, habilitada, regla_festivo) "
                "VALUES (:c, :n, :d, CAST(:h AS time), true, :f) "
                "ON CONFLICT (codigo) DO UPDATE SET regla_festivo = EXCLUDED.regla_festivo"
            ),
            {"c": codigo, "n": nombre, "d": dia, "h": hora, "f": festivo},
        )
        con.execute(
            sa.text(
                "INSERT INTO fuentes_loteria (loteria_codigo, fuente, habilitada) VALUES (:c, 1, true), (:c, 2, false) "
                "ON CONFLICT (loteria_codigo, fuente) DO UPDATE SET habilitada = EXCLUDED.habilitada"
            ),
            {"c": codigo},
        )


def downgrade() -> None:
    con = op.get_bind()
    codigos = {"c": [n[0] for n in NUEVAS]}
    if con.scalar(sa.text("SELECT count(*) FROM rifas WHERE loteria_codigo = ANY(:c)"), codigos):
        raise RuntimeError("Hay rifas que juegan con la Lotería del Tolima o la del Huila. No se baja.")
    for tabla, columna in (
        ("lecturas_resultado", "loteria_codigo"),
        ("fuentes_loteria", "loteria_codigo"),
        ("loterias", "codigo"),
    ):
        con.execute(sa.text(f"DELETE FROM {tabla} WHERE {columna} = ANY(:c)"), codigos)  # noqa: S608 (nombres fijos)
