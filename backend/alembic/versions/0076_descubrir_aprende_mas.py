"""Descubrir aprende cómo se ve lo que le gusta a cada persona, y el revisor compara un video con los de otros rifadores.

- `soc_video_contenido.vector` y `vector_cuadros`: el video en números (el promedio y cada foto), un byte por número.
- `soc_gustos_persona.parecido`: por categoría, el promedio de lo que le gustó. Se borra con «Borrar lo aprendido».
- Dos señales nuevas: abrir una rifa y apartar números.

Revisión: 0076
Anterior: 0075
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0076"
down_revision: str | None = "0075"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NOMBRE = "ck_soc_gustos_senales_tipo_valido"
ANTES = "'vista', 'guardado', 'compartido', 'pregunta', 'compra', 'descarte'"


def _tipos(cuales: str) -> None:
    op.execute(f"ALTER TABLE soc_gustos_senales DROP CONSTRAINT {NOMBRE}")
    op.execute(f"ALTER TABLE soc_gustos_senales ADD CONSTRAINT {NOMBRE} CHECK (tipo IN ({cuales}))")


def upgrade() -> None:
    op.add_column("soc_video_contenido", sa.Column("vector", sa.LargeBinary(), nullable=True))
    op.add_column("soc_video_contenido", sa.Column("vector_cuadros", sa.LargeBinary(), nullable=True))
    op.add_column(
        "soc_gustos_persona",
        sa.Column("parecido", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'")),
    )
    _tipos(f"{ANTES}, 'rifa', 'reserva'")


def downgrade() -> None:
    op.execute("DELETE FROM soc_gustos_senales WHERE tipo IN ('rifa', 'reserva')")
    _tipos(ANTES)
    op.drop_column("soc_gustos_persona", "parecido")
    op.drop_column("soc_video_contenido", "vector_cuadros")
    op.drop_column("soc_video_contenido", "vector")
