"""Reglas de venta y plazos decididas por el usuario el 23 y el 24/12/2026. Solo datos.

- Boletos por compra: de 10 a 100 (`max_numeros_por_compra`), si nadie lo había cambiado.
- Cierre de ventas: el día hábil anterior al sorteo a las 23:00. Los parámetros `cierre_ventas_regla` y
  `cierre_ventas_hora` reemplazan a `cierre_ventas_horas_antes`, que se borra. Las rifas ya publicadas conservan su
  hora de cierre; a las que no se han publicado se les recalcula.
- Plazo para reclamar el premio: de 30 días a un año (`plazo_reclamo_premio_dias`, y `plazo_reclamo_premio_meses`).

Los parámetros nuevos y la categoría «Vivienda» los agrega la siembra del catálogo, que corre después de migrar.

Bajar: vuelve a los valores anteriores y recalcula el cierre de las no publicadas, 3 horas antes del sorteo.

Revisión: 0019
Anterior: 0018
"""

from collections.abc import Sequence
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

import sqlalchemy as sa

from alembic import op
from app.modulos.catalogo.festivos import entre

revision: str = "0019"
down_revision: str | None = "0018"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BOGOTA = ZoneInfo("America/Bogota")
NUEVOS = (
    "cierre_ventas_regla",
    "cierre_ventas_hora",
    "compra_minima_tope_pesos",
    "compra_minima_tope_boletos",
    "plazo_entrega_vivienda_dias",
    "plazo_reclamo_premio_meses",
)
SIN_PUBLICAR = "publicada_en IS NULL AND fecha_sorteo IS NOT NULL AND estado NOT IN ('cancelada', 'rechazada')"


def _cierre_habil_anterior(sorteo_en: datetime, de_tabla: set) -> datetime:  # type: ignore[type-arg]
    sorteo = sorteo_en.astimezone(BOGOTA).date()
    libres = entre(sorteo - timedelta(days=15), sorteo) | de_tabla
    dia = sorteo - timedelta(days=1)
    while dia.weekday() >= 5 or dia in libres:
        dia -= timedelta(days=1)
    return datetime.combine(dia, time(23, 0), tzinfo=BOGOTA)


def upgrade() -> None:
    con = op.get_bind()
    con.execute(sa.text("DELETE FROM parametros WHERE clave = 'cierre_ventas_horas_antes'"))
    con.execute(
        sa.text(
            "UPDATE parametros SET valor = '100'::jsonb, "
            "referencia = 'Decisión del usuario, 24/12/2026 (antes 10, pantalla C4)' "
            "WHERE clave = 'max_numeros_por_compra' AND valor = '10'::jsonb"
        )
    )
    con.execute(
        sa.text(
            "UPDATE parametros SET valor = '365'::jsonb, fuente = 'ley', "
            "referencia = 'Requerimientos técnicos Coljuegos 2025, 3.3.4 (p. 37): un año para reclamar', "
            "descripcion = 'El mismo plazo de reclamo en días. Manda `plazo_reclamo_premio_meses`.' "
            "WHERE clave = 'plazo_reclamo_premio_dias' AND valor = '30'::jsonb"
        )
    )
    con.execute(
        sa.text(
            "UPDATE parametros SET descripcion = 'Plazo para entregar el premio desde que el ganador lo reclama.' "
            "WHERE clave = 'plazo_entrega_dias'"
        )
    )
    de_tabla = set(con.scalars(sa.text("SELECT fecha FROM festivos")))
    for rifa_id, sorteo_en in con.execute(sa.text(f"SELECT id, fecha_sorteo FROM rifas WHERE {SIN_PUBLICAR}")).all():
        con.execute(
            sa.text("UPDATE rifas SET cierre_ventas_en = :c WHERE id = :r"),
            {"c": _cierre_habil_anterior(sorteo_en, de_tabla), "r": rifa_id},
        )


def downgrade() -> None:
    con = op.get_bind()
    con.execute(
        sa.text("DELETE FROM parametros WHERE clave = ANY(:claves)"),
        {"claves": list(NUEVOS)},
    )
    con.execute(
        sa.text(
            "INSERT INTO parametros (clave, valor, unidad, fuente, referencia, descripcion) VALUES "
            "('cierre_ventas_horas_antes', '3'::jsonb, 'horas', 'supuesto', 'panel/COMUN.md §11.4', "
            "'Las ventas cierran 3 horas antes del sorteo.') ON CONFLICT DO NOTHING"
        )
    )
    con.execute(
        sa.text(
            "UPDATE parametros SET valor = '10'::jsonb, referencia = 'Pantalla C4' "
            "WHERE clave = 'max_numeros_por_compra' AND valor = '100'::jsonb"
        )
    )
    con.execute(
        sa.text(
            "UPDATE parametros SET valor = '30'::jsonb, fuente = 'supuesto', "
            "referencia = 'Notas de compradores (propuesta)', "
            "descripcion = 'Plazo para que el ganador reclame el premio desde el sorteo.' "
            "WHERE clave = 'plazo_reclamo_premio_dias' AND valor = '365'::jsonb"
        )
    )
    con.execute(sa.text(f"UPDATE rifas SET cierre_ventas_en = fecha_sorteo - interval '3 hours' WHERE {SIN_PUBLICAR}"))
