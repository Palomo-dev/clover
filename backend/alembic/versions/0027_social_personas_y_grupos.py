"""Lo social que las pantallas aprobadas esperan: personas, solicitudes de mensaje y grupos públicos.

- `soc_perfiles`: mostrar mi ciudad, mis grupos y las rifas en las que voy (todo apagado: privado por defecto).
- `msj_conversaciones`: solicitud de mensaje (quien escribe sin que la otra persona lo siga) y grupos públicos con su
  categoría del catálogo.
- `msj_participantes`: estado `solicitado` (pidió entrar a un grupo), sus fechas y si el grupo sale en mi perfil.

Revisión: 0027
Anterior: 0026
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0027"
down_revision: str | None = "0026"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_PERFIL = ("mostrar_ciudad", "mostrar_grupos", "mostrar_rifas")
_CK_PARTICIPANTE = "ck_msj_participantes_estado_valido"
_ESTADOS_ANTES = "estado IN ('activo', 'invitado', 'rechazo', 'salio', 'quitado')"
_ESTADOS = "estado IN ('activo', 'invitado', 'solicitado', 'rechazo', 'salio', 'quitado')"


def upgrade() -> None:
    for columna in _PERFIL:
        op.add_column("soc_perfiles", sa.Column(columna, sa.Boolean(), server_default=sa.text("false"), nullable=False))

    op.add_column("msj_conversaciones", sa.Column("solicitud", sa.String(length=12), nullable=True))
    op.add_column("msj_conversaciones", sa.Column("solicitud_de", sa.Uuid(), nullable=True))
    op.add_column("msj_conversaciones", sa.Column("solicitud_respondida_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "msj_conversaciones", sa.Column("publico", sa.Boolean(), server_default=sa.text("false"), nullable=False)
    )
    op.add_column("msj_conversaciones", sa.Column("categoria", sa.String(length=40), nullable=True))
    op.create_foreign_key(
        op.f("fk_msj_conversaciones_solicitud_de_usuarios"),
        "msj_conversaciones",
        "usuarios",
        ["solicitud_de"],
        ["id"],
    )
    op.create_check_constraint(
        op.f("ck_msj_conversaciones_solicitud_valida"),
        "msj_conversaciones",
        "solicitud IS NULL OR (solicitud IN ('pendiente', 'aceptada', 'rechazada') AND solicitud_de IS NOT NULL)",
    )
    op.create_check_constraint(
        op.f("ck_msj_conversaciones_publico_solo_grupo"),
        "msj_conversaciones",
        "NOT publico OR (tipo = 'grupo' AND categoria IS NOT NULL)",
    )
    op.create_index(
        "ix_msj_conversaciones_publicas",
        "msj_conversaciones",
        ["categoria"],
        unique=False,
        postgresql_where=sa.text("publico"),
    )
    op.create_index(
        "ix_msj_conversaciones_solicitud",
        "msj_conversaciones",
        ["solicitud_de", "creada_en"],
        unique=False,
        postgresql_where=sa.text("solicitud IS NOT NULL"),
    )

    op.add_column("msj_participantes", sa.Column("solicitado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("msj_participantes", sa.Column("solicitud_rechazada_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("msj_participantes", sa.Column("en_perfil", sa.Boolean(), nullable=True))
    op.drop_constraint(op.f(_CK_PARTICIPANTE), "msj_participantes", type_="check")
    op.create_check_constraint(op.f(_CK_PARTICIPANTE), "msj_participantes", _ESTADOS)


def downgrade() -> None:
    # Quien estaba esperando respuesta vuelve a quedar por fuera del grupo.
    op.execute("UPDATE msj_participantes SET estado = 'rechazo' WHERE estado = 'solicitado'")
    op.drop_constraint(op.f(_CK_PARTICIPANTE), "msj_participantes", type_="check")
    op.create_check_constraint(op.f(_CK_PARTICIPANTE), "msj_participantes", _ESTADOS_ANTES)
    for columna in ("en_perfil", "solicitud_rechazada_en", "solicitado_en"):
        op.drop_column("msj_participantes", columna)

    op.drop_index("ix_msj_conversaciones_solicitud", table_name="msj_conversaciones")
    op.drop_index("ix_msj_conversaciones_publicas", table_name="msj_conversaciones")
    op.drop_constraint(op.f("ck_msj_conversaciones_publico_solo_grupo"), "msj_conversaciones", type_="check")
    op.drop_constraint(op.f("ck_msj_conversaciones_solicitud_valida"), "msj_conversaciones", type_="check")
    op.drop_constraint(op.f("fk_msj_conversaciones_solicitud_de_usuarios"), "msj_conversaciones", type_="foreignkey")
    for columna in ("categoria", "publico", "solicitud_respondida_en", "solicitud_de", "solicitud"):
        op.drop_column("msj_conversaciones", columna)

    for columna in reversed(_PERFIL):
        op.drop_column("soc_perfiles", columna)
