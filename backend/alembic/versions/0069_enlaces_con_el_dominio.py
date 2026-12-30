"""Los enlaces públicos del sorteo y del verificador pasan al dominio propio: goclover.app.

Solo cambia el que sigue como nació; si el equipo ya puso otro, no se toca. En una base nueva los pone la semilla.

Revisión: 0069
Anterior: 0068
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0069"
down_revision: str | None = "0068"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ENLACES = (
    ("sorteo_pagina_publica_url", "https://sorteos.clover.co/{rifa}", "https://goclover.app/sorteos/{rifa}"),
    (
        "verificador_url",
        "https://clover.co/verificador/{codigo}?h={huella}",
        "https://goclover.app/verificador/{codigo}?h={huella}",
    ),
)


def _cambiar(clave: str, de: str, a: str) -> None:
    op.get_bind().execute(
        sa.text(
            "UPDATE parametros SET valor = to_jsonb(CAST(:a AS text)), actualizado_en = now() "
            "WHERE clave = :clave AND valor = to_jsonb(CAST(:de AS text))"
        ),
        {"clave": clave, "de": de, "a": a},
    )


def upgrade() -> None:
    for clave, viejo, nuevo in ENLACES:
        _cambiar(clave, viejo, nuevo)


def downgrade() -> None:
    for clave, viejo, nuevo in ENLACES:
        _cambiar(clave, nuevo, viejo)
