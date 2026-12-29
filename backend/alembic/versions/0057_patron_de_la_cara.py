"""El patrón cifrado de la cara de un rifador, para notar si ya está en otro perfil. Se borra con sus fotos.

Revisión: 0057
Anterior: 0056
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0057"
down_revision: str | None = "0056"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "ide_patrones_rostro"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("verificacion_id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("modelo", sa.String(length=32), nullable=False),
        sa.Column("clave_id", sa.String(length=16), nullable=False),
        sa.Column("nonce", sa.LargeBinary(), nullable=False),
        sa.Column("cifrado", sa.LargeBinary(), nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["verificacion_id"],
            ["verificaciones_identidad.id"],
            name=op.f("fk_ide_patrones_rostro_verificacion_id_verificaciones_identidad"),
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_ide_patrones_rostro_usuario_id_usuarios")
        ),
        sa.PrimaryKeyConstraint("verificacion_id", name=op.f("pk_ide_patrones_rostro")),
    )
    op.create_index(op.f("ix_ide_patrones_rostro_usuario_id"), T, ["usuario_id"])
    op.create_index(op.f("ix_ide_patrones_rostro_clave_id"), T, ["clave_id"])


def downgrade() -> None:
    op.drop_table(T)
