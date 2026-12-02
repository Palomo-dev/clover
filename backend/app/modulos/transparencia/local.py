"""Lo mismo que `scripts.modulo`, con la plaza de este módulo, mientras la integradora no la agrega a `PLAZAS`.

Uso (desde backend/):
    .venv\\Scripts\\python -m app.modulos.transparencia.local bases
    .venv\\Scripts\\python -m app.modulos.transparencia.local migrar
    .venv\\Scripts\\python -m app.modulos.transparencia.local revision -m "crea tablas"
    .venv\\Scripts\\python -m app.modulos.transparencia.local semilla
    .venv\\Scripts\\python -m app.modulos.transparencia.local api            # puerto 8017
    .venv\\Scripts\\python -m app.modulos.transparencia.local pruebas [--todo] [args de pytest]
    .venv\\Scripts\\python -m app.modulos.transparencia.local entorno

Solo pone variables de entorno (CLOVER_MODULOS, bases clover_transparencia / clover_test_transparencia, almacén) y
llama a los mismos scripts del núcleo. Nunca toca las bases de la integradora: `verificar_base` lo impide.
"""

import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core.config import obtener_settings

NOMBRE = "transparencia"
PUERTO = 8017
BASE_VIVO = f"clover_{NOMBRE}"
BASE_PRUEBAS = f"clover_test_{NOMBRE}"
BACKEND = Path(__file__).resolve().parents[3]
PY = sys.executable


def _url(base: str) -> str:
    return make_url(obtener_settings().database_url).set(database=base).render_as_string(hide_password=False)


def entorno() -> dict[str, str]:
    return {
        "CLOVER_MODULOS": NOMBRE,
        "CLOVER_ENTORNO": "ensayo",
        "CLOVER_DATABASE_URL": _url(BASE_VIVO),
        "CLOVER_DATABASE_URL_PRUEBAS": _url(BASE_PRUEBAS),
        "CLOVER_ALMACEN_CARPETA": str(BACKEND / "almacen" / NOMBRE),
    }


def _correr(orden: list[str]) -> int:
    return subprocess.call(orden, cwd=BACKEND, env={**os.environ, **entorno()})  # noqa: S603 (órdenes fijas)


def crear_bases() -> None:
    motor = create_engine(_url("postgres"), isolation_level="AUTOCOMMIT")
    with motor.connect() as c:
        existentes = {f[0] for f in c.execute(text("SELECT datname FROM pg_database"))}
        for base in (BASE_VIVO, BASE_PRUEBAS):
            if base not in existentes:
                c.execute(text(f'CREATE DATABASE "{base}"'))
                print("Base creada:", base)
    motor.dispose()


def main() -> None:
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    orden, resto = sys.argv[1], sys.argv[2:]
    if orden == "bases":
        crear_bases()
    elif orden == "migrar":
        crear_bases()
        sys.exit(_correr([PY, "-m", "scripts.migrar", *resto]))
    elif orden == "revision":
        sys.exit(_correr([PY, "-m", "scripts.migrar", "--revision", NOMBRE, *resto]))
    elif orden == "semilla":
        sys.exit(_correr([PY, "-m", "scripts.sembrar", *resto]))
    elif orden == "api":
        crear_bases()
        for paso in (["scripts.migrar"], ["scripts.sembrar"]):
            if _correr([PY, "-m", *paso]) != 0:
                sys.exit(1)
        uvicorn = str(Path(PY).with_name("uvicorn.exe" if os.name == "nt" else "uvicorn"))
        sys.exit(_correr([uvicorn, "app.main:app", "--host", "127.0.0.1", "--port", str(PUERTO), *resto]))
    elif orden == "pruebas":
        crear_bases()
        objetivo = ["tests"] if "--todo" in resto else [f"tests/{NOMBRE}"]
        resto = [r for r in resto if r != "--todo"]
        sys.exit(_correr([PY, "-m", "pytest", "-q", *objetivo, *resto]))
    elif orden == "entorno":
        for k, v in entorno().items():
            print(f'$env:{k} = "{v}"')
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main()
