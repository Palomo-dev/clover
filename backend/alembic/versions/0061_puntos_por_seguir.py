"""Descubrir: los rifadores que la persona sigue pasan a tener puntos (el sexto peso).

Si los pesos siguen como nacieron, pasan a 35, 15, 15, 15, 10 y 10. Si el equipo ya los cambió, no se tocan y seguir
empieza en 0: lo encienden ellos desde el panel. En una base nueva no hay parámetros todavía; los pone la semilla.

Revisión: 0061
Anterior: 0060
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0061"
down_revision: str | None = "0060"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SUBIR = """
    UPDATE parametros SET valor = '15'::jsonb, actualizado_en = now()
    WHERE clave IN ('soc_feed_peso_cierra_pronto', 'soc_feed_peso_interesa') AND (
        SELECT count(*) FROM parametros WHERE (clave, valor) IN (
            ('soc_feed_peso_gusto', '35'::jsonb), ('soc_feed_peso_cierra_pronto', '20'::jsonb),
            ('soc_feed_peso_interesa', '20'::jsonb), ('soc_feed_peso_nueva', '15'::jsonb),
            ('soc_feed_peso_variedad', '10'::jsonb))
    ) = 5
"""
AGREGAR = """
    INSERT INTO parametros (clave, valor, unidad, fuente, referencia, descripcion)
    SELECT 'soc_feed_peso_siguiendo', CASE WHEN (
        SELECT count(*) FROM parametros WHERE (clave, valor) IN (
            ('soc_feed_peso_gusto', '35'::jsonb), ('soc_feed_peso_cierra_pronto', '15'::jsonb),
            ('soc_feed_peso_interesa', '15'::jsonb), ('soc_feed_peso_nueva', '15'::jsonb),
            ('soc_feed_peso_variedad', '10'::jsonb))
    ) = 5 THEN '10'::jsonb ELSE '0'::jsonb END,
           unidad, fuente, referencia, 'Descubrir: puntos si la persona sigue al rifador.'
    FROM parametros WHERE clave = 'soc_feed_peso_variedad'
    ON CONFLICT DO NOTHING
"""
BAJAR = """
    UPDATE parametros SET valor = '20'::jsonb, actualizado_en = now()
    WHERE clave IN ('soc_feed_peso_cierra_pronto', 'soc_feed_peso_interesa')
    AND (SELECT valor FROM parametros WHERE clave = 'soc_feed_peso_siguiendo') = '10'::jsonb AND (
        SELECT count(*) FROM parametros WHERE (clave, valor) IN (
            ('soc_feed_peso_gusto', '35'::jsonb), ('soc_feed_peso_cierra_pronto', '15'::jsonb),
            ('soc_feed_peso_interesa', '15'::jsonb), ('soc_feed_peso_nueva', '15'::jsonb),
            ('soc_feed_peso_variedad', '10'::jsonb))
    ) = 5
"""


def upgrade() -> None:
    op.execute(SUBIR)
    op.execute(AGREGAR)


def downgrade() -> None:
    op.execute(BAJAR)
    op.execute("DELETE FROM parametros WHERE clave = 'soc_feed_peso_siguiendo'")
