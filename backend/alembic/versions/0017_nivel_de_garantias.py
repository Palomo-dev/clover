"""Nivel de garantías por rifa y modo «sin operador» (decisión del usuario, 23/12/2026; DIRECCION-2026 §8 bis).

- `rifas.nivel_garantias`: `verificada` o `cinco_garantias`. Se fija al enviar a revisión; un borrador lo tiene vacío.
- `modo_operador` admite `sin_operador`.
- La base impide que una rifa «verificada» tenga autorización, póliza o derechos: nunca un dato de relleno.
- `revisiones_rifa`: qué comprobó el equipo del rifador y del premio, quién y con qué evidencia.
- `liquidaciones.comision_descontada`: comisión que se descuenta al liquidar («verificada» no paga por adelantado).

Datos existentes: toda rifa que ya se envió, o que ya tiene un pago previo creado, siguió el camino con operador y
queda en `cinco_garantias`. Los borradores sin pago quedan vacíos y toman el nivel vigente al enviarse.

Bajar: se niega si hay rifas «verificadas» ya enviadas, porque el esquema anterior no puede representarlas sin
inventarles un operador. Sin ellas, baja completo.

Revisión: 0017
Anterior: 0016
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0017"
down_revision: str | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

VERIFICADA_SIN_OPERADOR = (
    "COALESCE(nivel_garantias, '') <> 'verificada' OR ("
    "modo_operador = 'sin_operador' AND numero_autorizacion IS NULL AND radicado IS NULL AND autorizada_en IS NULL "
    "AND poliza_modo IS NULL AND poliza_numero IS NULL AND derechos_pagados IS NULL AND comprobante_derechos IS NULL)"
)


def upgrade() -> None:
    op.add_column("rifas", sa.Column("nivel_garantias", sa.String(length=20), nullable=True))
    op.execute(
        "UPDATE rifas SET nivel_garantias = 'cinco_garantias' "
        "WHERE enviada_en IS NOT NULL OR pago_previo_referencia IS NOT NULL OR estado NOT IN ('borrador', 'cancelada')"
    )
    op.drop_constraint(op.f("ck_rifas_modo_operador_valido"), "rifas", type_="check")
    op.create_check_constraint(
        op.f("ck_rifas_modo_operador_valido"),
        "rifas",
        "modo_operador IN ('simulado', 'aliado', 'propio', 'sin_operador')",
    )
    op.create_check_constraint(
        op.f("ck_rifas_nivel_garantias_valido"),
        "rifas",
        "nivel_garantias IN ('verificada', 'cinco_garantias')",
    )
    op.create_check_constraint(
        op.f("ck_rifas_nivel_al_enviar"),
        "rifas",
        "nivel_garantias IS NOT NULL OR estado IN ('borrador', 'cancelada')",
    )
    op.create_check_constraint(op.f("ck_rifas_verificada_sin_operador"), "rifas", VERIFICADA_SIN_OPERADOR)
    op.create_table(
        "revisiones_rifa",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("rifa_id", sa.Uuid(), sa.ForeignKey("rifas.id", ondelete="CASCADE"), nullable=False),
        sa.Column("nivel", sa.String(length=20), nullable=False),
        sa.Column("revisada_por", sa.Uuid(), sa.ForeignKey("usuarios.id"), nullable=False),
        sa.Column("revisada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("comprobaciones", sa.JSON(), nullable=False),
    )
    op.create_index("ix_revisiones_rifa_rifa_id", "revisiones_rifa", ["rifa_id"])
    op.add_column(
        "liquidaciones", sa.Column("comision_descontada", sa.BigInteger(), nullable=False, server_default="0")
    )


def downgrade() -> None:
    quedan = (
        op.get_bind()
        .execute(sa.text("SELECT count(*) FROM rifas WHERE nivel_garantias = 'verificada' AND estado <> 'borrador'"))
        .scalar()
    )
    if quedan:
        raise RuntimeError(
            f"Hay {quedan} rifas «verificadas» enviadas: el esquema anterior no las puede representar sin inventarles "
            "un operador. Ciérralas o respáldalas antes de bajar esta migración."
        )
    op.drop_column("liquidaciones", "comision_descontada")
    op.drop_table("revisiones_rifa")
    op.drop_constraint(op.f("ck_rifas_verificada_sin_operador"), "rifas", type_="check")
    op.drop_constraint(op.f("ck_rifas_nivel_al_enviar"), "rifas", type_="check")
    op.drop_constraint(op.f("ck_rifas_nivel_garantias_valido"), "rifas", type_="check")
    op.execute("UPDATE rifas SET modo_operador = 'simulado' WHERE modo_operador = 'sin_operador'")
    op.drop_constraint(op.f("ck_rifas_modo_operador_valido"), "rifas", type_="check")
    op.create_check_constraint(
        op.f("ck_rifas_modo_operador_valido"), "rifas", "modo_operador IN ('simulado', 'aliado', 'propio')"
    )
    op.drop_column("rifas", "nivel_garantias")
