"""El registro se abre a todos (decisión del usuario, 30/12/2026): el tope de 90 correos al día era del ensayo cerrado.

Amazon SES ya deja mandar 50.000 al día. Solo cambia el valor si nadie lo ha tocado en el panel. Solo datos.

Revisión: 0071
Anterior: 0070
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0071"
down_revision: str | None = "0070"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "UPDATE parametros SET valor = '45000'::jsonb, "
        "referencia = 'Amazon SES deja mandar 50.000 correos al día; se guarda un margen' "
        "WHERE clave = 'piloto_tope_correos_dia' AND valor = '90'::jsonb"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE parametros SET valor = '90'::jsonb "
        "WHERE clave = 'piloto_tope_correos_dia' AND valor = '45000'::jsonb"
    )
