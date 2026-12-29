"""Cuenta del rifador: código para cambiar la cuenta bancaria, videollamadas y recordatorio del certificado.

- `codigos_acceso` sirve para más que ingresar: `proposito`, la persona y a qué quedó atado el código.
- `usuarios` guarda desde cuándo está confirmado cada contacto y cuándo se cambió: un código que protege la plata no
  sale a un contacto recién puesto.
- `cuentas_bancarias`: `verificada_en` y una sola cuenta activa por rifador.
- `videollamadas_identidad`: se pide, se agenda y se resuelve.

Revisión: 0030
Anterior: transparencia_0003
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0030"
down_revision: str | None = "transparencia_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "codigos_acceso", sa.Column("proposito", sa.String(length=24), server_default="ingreso", nullable=False)
    )
    op.add_column("codigos_acceso", sa.Column("usuario_id", sa.Uuid(), nullable=True))
    op.add_column("codigos_acceso", sa.Column("ligado_a", sa.String(length=64), nullable=True))
    op.create_check_constraint(
        op.f("ck_codigos_acceso_proposito_valido"), "codigos_acceso", "proposito IN ('ingreso', 'cuenta_bancaria')"
    )
    op.create_check_constraint(
        op.f("ck_codigos_acceso_atado_a_una_persona"),
        "codigos_acceso",
        "proposito = 'ingreso' OR (usuario_id IS NOT NULL AND ligado_a IS NOT NULL)",
    )
    op.create_foreign_key(
        op.f("fk_codigos_acceso_usuario_id_usuarios"),
        "codigos_acceso",
        "usuarios",
        ["usuario_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index(
        "ix_codigos_acceso_usuario",
        "codigos_acceso",
        ["usuario_id", "proposito", "creado_en"],
        unique=False,
        postgresql_where=sa.text("usuario_id IS NOT NULL"),
    )

    for columna in ("correo_confirmado_en", "correo_cambiado_en", "celular_confirmado_en", "celular_cambiado_en"):
        op.add_column("usuarios", sa.Column(columna, sa.DateTime(timezone=True), nullable=True))
    # El correo siempre llegó con un código. El celular pudo venir del registro del jugador sin confirmarse: solo vale
    # si alguna vez se usó un código enviado a ese número.
    op.execute("UPDATE usuarios SET correo_confirmado_en = creado_en WHERE correo IS NOT NULL")
    op.execute(
        "UPDATE usuarios u SET celular_confirmado_en = c.usado FROM "
        "(SELECT destino, min(usado_en) AS usado FROM codigos_acceso WHERE usado_en IS NOT NULL GROUP BY destino) c "
        "WHERE c.destino = u.celular"
    )

    op.add_column("perfiles_rifador", sa.Column("banco_recordar_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "perfiles_rifador", sa.Column("banco_recordatorios", sa.SmallInteger(), server_default="0", nullable=False)
    )
    op.create_index(
        "ix_perfiles_rifador_banco_recordar",
        "perfiles_rifador",
        ["banco_recordar_en"],
        unique=False,
        postgresql_where=sa.text("banco_recordar_en IS NOT NULL"),
    )

    op.add_column("cuentas_bancarias", sa.Column("verificada_en", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE cuentas_bancarias SET verificada_en = creada_en WHERE confirmada")
    # Si alguna vez quedaron dos activas, vale la última: es la que ya usaban los pagos.
    op.execute(
        "UPDATE cuentas_bancarias c SET activa = false WHERE activa AND EXISTS (SELECT 1 FROM cuentas_bancarias o "
        "WHERE o.rifador_id = c.rifador_id AND o.activa AND (o.creada_en, o.id) > (c.creada_en, c.id))"
    )
    op.create_index(
        "uq_cuentas_bancarias_una_activa",
        "cuentas_bancarias",
        ["rifador_id"],
        unique=True,
        postgresql_where=sa.text("activa"),
    )

    op.create_table(
        "videollamadas_identidad",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("verificacion_id", sa.Uuid(), nullable=False),
        sa.Column("rifador_id", sa.Uuid(), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("pedida_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("agendar_antes_de", sa.DateTime(timezone=True), nullable=False),
        sa.Column("agendada_para", sa.DateTime(timezone=True), nullable=True),
        sa.Column("agendada_por", sa.Uuid(), nullable=True),
        sa.Column("enlace", sa.String(length=400), nullable=True),
        sa.Column("inasistencias", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("resultado", sa.String(length=12), nullable=True),
        sa.Column("resuelta_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resuelta_por", sa.Uuid(), nullable=True),
        sa.CheckConstraint(
            "estado IN ('pedida', 'agendada', 'resuelta')", name=op.f("ck_videollamadas_identidad_estado_valido")
        ),
        sa.CheckConstraint(
            "resultado IS NULL OR resultado IN ('aprobada', 'rechazada')",
            name=op.f("ck_videollamadas_identidad_resultado_valido"),
        ),
        sa.CheckConstraint(
            "estado <> 'agendada' OR (agendada_para IS NOT NULL AND enlace IS NOT NULL)",
            name=op.f("ck_videollamadas_identidad_agendada_con_hora"),
        ),
        sa.CheckConstraint(
            "(estado = 'resuelta') = (resultado IS NOT NULL)",
            name=op.f("ck_videollamadas_identidad_resuelta_con_resultado"),
        ),
        sa.ForeignKeyConstraint(
            ["agendada_por"], ["usuarios.id"], name=op.f("fk_videollamadas_identidad_agendada_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["resuelta_por"], ["usuarios.id"], name=op.f("fk_videollamadas_identidad_resuelta_por_usuarios")
        ),
        sa.ForeignKeyConstraint(
            ["rifador_id"],
            ["perfiles_rifador.usuario_id"],
            name=op.f("fk_videollamadas_identidad_rifador_id_perfiles_rifador"),
        ),
        sa.ForeignKeyConstraint(
            ["verificacion_id"],
            ["verificaciones_identidad.id"],
            name=op.f("fk_videollamadas_identidad_verificacion_id_verificaciones_identidad"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_videollamadas_identidad")),
        sa.UniqueConstraint("verificacion_id", name=op.f("uq_videollamadas_identidad_verificacion_id")),
    )
    op.create_index(
        "uq_videollamadas_identidad_una_abierta",
        "videollamadas_identidad",
        ["rifador_id"],
        unique=True,
        postgresql_where=sa.text("estado <> 'resuelta'"),
    )
    op.create_index(
        "ix_videollamadas_identidad_estado", "videollamadas_identidad", ["estado", "agendar_antes_de"], unique=False
    )
    # Las que ya estaban esperando entran a la agenda.
    op.execute(
        "INSERT INTO videollamadas_identidad (id, verificacion_id, rifador_id, estado, pedida_en, agendar_antes_de) "
        "SELECT DISTINCT ON (rifador_id) gen_random_uuid(), id, rifador_id, 'pedida', enviada_en, "
        "coalesce(respuesta_estimada_en, enviada_en + interval '5 days') FROM verificaciones_identidad "
        "WHERE estado = 'en_revision_manual' AND NOT biometria_autorizada ORDER BY rifador_id, enviada_en DESC"
    )


def downgrade() -> None:
    op.drop_table("videollamadas_identidad")
    op.drop_index("uq_cuentas_bancarias_una_activa", table_name="cuentas_bancarias", postgresql_where=sa.text("activa"))
    op.drop_column("cuentas_bancarias", "verificada_en")
    op.drop_index(
        "ix_perfiles_rifador_banco_recordar",
        table_name="perfiles_rifador",
        postgresql_where=sa.text("banco_recordar_en IS NOT NULL"),
    )
    op.drop_column("perfiles_rifador", "banco_recordatorios")
    op.drop_column("perfiles_rifador", "banco_recordar_en")
    for columna in ("celular_cambiado_en", "celular_confirmado_en", "correo_cambiado_en", "correo_confirmado_en"):
        op.drop_column("usuarios", columna)
    # Sin la columna del propósito, un código de otra cosa serviría para ingresar.
    op.execute("DELETE FROM codigos_acceso WHERE proposito <> 'ingreso'")
    op.drop_index(
        "ix_codigos_acceso_usuario", table_name="codigos_acceso", postgresql_where=sa.text("usuario_id IS NOT NULL")
    )
    op.drop_constraint(op.f("fk_codigos_acceso_usuario_id_usuarios"), "codigos_acceso", type_="foreignkey")
    op.drop_constraint(op.f("ck_codigos_acceso_atado_a_una_persona"), "codigos_acceso", type_="check")
    op.drop_constraint(op.f("ck_codigos_acceso_proposito_valido"), "codigos_acceso", type_="check")
    op.drop_column("codigos_acceso", "ligado_a")
    op.drop_column("codigos_acceso", "usuario_id")
    op.drop_column("codigos_acceso", "proposito")
