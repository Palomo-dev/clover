"""Casos con responsable en el panel y países en la configuración con doble aprobación.

- `asignaciones_panel`: a quién se le pasó cada perfil, rifa o autorización, quién lo hizo y por qué. No se borra: la
  última fila de cada objeto es la que vale.
- `sop_cambios_config.seccion` admite «pais».

Revisión: 0038
Anterior: 0037
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0038"
down_revision: str | None = "0037"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CHECK = "ck_sop_cambios_config_seccion_valido"
ANTES = "seccion IN ('parametro', 'loteria', 'tamano', 'categoria', 'permiso', 'rol_persona')"
DESPUES = "seccion IN ('parametro', 'loteria', 'tamano', 'categoria', 'permiso', 'rol_persona', 'pais')"


def upgrade() -> None:
    op.create_table(
        "asignaciones_panel",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("tipo", sa.String(length=16), nullable=False),
        sa.Column("objeto", sa.String(length=64), nullable=False),
        sa.Column("responsable_id", sa.Uuid(), nullable=False),
        sa.Column("por_id", sa.Uuid(), nullable=False),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=False),
        sa.Column("motivo_detalle", sa.Text(), nullable=False),
        sa.Column("asignada_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "tipo IN ('perfil', 'rifa', 'autorizacion')", name=op.f("ck_asignaciones_panel_tipo_valido")
        ),
        sa.ForeignKeyConstraint(
            ["responsable_id"], ["usuarios.id"], name=op.f("fk_asignaciones_panel_responsable_id_usuarios")
        ),
        sa.ForeignKeyConstraint(["por_id"], ["usuarios.id"], name=op.f("fk_asignaciones_panel_por_id_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asignaciones_panel")),
    )
    op.create_index("ix_asignaciones_panel_objeto", "asignaciones_panel", ["tipo", "objeto", "asignada_en"])
    op.drop_constraint(op.f(CHECK), "sop_cambios_config", type_="check")
    op.create_check_constraint(op.f(CHECK), "sop_cambios_config", DESPUES)


def downgrade() -> None:
    # Lo que ya se cambió en un país queda en la bitácora; aquí no cabe con la regla de antes.
    op.execute("DELETE FROM sop_cambios_config WHERE seccion = 'pais'")
    op.drop_constraint(op.f(CHECK), "sop_cambios_config", type_="check")
    op.create_check_constraint(op.f(CHECK), "sop_cambios_config", ANTES)
    op.drop_table("asignaciones_panel")
