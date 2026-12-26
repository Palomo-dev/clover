"""Siembra idempotente del catálogo: el del núcleo y lo que declaran los módulos activos.

Se llama después de migrar (`scripts.migrar`, `scripts.sembrar`) y al empezar las pruebas. Solo INSERTA lo que
falta (ON CONFLICT DO NOTHING): nunca cambia un valor que alguien ya ajustó en el panel.
"""

import datetime as dt
import json

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import modulos


def _permisos(db: Session, filas: list[dict[str, str]]) -> None:
    for f in filas:
        db.execute(text("INSERT INTO permisos_rol (rol, permiso) VALUES (:rol, :permiso) ON CONFLICT DO NOTHING"), f)


def _motivos(db: Session, filas: list[dict]) -> None:
    for m in filas:
        db.execute(
            text(
                "INSERT INTO motivos (lista, codigo, texto, minimo_detalle, detalle_opcional, orden, activo) "
                "VALUES (:lista, :codigo, :texto, :minimo_detalle, :detalle_opcional, :orden, :activo) "
                "ON CONFLICT DO NOTHING"
            ),
            {"minimo_detalle": 0, "detalle_opcional": True, "orden": 0, "activo": True, **m},
        )


def _parametros(db: Session, filas: list[dict]) -> None:
    for p in filas:
        if p.get("fuente") not in ("ley", "supuesto"):
            raise ValueError(f"El parámetro «{p.get('clave')}» debe tener fuente «ley» o «supuesto».")
        db.execute(
            text(
                "INSERT INTO parametros (clave, valor, unidad, fuente, referencia, descripcion) "
                "VALUES (:clave, CAST(:valor AS jsonb), :unidad, :fuente, :referencia, :descripcion) "
                "ON CONFLICT DO NOTHING"
            ),
            {"unidad": None, "referencia": None, "descripcion": "", **p, "valor": json.dumps(p["valor"])},
        )


def sembrar_nucleo(db: Session) -> None:
    from app.modulos.acceso.permisos_base import FILAS_PERMISOS
    from app.modulos.catalogo.listas_base import CATEGORIAS_BASE, FESTIVOS_BASE
    from app.modulos.catalogo.motivos_base import MOTIVOS_BASE
    from app.modulos.catalogo.parametros_base import PARAMETROS_BASE

    _permisos(db, list(FILAS_PERMISOS))
    _motivos(db, list(MOTIVOS_BASE))
    for c in CATEGORIAS_BASE:
        db.execute(
            text(
                "INSERT INTO categorias_premio "
                "(codigo, nombre, grupo, grupo_nombre, orden, estado, fuente, referencia) "
                "VALUES (:codigo, :nombre, :grupo, :grupo_nombre, :orden, :estado, :fuente, :referencia) "
                "ON CONFLICT DO NOTHING"
            ),
            c,
        )
    for fecha, nombre in FESTIVOS_BASE:
        db.execute(
            text("INSERT INTO festivos (fecha, nombre) VALUES (:f, :n) ON CONFLICT DO NOTHING"),
            {"f": dt.date.fromisoformat(fecha), "n": nombre},
        )
    _parametros(db, list(PARAMETROS_BASE))
    from app.modulos.internacional import servicio as internacional
    from app.modulos.jugadores import municipios

    internacional.sembrar(db)  # países y textos legales

    municipios.sembrar(db)  # DIVIPOLA del DANE (catálogo)


def sembrar_modulos(db: Session) -> None:
    for m in modulos.activos():
        _permisos(db, [{"rol": rol, "permiso": p} for rol, lista in m.permisos.items() for p in lista])
        _motivos(db, m.motivos)
        _parametros(db, m.parametros)
        if m.sembrar_catalogo is not None:
            m.sembrar_catalogo(db)


def sembrar_todo(db: Session) -> None:
    sembrar_nucleo(db)
    sembrar_modulos(db)
    db.commit()
