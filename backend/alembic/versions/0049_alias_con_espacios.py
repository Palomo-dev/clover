"""El alias se escribe como un nombre: con espacios, mayúsculas y tildes («Valeria Peñalosa»).

La base solo cuida el largo; qué letras sirven lo dice `social_contenido.relaciones`. Sigue siendo único sin mirar
mayúsculas (`uq_soc_perfiles_alias`).

Revisión: 0049
Anterior: 0048
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0049"
down_revision: str | None = "0048"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NOMBRE = "ck_soc_perfiles_alias_formato"


def upgrade() -> None:
    op.drop_constraint(op.f(NOMBRE), "soc_perfiles", type_="check")
    op.create_check_constraint(
        op.f(NOMBRE), "soc_perfiles", "char_length(alias) BETWEEN 3 AND 20 AND alias = btrim(alias)"
    )


def downgrade() -> None:
    # Los alias que ya no caben en la regla de antes vuelven al automático de su cuenta.
    op.execute(
        "UPDATE soc_perfiles p SET alias = 'comprador.' || lower(right(u.codigo, 9)) FROM usuarios u "
        "WHERE u.id = p.usuario_id AND p.alias !~ '^[a-z0-9._]{3,20}$'"
    )
    op.drop_constraint(op.f(NOMBRE), "soc_perfiles", type_="check")
    op.create_check_constraint(op.f(NOMBRE), "soc_perfiles", "alias ~ '^[a-z0-9._]{3,20}$'")
