"""Catálogo: parámetros del negocio, loterías y reloj de ensayo."""

from datetime import date, datetime, time
from enum import StrEnum
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger, String, Text, Time
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import false

from app.core.db import Base
from app.core.modelos_comunes import check_enum, creado_en


class Parametro(Base):
    __tablename__ = "parametros"
    __table_args__ = (CheckConstraint("fuente IN ('ley', 'supuesto')", name="fuente_valida"),)

    clave: Mapped[str] = mapped_column(String(64), primary_key=True)
    valor: Mapped[Any] = mapped_column(JSONB, nullable=False)
    unidad: Mapped[str] = mapped_column(String(32), nullable=False)
    fuente: Mapped[str] = mapped_column(String(16), nullable=False)
    referencia: Mapped[str] = mapped_column(Text, nullable=False)
    descripcion: Mapped[str] = mapped_column(Text, nullable=False)
    actualizado_en: Mapped[datetime] = creado_en()


class ReglaFestivo(StrEnum):
    """Qué hace la lotería cuando su día cae en festivo."""

    SIGUIENTE_HABIL = "siguiente_habil"  # juega el siguiente día que no es domingo ni festivo (el sábado sí cuenta)
    SIN_REGLA = "sin_regla"  # no se sabe: hay que preguntarle


class Loteria(Base):
    __tablename__ = "loterias"
    __table_args__ = (
        CheckConstraint("dia_semana BETWEEN 0 AND 6", name="dia_semana_valido"),
        check_enum("regla_festivo", ReglaFestivo, "regla_festivo_valida"),
    )

    codigo: Mapped[str] = mapped_column(String(32), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80), nullable=False)
    dia_semana: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    hora_sorteo: Mapped[time] = mapped_column(Time, nullable=False)
    habilitada: Mapped[bool] = mapped_column(nullable=False, default=True)
    # Página de la lotería donde publica sus resultados. La escribe el equipo en A11; sin ella no se ofrece el enlace.
    resultados_url: Mapped[str | None] = mapped_column(String(300))
    regla_festivo: Mapped[str] = mapped_column(
        String(16), nullable=False, default=ReglaFestivo.SIN_REGLA, server_default="sin_regla"
    )


class FuenteLoteria(Base):
    """De dónde lee Clover el resultado de una lotería: 1, la página oficial; 2, la segunda fuente. Cómo se lee cada
    una está en `sorteos/fuentes.py`; aquí, si se puede (`habilitada`) y cómo le fue la última vez."""

    __tablename__ = "fuentes_loteria"
    __table_args__ = (CheckConstraint("fuente IN (1, 2)", name="fuente_valida"),)

    loteria_codigo: Mapped[str] = mapped_column(ForeignKey("loterias.codigo"), primary_key=True)
    fuente: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    # Apagada mientras falte el permiso por escrito de quien publica la página.
    habilitada: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=false())
    ultimo_intento_en: Mapped[datetime | None]
    ultima_lectura_en: Mapped[datetime | None]
    ultima_falla: Mapped[str | None] = mapped_column(String(200))
    # El próximo sorteo según la página, si lo dice: confirma el cambio de día por un festivo.
    proximo_sorteo: Mapped[date | None]


class RelojEnsayo(Base):
    """Una sola fila (id=1): cuánto se adelantó el reloj en local/ensayo."""

    __tablename__ = "reloj_ensayo"
    __table_args__ = (CheckConstraint("id = 1", name="fila_unica"),)

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    desplazamiento_segundos: Mapped[int] = mapped_column(nullable=False, default=0)
    actualizado_en: Mapped[datetime] = creado_en()


class TamanoRifa(Base):
    """Catálogo configurable de tamaños de rifa.

    `regla` dice cómo se arma el número ganador a partir del resultado oficial (número de 4 cifras y serie
    de 3 cifras del premio mayor). Es una lista de partes, de la más significativa a la menos:
        {"partes": [{"fuente": "serie", "ultimas": 1}, {"fuente": "numero", "ultimas": 4}]}
    La suma de `ultimas` es `cifras`, y 10 ** cifras == cantidad.
    """

    __tablename__ = "tamanos_rifa"
    __table_args__ = (
        CheckConstraint("estado IN ('habilitado', 'por_validar')", name="estado_valido"),
        CheckConstraint("fuente IN ('ley', 'supuesto')", name="fuente_valida"),
        CheckConstraint("cifras BETWEEN 1 AND 9 AND cantidad = (10::bigint ^ cifras)::bigint", name="potencia_de_10"),
    )

    cantidad: Mapped[int] = mapped_column(primary_key=True)
    cifras: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    regla: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    fuente: Mapped[str] = mapped_column(String(16), nullable=False)
    referencia: Mapped[str] = mapped_column(Text, nullable=False)
    descripcion: Mapped[str] = mapped_column(Text, nullable=False)
    actualizado_en: Mapped[datetime] = creado_en()


class CategoriaPremio(Base):
    """Lista ÚNICA de categorías de premio para todas las apps.

    `codigo` es estable (slug); `nombre` es lo que eligen rifadores en R7. `grupo` agrupa categorías para los
    chips de compradores en C1 («Tecnología» = celulares + computadores y tecnología).
    """

    __tablename__ = "categorias_premio"
    __table_args__ = (
        CheckConstraint("estado IN ('habilitada', 'por_validar')", name="estado_valido"),
        CheckConstraint("fuente IN ('ley', 'supuesto')", name="fuente_valida"),
    )

    codigo: Mapped[str] = mapped_column(String(40), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(60), nullable=False, unique=True)
    grupo: Mapped[str] = mapped_column(String(40), nullable=False)
    grupo_nombre: Mapped[str] = mapped_column(String(60), nullable=False)
    orden: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    estado: Mapped[str] = mapped_column(String(16), nullable=False)
    fuente: Mapped[str] = mapped_column(String(16), nullable=False)
    referencia: Mapped[str] = mapped_column(Text, nullable=False)


class Motivo(Base):
    """Motivos estructurados del panel: cada decisión negativa elige uno de su lista y escribe un detalle."""

    __tablename__ = "motivos"

    lista: Mapped[str] = mapped_column(String(48), primary_key=True)
    codigo: Mapped[str] = mapped_column(String(48), primary_key=True)
    texto: Mapped[str] = mapped_column(Text, nullable=False)
    minimo_detalle: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=10)
    detalle_opcional: Mapped[bool] = mapped_column(nullable=False, default=False)
    orden: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    activo: Mapped[bool] = mapped_column(nullable=False, default=True)


class Festivo(Base):
    """Días festivos de Colombia, para contar días hábiles (fuente: supuesto, calculado con la Ley Emiliani)."""

    __tablename__ = "festivos"

    fecha: Mapped[date] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80), nullable=False)
