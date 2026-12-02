"""crea tablas del piloto (módulo piloto). Solo agrega tablas `pil_`; no toca datos de nadie.

Revisión: piloto_0001
Anterior: 0009
Creada: 2026-12-01 15:52:29.254998
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "piloto_0001"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = ("piloto",)
depends_on: str | Sequence[str] | None = None

AHORA = sa.text("now()")


def upgrade() -> None:
    op.create_table(
        "pil_invitados",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("correo", sa.String(length=254), nullable=False),
        sa.Column("nota", sa.String(length=160), nullable=True),
        sa.Column("invitado_por", sa.Uuid(), nullable=True),
        sa.Column("invitado_en", sa.DateTime(timezone=True), server_default=AHORA, nullable=False),
        sa.Column("retirado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retirado_por", sa.Uuid(), nullable=True),
        sa.ForeignKeyConstraint(["invitado_por"], ["usuarios.id"], name=op.f("fk_pil_invitados_invitado_por_usuarios")),
        sa.ForeignKeyConstraint(["retirado_por"], ["usuarios.id"], name=op.f("fk_pil_invitados_retirado_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_pil_invitados")),
        sa.UniqueConstraint("correo", name=op.f("uq_pil_invitados_correo")),
    )
    op.create_table(
        "pil_consentimientos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("correo", sa.String(length=254), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=True),
        sa.Column("version", sa.String(length=40), nullable=False),
        sa.Column("canal", sa.String(length=24), nullable=False),
        sa.Column("aceptado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("retirado_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retirado_por", sa.String(length=16), nullable=True),
        sa.CheckConstraint(
            "canal IN ('web_compradores', 'web_rifadores', 'movil_compradores', 'movil_rifadores', 'panel')",
            name=op.f("ck_pil_consentimientos_canal_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_pil_consentimientos_usuario_id_usuarios")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_pil_consentimientos")),
    )
    op.create_index(op.f("ix_pil_consentimientos_correo"), "pil_consentimientos", ["correo"])
    op.create_index(
        "ix_pil_consentimientos_correo_vigente",
        "pil_consentimientos",
        ["correo"],
        postgresql_where=sa.text("retirado_en IS NULL"),
    )
    op.create_table(
        "pil_envios",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clave", sa.String(length=120), nullable=True),
        sa.Column("tipo", sa.String(length=24), nullable=False),
        sa.Column("plantilla", sa.String(length=32), nullable=False),
        sa.Column("destino_huella", sa.String(length=64), nullable=False),
        sa.Column("destino", sa.String(length=254), nullable=True),
        sa.Column("asunto", sa.String(length=160), nullable=True),
        sa.Column("cuerpo", sa.Text(), nullable=True),
        sa.Column("datos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("motivo", sa.String(length=200), nullable=True),
        sa.Column("intentos", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("proximo_intento_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("proveedor_id", sa.String(length=80), nullable=True),
        sa.Column("dia", sa.Date(), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=AHORA, nullable=False),
        sa.Column("enviado_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'enviado', 'omitido', 'fallido')", name=op.f("ck_pil_envios_estado_valido")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_pil_envios")),
        sa.UniqueConstraint("clave", name=op.f("uq_pil_envios_clave")),
    )
    op.create_index(op.f("ix_pil_envios_destino_huella"), "pil_envios", ["destino_huella"])
    op.create_index("ix_pil_envios_dia_estado", "pil_envios", ["dia", "estado"])
    op.create_index(
        "ix_pil_envios_pendientes",
        "pil_envios",
        ["proximo_intento_en"],
        postgresql_where=sa.text("estado = 'pendiente'"),
    )


def downgrade() -> None:
    op.drop_index("ix_pil_envios_pendientes", table_name="pil_envios")
    op.drop_index("ix_pil_envios_dia_estado", table_name="pil_envios")
    op.drop_index(op.f("ix_pil_envios_destino_huella"), table_name="pil_envios")
    op.drop_table("pil_envios")
    op.drop_index("ix_pil_consentimientos_correo_vigente", table_name="pil_consentimientos")
    op.drop_index(op.f("ix_pil_consentimientos_correo"), table_name="pil_consentimientos")
    op.drop_table("pil_consentimientos")
    op.drop_table("pil_invitados")
