"""Las tablas de catálogo (loterías, categorías, matriz de permisos) no se vacían entre pruebas: las pruebas de A11
que las cambian las dejan como estaban al terminar, para no afectar al resto de la suite."""

from collections.abc import Iterator

import pytest
from sqlalchemy import text

from app.core.db import nueva_sesion

CON_CODIGO = ("loterias", "categorias_premio")


@pytest.fixture
def restaurar_catalogo() -> Iterator[None]:
    with nueva_sesion() as db:
        copia = {
            t: [dict(f._mapping) for f in db.execute(text(f'SELECT * FROM "{t}"'))]  # noqa: S608
            for t in (*CON_CODIGO, "permisos_rol")
        }
    yield
    with nueva_sesion() as db:
        loterias = [f["codigo"] for f in copia["loterias"]]
        db.execute(text("DELETE FROM fuentes_loteria WHERE NOT (loteria_codigo = ANY(:c))"), {"c": loterias})
        for t in CON_CODIGO:
            codigos = [f["codigo"] for f in copia[t]]
            db.execute(text(f'DELETE FROM "{t}" WHERE NOT (codigo = ANY(:c))'), {"c": codigos})  # noqa: S608
            for f in copia[t]:
                asignaciones = ", ".join(f"{c} = :{c}" for c in f if c != "codigo")
                db.execute(text(f'UPDATE "{t}" SET {asignaciones} WHERE codigo = :codigo'), f)  # noqa: S608
        db.execute(text("DELETE FROM permisos_rol"))
        for f in copia["permisos_rol"]:
            db.execute(text("INSERT INTO permisos_rol (rol, permiso) VALUES (:rol, :permiso)"), f)
        db.commit()
