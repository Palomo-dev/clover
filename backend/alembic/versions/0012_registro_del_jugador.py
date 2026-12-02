"""Registro del jugador (Coljuegos, Requerimientos técnicos de rifas 2025, §3.3.2.1): municipios DIVIPOLA, datos del
jugador con su origen, lecturas del documento (temporales), ubicación de cada compra y motivo de cierre de sesión
(sesión única). `edad_minima` pasa a fuente «ley». Todo aditivo; los municipios se siembran con el catálogo.

Revisión: 0012
Anterior: 0011
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COORD = sa.Numeric(9, 6)


def upgrade() -> None:
    op.create_table(
        "municipios",
        sa.Column("codigo", sa.String(5), primary_key=True),
        sa.Column("nombre", sa.String(80), nullable=False),
        sa.Column("departamento_codigo", sa.String(2), nullable=False),
        sa.Column("departamento", sa.String(80), nullable=False),
        sa.Column("tipo", sa.String(40), nullable=False),
        sa.Column("latitud", COORD, nullable=False),
        sa.Column("longitud", COORD, nullable=False),
        sa.Column("nombre_busqueda", sa.String(200), nullable=False),
    )
    op.create_index("ix_municipios_departamento", "municipios", ["departamento_codigo"])
    op.create_table(
        "municipios_limites",
        sa.Column("codigo", sa.String(5), sa.ForeignKey("municipios.codigo"), primary_key=True),
        sa.Column("geometria", postgresql.JSONB(), nullable=False),
        sa.Column("lat_min", COORD, nullable=False),
        sa.Column("lat_max", COORD, nullable=False),
        sa.Column("lon_min", COORD, nullable=False),
        sa.Column("lon_max", COORD, nullable=False),
        sa.Column("fuente", sa.String(200), nullable=False),
    )
    op.create_table(
        "datos_jugador",
        sa.Column("usuario_id", sa.Uuid(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("tipo_documento", sa.String(16), nullable=False),
        sa.Column("numero_documento", sa.String(20), nullable=False),
        sa.Column("primer_nombre", sa.String(60), nullable=False),
        sa.Column("segundo_nombre", sa.String(60)),
        sa.Column("primer_apellido", sa.String(60), nullable=False),
        sa.Column("segundo_apellido", sa.String(60)),
        sa.Column("genero", sa.String(12), nullable=False),
        sa.Column("fecha_nacimiento", sa.Date(), nullable=False),
        sa.Column("nacimiento_municipio", sa.String(5), sa.ForeignKey("municipios.codigo")),
        sa.Column("nacimiento_pais", sa.String(60)),
        sa.Column("expedicion_fecha", sa.Date(), nullable=False),
        sa.Column("expedicion_municipio", sa.String(5), sa.ForeignKey("municipios.codigo")),
        sa.Column("expedicion_pais", sa.String(60)),
        sa.Column("vencimiento_documento", sa.Date()),
        sa.Column("correo", sa.String(254), nullable=False),
        sa.Column("celular", sa.String(16), nullable=False),
        sa.Column("municipio", sa.String(5), sa.ForeignKey("municipios.codigo"), nullable=False),
        sa.Column("origenes", postgresql.JSONB(), nullable=False),
        sa.Column("confirmado_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("genero IN ('femenino', 'masculino', 'otro')", name=op.f("ck_datos_jugador_genero_valido")),
        sa.CheckConstraint(
            "tipo_documento IN ('cc', 'ce', 'ppt', 'pasaporte')", name=op.f("ck_datos_jugador_tipo_documento_valido")
        ),
    )
    op.create_table(
        "lecturas_documento",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("usuario_id", sa.Uuid(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lector", sa.String(24), nullable=False),
        sa.Column("archivos", postgresql.JSONB(), nullable=False),
        sa.Column("campos", postgresql.JSONB()),
        sa.Column("menor_de_edad", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("borrar_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("purgada_en", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_lecturas_documento_usuario_id", "lecturas_documento", ["usuario_id"])
    op.create_table(
        "ubicaciones_compra",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("etapa", sa.String(8), nullable=False),
        sa.Column("reserva_id", sa.Uuid(), sa.ForeignKey("reservas.id", ondelete="CASCADE"), nullable=False),
        sa.Column("pago_id", sa.Uuid(), sa.ForeignKey("pagos.id")),
        sa.Column("usuario_id", sa.Uuid(), sa.ForeignKey("usuarios.id")),
        sa.Column("latitud", COORD),
        sa.Column("longitud", COORD),
        sa.Column("precision_m", sa.BigInteger()),
        sa.Column("capturada_en", sa.DateTime(timezone=True)),
        sa.Column("registrada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("municipio", sa.String(5), sa.ForeignKey("municipios.codigo")),
        sa.Column("metodo", sa.String(32)),
        sa.Column("sin_ubicacion", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("motivo", sa.String(120)),
        sa.CheckConstraint("etapa IN ('reserva', 'pago')", name=op.f("ck_ubicaciones_compra_etapa_valida")),
        sa.CheckConstraint(
            "sin_ubicacion OR (latitud IS NOT NULL AND longitud IS NOT NULL)",
            name=op.f("ck_ubicaciones_compra_ubicacion_o_marca"),
        ),
    )
    op.create_index("ix_ubicaciones_compra_reserva", "ubicaciones_compra", ["reserva_id"])
    op.create_index("ix_ubicaciones_compra_pago", "ubicaciones_compra", ["pago_id"])
    op.add_column("sesiones", sa.Column("revocada_motivo", sa.String(24)))
    op.execute(
        "UPDATE parametros SET fuente = 'ley', referencia = 'Requerimientos técnicos Coljuegos 2025, 3.3.2.1 (p. 33): "
        "no se registra a menores de 18 años' WHERE clave = 'edad_minima'"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE parametros SET fuente = 'supuesto', referencia = 'Documento base: el decreto no regula edad mínima; "
        "la define el proyecto' WHERE clave = 'edad_minima'"
    )
    op.drop_column("sesiones", "revocada_motivo")
    op.drop_table("ubicaciones_compra")
    op.drop_table("lecturas_documento")
    op.drop_table("datos_jugador")
    op.drop_table("municipios_limites")
    op.drop_table("municipios")
