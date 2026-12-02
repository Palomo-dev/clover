"""coljuegos: prescripcion, codigo de verificacion y plazo de la declaracion

Aditiva sobre `de_entregas`: columnas nuevas (A-17, A-18, A-19 de docs/coljuegos/PLAN.md) y el estado `prescrita` en
la restricción de estados. El `downgrade` deja las entregas prescritas como «identidad_pendiente» antes de quitar
el estado.

Revisión: dinero_entrega_0002
Anterior: 0012
Creada: 2026-12-01 17:20:34.770241
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0002"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


ESTADOS = (
    "'identidad_pendiente', 'identidad_en_revision', 'identidad_rechazada', 'por_coordinar', 'propuesta_rifador', "
    "'propuesta_ganador', 'agendada', 'acta_por_revisar', 'correccion_pedida', 'cerrada', 'anulada'"
)
RESTRICCION = "ck_de_entregas_estado_valido"
# Con la convención de nombres, según el proceso que migra, `op.f` a veces no se respetaba y el nombre salía con el
# prefijo doble. Se usa SQL con el nombre exacto, y se borra también la variante doble si existiera.
DOBLE = "ck_de_entregas_ck_de_entregas_estado_valido"


def _reemplazar_restriccion(estados: str) -> None:
    for nombre in (RESTRICCION, DOBLE):
        op.execute(sa.text(f'ALTER TABLE de_entregas DROP CONSTRAINT IF EXISTS "{nombre}"'))
    op.execute(sa.text(f'ALTER TABLE de_entregas ADD CONSTRAINT "{RESTRICCION}" CHECK (estado IN ({estados}))'))


def upgrade() -> None:
    _reemplazar_restriccion(f"{ESTADOS}, 'prescrita'")
    op.add_column("de_entregas", sa.Column("prescrita_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("de_entregas", sa.Column("codigo_huella", sa.String(length=64), nullable=True))
    op.add_column("de_entregas", sa.Column("codigo_generado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("de_entregas", sa.Column("codigo_vence_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("de_entregas", sa.Column("codigo_validado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("de_entregas", sa.Column("codigo_intentos", sa.SmallInteger(), server_default="0", nullable=False))
    op.add_column("de_entregas", sa.Column("declaracion_vence_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("de_entregas", sa.Column("declaracion_vencida_en", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.execute(sa.text("UPDATE de_entregas SET estado = 'identidad_pendiente' WHERE estado = 'prescrita'"))
    _reemplazar_restriccion(ESTADOS)
    op.drop_column("de_entregas", "declaracion_vencida_en")
    op.drop_column("de_entregas", "declaracion_vence_en")
    op.drop_column("de_entregas", "codigo_intentos")
    op.drop_column("de_entregas", "codigo_validado_en")
    op.drop_column("de_entregas", "codigo_vence_en")
    op.drop_column("de_entregas", "codigo_generado_en")
    op.drop_column("de_entregas", "codigo_huella")
    op.drop_column("de_entregas", "prescrita_en")
