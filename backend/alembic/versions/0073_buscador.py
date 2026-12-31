"""Buscar rifas y rifadores mientras se escribe, sin tildes y con una letra mal (aprobado el 30/12/2026).

- `pg_trgm`: la extensión de PostgreSQL que indexa pedazos de palabra. Amazon RDS la trae.
- `clover_sencillo(texto)`: minúsculas, sin tildes ni signos y con un espacio adelante, para saber dónde empieza cada
  palabra. Hace lo mismo que `app.modulos.rifas.busqueda.sencillo`.
- Columnas `…_buscar` que llena la base sola, cada una con su índice.

Revisión: 0073
Anterior: 0072
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0073"
down_revision: str | None = "0072"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CON_TILDE = "áàâäãåéèêëíìîïóòôöõúùûüñçýÿÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇÝ"
SIN_TILDE = "aaaaaaeeeeiiiiooooouuuuncyyaaaaaaeeeeiiiiooooouuuuncy"
COLUMNAS = (  # tabla, de dónde sale, columna nueva, índice
    ("rifas", "nombre_premio", "nombre_buscar", "ix_rifas_buscar"),
    ("premios_rifa", "nombre", "nombre_buscar", "ix_premios_rifa_buscar"),
    ("perfiles_rifador", "nombre_titular", "titular_buscar", "ix_perfiles_rifador_buscar"),
    ("perfiles_rifador", "ciudad", "ciudad_buscar", "ix_perfiles_rifador_buscar_ciudad"),
    ("soc_perfiles", "alias", "alias_buscar", "ix_soc_perfiles_buscar"),
)


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute(
        f"""
        CREATE OR REPLACE FUNCTION clover_sencillo(texto text) RETURNS text
        LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
            SELECT ' ' || btrim(
                regexp_replace(lower(translate(texto, '{CON_TILDE}', '{SIN_TILDE}')), '[^a-z0-9]+', ' ', 'g')
            )
        $$
        """
    )
    for tabla, origen, columna, indice in COLUMNAS:
        op.execute(
            f"ALTER TABLE {tabla} ADD COLUMN {columna} text GENERATED ALWAYS AS (clover_sencillo({origen})) STORED"
        )
        op.execute(f"CREATE INDEX {indice} ON {tabla} USING gin ({columna} gin_trgm_ops)")


def downgrade() -> None:
    for tabla, _, columna, _ in COLUMNAS:
        op.drop_column(tabla, columna)  # con su índice
    op.execute("DROP FUNCTION IF EXISTS clover_sencillo(text)")
    # La extensión se queda: otra cosa de esa base puede usarla y vacía no pesa.
