"""Centro de avisos: lo que cada persona ve en la app y por dónde más le salió.

- `avisos`: uno por persona y por hecho (`clave` única: el mismo hecho no avisa dos veces).
- `avisos_envios`: correo, celular y SMS de cada aviso, con reintentos. El contenido se borra al terminar.
- `avisos_difusiones`: avisos para mucha gente, que un trabajo reparte por tandas.
- `avisos_rebotes`: correos que rebotan o se quejan (solo su huella). `avisos_sns`: mensajes de Amazon ya atendidos.

Revisión: 0028
Anterior: 0027
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0028"
down_revision: str | None = "0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "avisos_difusiones",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clave", sa.String(length=160), nullable=False),
        sa.Column("tipo", sa.String(length=32), nullable=False),
        sa.Column("datos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("cursor", sa.Uuid(), nullable=True),
        sa.Column("avisados", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("creada_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("terminada_en", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_avisos_difusiones")),
        sa.UniqueConstraint("clave", name=op.f("uq_avisos_difusiones_clave")),
    )
    op.create_index(
        "ix_avisos_difusiones_abiertas",
        "avisos_difusiones",
        ["creada_en"],
        unique=False,
        postgresql_where=sa.text("terminada_en IS NULL"),
    )
    op.create_table(
        "avisos_rebotes",
        sa.Column("destino_huella", sa.String(length=64), nullable=False),
        sa.Column("motivo", sa.String(length=16), nullable=False),
        sa.Column("detalle", sa.String(length=120), nullable=True),
        sa.Column("veces", sa.SmallInteger(), nullable=False),
        sa.Column("ultimo_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("bloqueada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("motivo IN ('rebote', 'queja')", name=op.f("ck_avisos_rebotes_motivo_valido")),
        sa.PrimaryKeyConstraint("destino_huella", name=op.f("pk_avisos_rebotes")),
    )
    op.create_table(
        "avisos_sns",
        sa.Column("mensaje_id", sa.String(length=64), nullable=False),
        sa.Column("tipo", sa.String(length=32), nullable=False),
        sa.Column("recibido_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("mensaje_id", name=op.f("pk_avisos_sns")),
    )
    op.create_table(
        "avisos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("app", sa.String(length=16), nullable=False),
        sa.Column("tipo", sa.String(length=32), nullable=False),
        sa.Column("clave", sa.String(length=160), nullable=False),
        sa.Column("grupo", sa.String(length=120), nullable=True),
        sa.Column("titulo", sa.String(length=160), nullable=False),
        sa.Column("detalle", sa.Text(), nullable=False),
        sa.Column("enlace", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("leido_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("app IN ('compradores', 'rifadores', 'ambas')", name=op.f("ck_avisos_app_valido")),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_avisos_usuario_id_usuarios"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_avisos")),
        sa.UniqueConstraint("usuario_id", "clave", name="uq_avisos_usuario_clave"),
    )
    op.create_index("ix_avisos_lista", "avisos", ["usuario_id", "creado_en"], unique=False)
    op.create_index(
        "ix_avisos_no_leidos",
        "avisos",
        ["usuario_id", "grupo"],
        unique=False,
        postgresql_where=sa.text("leido_en IS NULL"),
    )
    op.create_table(
        "avisos_envios",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("aviso_id", sa.Uuid(), nullable=False),
        sa.Column("canal", sa.String(length=8), nullable=False),
        sa.Column("destino_huella", sa.String(length=64), nullable=False),
        sa.Column("contenido", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("motivo", sa.String(length=200), nullable=True),
        sa.Column("intentos", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("proximo_intento_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("proveedor_id", sa.String(length=120), nullable=True),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("enviado_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("canal IN ('correo', 'push', 'sms')", name=op.f("ck_avisos_envios_canal_valido")),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'enviado', 'omitido', 'fallido', 'rebotado')",
            name=op.f("ck_avisos_envios_estado_valido"),
        ),
        sa.ForeignKeyConstraint(
            ["aviso_id"], ["avisos.id"], name=op.f("fk_avisos_envios_aviso_id_avisos"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_avisos_envios")),
        sa.UniqueConstraint("aviso_id", "canal", "destino_huella", name="uq_avisos_envios_destino"),
    )
    op.create_index(
        "ix_avisos_envios_pendientes",
        "avisos_envios",
        ["proximo_intento_en"],
        unique=False,
        postgresql_where=sa.text("estado = 'pendiente'"),
    )
    op.create_index("ix_avisos_envios_proveedor", "avisos_envios", ["proveedor_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_avisos_envios_proveedor", table_name="avisos_envios")
    op.drop_index(
        "ix_avisos_envios_pendientes", table_name="avisos_envios", postgresql_where=sa.text("estado = 'pendiente'")
    )
    op.drop_table("avisos_envios")
    op.drop_index("ix_avisos_no_leidos", table_name="avisos", postgresql_where=sa.text("leido_en IS NULL"))
    op.drop_index("ix_avisos_lista", table_name="avisos")
    op.drop_table("avisos")
    op.drop_table("avisos_sns")
    op.drop_table("avisos_rebotes")
    op.drop_index(
        "ix_avisos_difusiones_abiertas",
        table_name="avisos_difusiones",
        postgresql_where=sa.text("terminada_en IS NULL"),
    )
    op.drop_table("avisos_difusiones")
