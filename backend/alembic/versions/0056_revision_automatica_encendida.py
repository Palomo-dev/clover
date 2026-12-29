"""La revisión automática nace encendida (decisión del usuario, 28/12/2026).

Solo cambia las áreas que seguían como nacieron, en observación. La que alguien del equipo ya apagó o cambió desde el
panel se queda como la dejó.

Encendida no quiere decir que apruebe todo: lo dudoso lo ve una persona, una rifa siempre la aprueba una persona, y sin
proveedor de análisis real nada pasa solo.

Revisión: 0056
Anterior: dinero_entrega_0012
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0056"
down_revision: str | None = "dinero_entrega_0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SIN_TOCAR = (
    "clave IN ('rev_identidad_modo', 'rev_papeles_modo', 'rev_videos_modo', 'rev_rifas_modo', 'rev_fotos_modo') "
    "AND NOT EXISTS (SELECT 1 FROM rev_cambios_area c WHERE parametros.clave = 'rev_' || c.area || '_modo')"
)


def upgrade() -> None:
    op.execute(
        f"UPDATE parametros SET valor = '\"encendida\"'::jsonb WHERE valor = '\"observacion\"'::jsonb AND {SIN_TOCAR}"
    )


def downgrade() -> None:
    op.execute(
        f"UPDATE parametros SET valor = '\"observacion\"'::jsonb WHERE valor = '\"encendida\"'::jsonb AND {SIN_TOCAR}"
    )
