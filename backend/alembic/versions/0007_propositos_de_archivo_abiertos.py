"""Los propósitos de archivo dejan de ser una lista cerrada en la base: los módulos registran los suyos.

La lista válida vive en código (`archivos.tipos.LIMITES_POR_PROPOSITO` + `registrar_proposito`), que es quien
valida al subir. La base solo exige un código con formato (minúsculas, números y guion bajo).

Revisión: 0007
Anterior: 0006
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NUCLEO = (
    "'foto_premio', 'video_premio', 'evidencia', 'poliza', 'certificado_camara', 'certificacion_bancaria', "
    "'identidad', 'foto_perfil', 'evidencia_resultado'"
)


def upgrade() -> None:
    op.drop_constraint(op.f("ck_archivos_proposito_valido"), "archivos", type_="check")
    op.create_check_constraint(op.f("ck_archivos_proposito_formato"), "archivos", "proposito ~ '^[a-z][a-z0-9_]{2,31}$'")


def downgrade() -> None:
    op.drop_constraint(op.f("ck_archivos_proposito_formato"), "archivos", type_="check")
    op.create_check_constraint(op.f("ck_archivos_proposito_valido"), "archivos", f"proposito IN ({NUCLEO})")
