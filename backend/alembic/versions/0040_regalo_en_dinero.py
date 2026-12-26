"""El regalo en dinero queda encendido (decisión del usuario, 26/12/2026).

Lo pasa el rifador, directo a quien gana, y sube el comprobante: Clover no recibe ni guarda esa plata. Se apaga o se
enciende desde el panel con dos personas. Solo cambia el valor si nadie lo ha tocado: un ajuste aprobado se respeta.
Solo datos.

Revisión: 0040
Anterior: 0039
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0040"
down_revision: str | None = "0039"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CLAVE = "regalos_dinero_activo"
ANTES = (
    "Si se puede regalar dinero. Apagado hasta que el abogado lo confirme por escrito.",
    "Por confirmar con el abogado; encenderlo lo aprueban dos personas",
)
AHORA = (
    "Si se puede regalar dinero. Lo pasa el rifador, directo a quien gana: Clover no lo recibe ni lo guarda.",
    "Decisión del usuario, 26/12/2026; apagarlo o encenderlo lo aprueban dos personas",
)


def _cambiar(valor: str, nuevos: tuple[str, str], referencia_vieja: str) -> None:
    op.get_bind().execute(
        sa.text(
            "UPDATE parametros SET valor = CAST(:valor AS jsonb), descripcion = :descripcion, referencia = :referencia "
            "WHERE clave = :clave AND referencia = :vieja"
        ),
        {
            "valor": valor,
            "descripcion": nuevos[0],
            "referencia": nuevos[1],
            "clave": CLAVE,
            "vieja": referencia_vieja,
        },
    )


def upgrade() -> None:
    _cambiar("true", AHORA, ANTES[1])


def downgrade() -> None:
    _cambiar("false", ANTES, AHORA[1])
