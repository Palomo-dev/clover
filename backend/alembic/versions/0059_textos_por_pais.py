"""Cargar los textos legales de otro país: quién lo cargó, quién lo revisó y si ya se publicó.

Los que ya están siguen publicados. Uno cargado por el equipo no se publica sin la revisión de otra persona.

Revisión: 0059
Anterior: 0058
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0059"
down_revision: str | None = "0058"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "textos_legales"


def upgrade() -> None:
    op.add_column(T, sa.Column("publicado", sa.Boolean(), server_default="true", nullable=False))
    op.add_column(T, sa.Column("cargado_por", sa.Uuid(), nullable=True))
    op.add_column(T, sa.Column("revisado_por", sa.Uuid(), nullable=True))
    op.add_column(T, sa.Column("revisado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column(T, sa.Column("abogado", sa.String(length=120), nullable=True))
    op.add_column(T, sa.Column("tarjeta_profesional", sa.String(length=40), nullable=True))
    for c in ("cargado_por", "revisado_por"):
        op.create_foreign_key(op.f(f"fk_{T}_{c}_usuarios"), T, "usuarios", [c], ["id"])
    op.create_check_constraint(
        op.f(f"ck_{T}_publicado_con_revision"),
        T,
        "cargado_por IS NULL OR NOT publicado OR (revisado_por IS NOT NULL AND abogado IS NOT NULL)",
    )
    op.create_check_constraint(op.f(f"ck_{T}_revisa_otra_persona"), T, "revisado_por <> cargado_por")


def downgrade() -> None:
    # Lo que no se publicó no lo ha visto ni aceptado nadie.
    op.execute(f"DELETE FROM {T} WHERE NOT publicado")
    op.drop_constraint(op.f(f"ck_{T}_revisa_otra_persona"), T, type_="check")
    op.drop_constraint(op.f(f"ck_{T}_publicado_con_revision"), T, type_="check")
    for c in ("revisado_por", "cargado_por"):
        op.drop_constraint(op.f(f"fk_{T}_{c}_usuarios"), T, type_="foreignkey")
    for c in ("tarjeta_profesional", "abogado", "revisado_en", "revisado_por", "cargado_por", "publicado"):
        op.drop_column(T, c)
