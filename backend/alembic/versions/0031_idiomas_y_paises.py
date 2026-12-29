"""Idiomas y países: preferencias de la persona, países, textos legales con versión y quién aceptó cuál.

- `paises`: moneda, hora, autoridad y si está activo. Solo Colombia. Sin autoridad no se puede activar.
- `usuarios.idioma` (sin valor = el del teléfono) y `usuarios.pais`, que son cosas distintas.
- `textos_legales` y `aceptaciones_legales`. Lo aceptado antes de hoy no tiene versión: no se inventa.
- `rifas.moneda`: cada monto dice en qué moneda está.

Los demás países y los textos entran con la semilla del catálogo.

Revisión: 0031
Anterior: 0030
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0031"
down_revision: str | None = "0030"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "paises",
        sa.Column("codigo", sa.String(length=2), nullable=False),
        sa.Column("nombre", sa.String(length=60), nullable=False),
        sa.Column("moneda", sa.String(length=3), nullable=False),
        sa.Column("moneda_simbolo", sa.String(length=4), nullable=False),
        sa.Column("moneda_decimales", sa.SmallInteger(), nullable=False),
        sa.Column("zona_horaria", sa.String(length=40), nullable=False),
        sa.Column("indicativo", sa.String(length=5), nullable=False),
        sa.Column("autoridad", sa.String(length=80), nullable=True),
        sa.Column("idioma_legal", sa.String(length=2), nullable=False),
        sa.Column("activo", sa.Boolean(), server_default="false", nullable=False),
        sa.CheckConstraint("codigo ~ '^[A-Z]{2}$'", name=op.f("ck_paises_codigo_iso")),
        sa.CheckConstraint("moneda ~ '^[A-Z]{3}$'", name=op.f("ck_paises_moneda_iso")),
        sa.CheckConstraint("idioma_legal IN ('es', 'en', 'pt')", name=op.f("ck_paises_idioma_legal_valido")),
        sa.CheckConstraint("NOT activo OR autoridad IS NOT NULL", name=op.f("ck_paises_activo_con_autoridad")),
        sa.PrimaryKeyConstraint("codigo", name=op.f("pk_paises")),
    )
    # Colombia va aquí y no solo en la semilla: las personas que ya existen quedan en ella.
    op.execute(
        "INSERT INTO paises (codigo, nombre, moneda, moneda_simbolo, moneda_decimales, zona_horaria, indicativo, "
        "autoridad, idioma_legal, activo) "
        "VALUES ('CO', 'Colombia', 'COP', '$', 0, 'America/Bogota', '+57', 'Coljuegos', 'es', true)"
    )
    op.add_column("usuarios", sa.Column("idioma", sa.String(length=2), nullable=True))
    op.add_column("usuarios", sa.Column("pais", sa.String(length=2), server_default="CO", nullable=False))
    op.create_check_constraint(op.f("ck_usuarios_idioma_valido"), "usuarios", "idioma IN ('es', 'en', 'pt')")
    op.create_foreign_key(op.f("fk_usuarios_pais_paises"), "usuarios", "paises", ["pais"], ["codigo"])
    op.add_column("rifas", sa.Column("moneda", sa.String(length=3), server_default="COP", nullable=False))
    op.create_check_constraint(op.f("ck_rifas_moneda_iso"), "rifas", "moneda ~ '^[A-Z]{3}$'")

    op.create_table(
        "textos_legales",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clave", sa.String(length=40), nullable=False),
        sa.Column("pais", sa.String(length=2), nullable=False),
        sa.Column("idioma", sa.String(length=2), nullable=False),
        sa.Column("version", sa.String(length=20), nullable=False),
        sa.Column("titulo", sa.String(length=120), nullable=False),
        sa.Column("contenido", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("huella", sa.String(length=64), nullable=False),
        sa.Column("revision", sa.String(length=16), nullable=False),
        sa.Column("vigente_desde", sa.Date(), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("idioma IN ('es', 'en', 'pt')", name=op.f("ck_textos_legales_idioma_valido")),
        sa.CheckConstraint("revision IN ('por_revisar', 'revisado')", name=op.f("ck_textos_legales_revision_valida")),
        sa.ForeignKeyConstraint(["pais"], ["paises.codigo"], name=op.f("fk_textos_legales_pais_paises")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_textos_legales")),
        sa.UniqueConstraint("clave", "pais", "idioma", "version", name=op.f("uq_textos_legales_clave")),
    )
    op.create_table(
        "aceptaciones_legales",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("texto_id", sa.Uuid(), nullable=False),
        sa.Column("clave", sa.String(length=40), nullable=False),
        sa.Column("pais", sa.String(length=2), nullable=False),
        sa.Column("idioma", sa.String(length=2), nullable=False),
        sa.Column("version", sa.String(length=20), nullable=False),
        sa.Column("huella", sa.String(length=64), nullable=False),
        sa.Column("aceptado_en", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name=op.f("fk_aceptaciones_legales_usuario_id_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["texto_id"], ["textos_legales.id"], name=op.f("fk_aceptaciones_legales_texto_id_textos_legales")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_aceptaciones_legales")),
        sa.UniqueConstraint("usuario_id", "texto_id", name=op.f("uq_aceptaciones_legales_usuario_id")),
    )
    op.create_index(op.f("ix_aceptaciones_legales_usuario_id"), "aceptaciones_legales", ["usuario_id"])


def downgrade() -> None:
    op.drop_table("aceptaciones_legales")
    op.drop_table("textos_legales")
    op.drop_constraint(op.f("ck_rifas_moneda_iso"), "rifas", type_="check")
    op.drop_column("rifas", "moneda")
    op.drop_constraint(op.f("fk_usuarios_pais_paises"), "usuarios", type_="foreignkey")
    op.drop_constraint(op.f("ck_usuarios_idioma_valido"), "usuarios", type_="check")
    op.drop_column("usuarios", "pais")
    op.drop_column("usuarios", "idioma")
    op.drop_table("paises")
