"""El premio mínimo de las rifas «Verificada por Clover» baja de 40 % a 30 % (decisión del usuario, 24/12/2026).

Es la regla de arranque para que más rifadores se animen; se piensa volver a 40 % más adelante, desde el panel.
Las rifas autorizadas siguen en 40 % (`premio_minimo_pb`): lo exige el art. 2.7.3.12 del Decreto 1068 de 2015,
modificado por el art. 11 del Decreto 1486 de 2024.

Solo cambia el valor si nadie lo ha tocado: un ajuste aprobado en el panel se respeta. El motivo de devolución deja
de decir un porcentaje fijo, porque ahora depende del nivel de la rifa. Solo datos.

Revisión: 0018
Anterior: 0017
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0018"
down_revision: str | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

VIEJO = "El premio vale menos del 40 % del total emitido"
NUEVO = "El premio vale menos del mínimo exigido sobre el total emitido"


def upgrade() -> None:
    op.execute(
        "UPDATE parametros SET valor = '3000'::jsonb, "
        "referencia = 'Decisión del usuario, 24/12/2026: 30 % para arrancar; se piensa volver a 40 %' "
        "WHERE clave = 'verificada_premio_minimo_pb' AND valor = '4000'::jsonb"
    )
    op.execute(f"UPDATE motivos SET texto = '{NUEVO}' WHERE codigo = 'premio_menor_40' AND texto = '{VIEJO}'")


def downgrade() -> None:
    op.execute(
        "UPDATE parametros SET valor = '4000'::jsonb "
        "WHERE clave = 'verificada_premio_minimo_pb' AND valor = '3000'::jsonb"
    )
    op.execute(f"UPDATE motivos SET texto = '{VIEJO}' WHERE codigo = 'premio_menor_40' AND texto = '{NUEVO}'")
