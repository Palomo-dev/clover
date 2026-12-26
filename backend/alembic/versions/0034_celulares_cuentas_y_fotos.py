"""Celulares confirmados, revisión de la cuenta bancaria, fotos en revisión y título de los videos.

- `usuarios`: los rifadores registrados ya habían declarado su mayoría de edad; se copia la fecha. Un celular solo sirve
  para ingresar si se confirmó con un código: quien entró siempre con el celular (no tiene correo) lo confirmó al crear
  la cuenta. El que se copió del registro de jugador se quita de la cuenta y queda como contacto en `datos_jugador`.
- `cuentas_bancarias`: quién la revisó y, si se devolvió, por qué.
- `msj_fotos`: fotos de grupos, novedades y grupos públicos. Las de antes no tienen fila: siguen publicadas.
- `rev_*`: el área «fotos». `soc_videos.titulo`: optativo.

Al bajar no se devuelven los celulares que se quitaron: siguen en `datos_jugador`.

Revisión: 0034
Anterior: 0033
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0034"
down_revision: str | None = "0033"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_AREAS = {"rev_cambios_area": "ck_rev_cambios_area_area_valido", "rev_revisiones": "ck_rev_revisiones_area_valido"}


def _areas(valores: str) -> None:
    for tabla, nombre in _AREAS.items():
        op.drop_constraint(op.f(nombre), tabla, type_="check")
        op.create_check_constraint(op.f(nombre), tabla, f"area IN ({valores})")


def upgrade() -> None:
    op.execute(
        "UPDATE usuarios u SET mayor_de_edad_declarado_en = p.creado_en FROM perfiles_rifador p "
        "WHERE p.usuario_id = u.id AND u.mayor_de_edad_declarado_en IS NULL"
    )
    op.execute(
        "UPDATE usuarios SET celular_confirmado_en = creado_en "
        "WHERE correo IS NULL AND celular IS NOT NULL AND celular_confirmado_en IS NULL"
    )
    op.execute(
        "UPDATE usuarios u SET celular = NULL FROM datos_jugador d "
        "WHERE d.usuario_id = u.id AND d.celular = u.celular AND u.celular_confirmado_en IS NULL"
    )

    op.add_column("cuentas_bancarias", sa.Column("revisada_por", sa.Uuid(), nullable=True))
    op.add_column("cuentas_bancarias", sa.Column("devuelta_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("cuentas_bancarias", sa.Column("motivo_devolucion", sa.String(length=48), nullable=True))
    op.add_column("cuentas_bancarias", sa.Column("motivo_texto", sa.String(length=200), nullable=True))
    op.add_column("cuentas_bancarias", sa.Column("detalle_devolucion", sa.String(length=500), nullable=True))
    op.create_foreign_key(
        op.f("fk_cuentas_bancarias_revisada_por_usuarios"), "cuentas_bancarias", "usuarios", ["revisada_por"], ["id"]
    )
    op.create_check_constraint(
        op.f("ck_cuentas_bancarias_confirmada_o_devuelta"),
        "cuentas_bancarias",
        "NOT (confirmada AND devuelta_en IS NOT NULL)",
    )
    op.create_check_constraint(
        op.f("ck_cuentas_bancarias_devuelta_con_motivo"),
        "cuentas_bancarias",
        "devuelta_en IS NULL OR motivo_devolucion IS NOT NULL",
    )

    op.add_column("soc_videos", sa.Column("titulo", sa.String(length=80), nullable=True))
    _areas("'identidad', 'papeles', 'videos', 'rifas', 'fotos'")

    op.execute(sa.schema.CreateSequence(sa.Sequence("msj_foto_codigo_seq", start=1)))
    op.create_table(
        "msj_fotos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "codigo",
            sa.String(length=16),
            server_default=sa.text("'FT-' || lpad(nextval('msj_foto_codigo_seq')::text, 6, '0')"),
            nullable=False,
        ),
        sa.Column("referencia", sa.String(length=40), nullable=False),
        sa.Column("conversacion_id", sa.Uuid(), nullable=False),
        sa.Column("mensaje_id", sa.Uuid(), nullable=True),
        sa.Column("usuario_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=16), nullable=False),
        sa.Column("motivo_codigo", sa.String(length=48), nullable=True),
        sa.Column("motivo_texto", sa.String(length=200), nullable=True),
        sa.Column("motivo_detalle", sa.String(length=500), nullable=True),
        sa.Column("decidida_por", sa.Uuid(), nullable=True),
        sa.Column("decidida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("subida_en", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "estado IN ('en_revision', 'publicada', 'rechazada', 'retirada')", name=op.f("ck_msj_fotos_estado_valido")
        ),
        sa.CheckConstraint(
            "estado <> 'rechazada' OR motivo_codigo IS NOT NULL", name=op.f("ck_msj_fotos_rechazada_con_motivo")
        ),
        sa.ForeignKeyConstraint(
            ["conversacion_id"],
            ["msj_conversaciones.id"],
            name=op.f("fk_msj_fotos_conversacion_id_msj_conversaciones"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["mensaje_id"], ["msj_mensajes.id"], name=op.f("fk_msj_fotos_mensaje_id_msj_mensajes"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], name=op.f("fk_msj_fotos_usuario_id_usuarios")),
        sa.ForeignKeyConstraint(["decidida_por"], ["usuarios.id"], name=op.f("fk_msj_fotos_decidida_por_usuarios")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_msj_fotos")),
        sa.UniqueConstraint("codigo", name=op.f("uq_msj_fotos_codigo")),
        sa.UniqueConstraint("mensaje_id", "referencia", name="uq_msj_fotos_mensaje_referencia"),
    )
    op.create_index("ix_msj_fotos_estado", "msj_fotos", ["estado", "subida_en"], unique=False)
    op.create_index("ix_msj_fotos_conversacion", "msj_fotos", ["conversacion_id", "subida_en"], unique=False)


def downgrade() -> None:
    op.drop_table("msj_fotos")
    op.execute(sa.schema.DropSequence(sa.Sequence("msj_foto_codigo_seq")))
    for tabla in _AREAS:
        op.execute(f"DELETE FROM {tabla} WHERE area = 'fotos'")
    _areas("'identidad', 'papeles', 'videos', 'rifas'")
    op.drop_column("soc_videos", "titulo")
    op.drop_constraint(op.f("ck_cuentas_bancarias_devuelta_con_motivo"), "cuentas_bancarias", type_="check")
    op.drop_constraint(op.f("ck_cuentas_bancarias_confirmada_o_devuelta"), "cuentas_bancarias", type_="check")
    op.drop_constraint(
        op.f("fk_cuentas_bancarias_revisada_por_usuarios"), "cuentas_bancarias", type_="foreignkey"
    )
    for columna in ("detalle_devolucion", "motivo_texto", "motivo_devolucion", "devuelta_en", "revisada_por"):
        op.drop_column("cuentas_bancarias", columna)
