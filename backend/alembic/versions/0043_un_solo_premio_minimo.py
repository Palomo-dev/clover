"""Un solo premio mínimo para todas las rifas (decisión del usuario, 26/12/2026).

Había dos: `premio_minimo_pb` (rifas autorizadas, 40 %) y `verificada_premio_minimo_pb` (verificadas por Clover, 30 %).
Queda `premio_minimo_pb`, con el valor que ya regía para las rifas de Clover, y se cambia desde el panel.

Las rifas ya enviadas conservan sus parámetros congelados. El texto legal que decía los dos mínimos se vuelve a sembrar
solo donde nadie lo ha aceptado: lo aceptado no se edita.

Revisión: 0043
Anterior: 0042
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0043"
down_revision: str | None = "0042"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

REFERENCIA = "Decisión del usuario, 26/12/2026: un solo mínimo para todas las rifas"


def upgrade() -> None:
    op.execute(
        "UPDATE parametros SET fuente = 'supuesto', "
        f"referencia = '{REFERENCIA}', "
        "descripcion = 'El premio debe valer al menos este porcentaje del total emitido.', "
        "valor = COALESCE((SELECT v.valor FROM parametros v WHERE v.clave = 'verificada_premio_minimo_pb'), "
        "'3000'::jsonb) "
        "WHERE clave = 'premio_minimo_pb'"
    )
    op.execute("DELETE FROM parametros WHERE clave = 'verificada_premio_minimo_pb'")
    op.execute(
        "DELETE FROM textos_legales t WHERE t.clave = 'terminos-rifadores' AND t.version = '2026-12-26' "
        "AND NOT EXISTS (SELECT 1 FROM aceptaciones_legales a WHERE a.texto_id = t.id)"
    )


def downgrade() -> None:
    op.execute(
        "INSERT INTO parametros (clave, valor, unidad, fuente, referencia, descripcion) "
        "SELECT 'verificada_premio_minimo_pb', valor, unidad, 'supuesto', referencia, "
        "'Rifas verificadas por Clover: el premio vale al menos este porcentaje del total emitido.' "
        "FROM parametros WHERE clave = 'premio_minimo_pb'"
    )
    op.execute("UPDATE parametros SET valor = '4000'::jsonb, fuente = 'ley' WHERE clave = 'premio_minimo_pb'")
