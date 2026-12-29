"""Órdenes al banco y a la pasarela guardadas antes de salir, con su referencia fija. Aditiva.

Revisión: dinero_entrega_0007
Anterior: 0051
Creada: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "dinero_entrega_0007"
down_revision: str | None = "0051"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

T = "de_ordenes"


def upgrade() -> None:
    op.create_table(
        T,
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("tipo", sa.String(length=16), nullable=False),
        sa.Column("referencia", sa.String(length=48), nullable=False),
        sa.Column("valor", sa.BigInteger(), nullable=False),
        sa.Column("desembolso_id", sa.Uuid(), nullable=True),
        sa.Column("cuenta_id", sa.Uuid(), nullable=True),
        sa.Column("destinatario_id", sa.Uuid(), nullable=True),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("intentos", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("proximo_intento_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ultimo_error", sa.String(length=80), nullable=True),
        sa.Column("referencia_externa", sa.String(length=64), nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("enviada_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("tipo IN ('transferencia', 'devolucion')", name=op.f("ck_de_ordenes_tipo_valido")),
        sa.CheckConstraint(
            "estado IN ('por_enviar', 'enviada', 'confirmada', 'fallida')", name=op.f("ck_de_ordenes_estado_valido")
        ),
        sa.CheckConstraint("valor > 0", name=op.f("ck_de_ordenes_valor_positivo")),
        sa.CheckConstraint(
            "(desembolso_id IS NULL) <> (destinatario_id IS NULL)", name=op.f("ck_de_ordenes_un_destino")
        ),
        sa.ForeignKeyConstraint(
            ["desembolso_id"], ["de_desembolsos.id"], name=op.f("fk_de_ordenes_desembolso_id_de_desembolsos")
        ),
        sa.ForeignKeyConstraint(
            ["cuenta_id"], ["cuentas_bancarias.id"], name=op.f("fk_de_ordenes_cuenta_id_cuentas_bancarias")
        ),
        sa.ForeignKeyConstraint(
            ["destinatario_id"],
            ["de_devoluciones_destinatarios.id"],
            name=op.f("fk_de_ordenes_destinatario_id_de_devoluciones_destinatarios"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_de_ordenes")),
        sa.UniqueConstraint("referencia", name=op.f("uq_de_ordenes_referencia")),
    )
    op.create_index("ix_de_ordenes_por_enviar", T, ["creada_en"], postgresql_where=sa.text("estado = 'por_enviar'"))
    op.create_index("ix_de_ordenes_desembolso_id", T, ["desembolso_id"])
    op.create_index("ix_de_ordenes_destinatario_id", T, ["destinatario_id"])
    # Las que ya habían salido con el orden anterior: no se vuelven a mandar.
    op.execute(
        "INSERT INTO de_ordenes (tipo, referencia, valor, desembolso_id, estado, intentos, creada_en, enviada_en) "
        "SELECT 'transferencia', referencia_banco, valor, id, 'enviada', 1, now(), now() "
        "FROM de_desembolsos WHERE estado = 'en_transferencia' AND referencia_banco IS NOT NULL AND valor > 0"
    )
    op.execute(
        "INSERT INTO de_ordenes (tipo, referencia, valor, destinatario_id, estado, intentos, creada_en, enviada_en) "
        "SELECT 'devolucion', referencia_pasarela, valor, id, 'enviada', 1, now(), now() "
        "FROM de_devoluciones_destinatarios WHERE estado = 'en_pago' AND referencia_pasarela IS NOT NULL"
    )


def downgrade() -> None:
    op.drop_table(T)
