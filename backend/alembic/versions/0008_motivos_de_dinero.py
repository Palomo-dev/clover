"""Motivos de dinero (P3, pedido de dinero_entrega y del panel): «Otro motivo» en las listas de dinero y detalle
opcional en «Entrega cerrada y conciliación sin diferencias». Solo datos; no cambia el esquema.

Revisión: 0008
Anterior: 0007
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LISTAS = (
    "abrir_caso",
    "aceptar_contracargo",
    "anular_boleto",
    "aprobar_desembolso",
    "retener_desembolso",
    "liberar_desembolso",
    "devolucion",
    "partida_explicada",
    "pedir_correccion",
    "caso_incumplimiento",
    "retener_devolucion",
)


def upgrade() -> None:
    op.execute(
        "UPDATE motivos SET detalle_opcional = true "
        "WHERE lista = 'aprobar_desembolso' AND codigo = 'entrega_cerrada_conciliado'"
    )
    for lista in LISTAS:
        op.get_bind().execute(
            sa.text(
                "INSERT INTO motivos (lista, codigo, texto, minimo_detalle, detalle_opcional, orden, activo) "
                "VALUES (:l, 'otro', 'Otro motivo (explica abajo)', 10, false, 99, true) ON CONFLICT DO NOTHING"
            ),
            {"l": lista},
        )


def downgrade() -> None:
    op.execute(
        "UPDATE motivos SET detalle_opcional = false "
        "WHERE lista = 'aprobar_desembolso' AND codigo = 'entrega_cerrada_conciliado'"
    )
    op.get_bind().execute(
        sa.text("DELETE FROM motivos WHERE codigo = 'otro' AND lista = ANY(:ls)"), {"ls": list(LISTAS)}
    )
