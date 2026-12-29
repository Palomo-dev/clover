"""Los países y los textos legales quedan en la base al migrar, sin depender de la semilla.

Crear la cuenta de comprador o de rifador anota qué versión se aceptó: sin los textos vigentes, el registro no puede
terminar. La semilla del catálogo sigue agregando las versiones nuevas; esto cubre una base que solo se migró.
Solo datos. Repetirla no duplica ni cambia lo que haya.

Revisión: 0033
Anterior: 0032
"""

import uuid
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0033"
down_revision: str | None = "0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNAS_PAIS = (
    "codigo nombre moneda moneda_simbolo moneda_decimales zona_horaria indicativo autoridad idioma_legal activo"
).split()
COLUMNAS_TEXTO = "clave pais idioma version titulo huella revision".split()


def upgrade() -> None:
    from app.modulos.internacional.servicio import PAISES_BASE
    from app.modulos.internacional.textos import filas_base

    paises = sa.table("paises", *(sa.column(c) for c in COLUMNAS_PAIS))
    textos = sa.table(
        "textos_legales",
        sa.column("id", sa.Uuid()),
        sa.column("contenido", postgresql.JSONB()),
        sa.column("vigente_desde", sa.Date()),
        *(sa.column(c) for c in COLUMNAS_TEXTO),
    )
    for p in PAISES_BASE:
        op.execute(postgresql.insert(paises).values({c: p[c] for c in COLUMNAS_PAIS}).on_conflict_do_nothing())
    for f in filas_base():
        valores = {c: f[c] for c in (*COLUMNAS_TEXTO, "contenido", "vigente_desde")}
        op.execute(postgresql.insert(textos).values(id=uuid.uuid4(), **valores).on_conflict_do_nothing())


def downgrade() -> None:
    """No borra: puede haber personas que ya aceptaron estos textos. La 0031 quita las tablas."""
