"""Herramienta de cada sesión de módulo: su base, su puerto, sus pruebas. Nunca toca las bases de la integradora.

Uso (desde backend/), con <m> = dinero_entrega | soporte_control | social_contenido | social_mensajes | asistente:
    .venv\\Scripts\\python -m scripts.modulo <m> bases        # crea clover_<m> y clover_test_<m> si faltan
    .venv\\Scripts\\python -m scripts.modulo <m> migrar       # sube núcleo + tu rama en clover_<m> y siembra catálogo
    .venv\\Scripts\\python -m scripts.modulo <m> semilla      # datos de ejemplo (núcleo si está vacía + los tuyos)
    .venv\\Scripts\\python -m scripts.modulo <m> api          # bases + migrar + semilla + API en tu puerto (8011…8015)
    .venv\\Scripts\\python -m scripts.modulo <m> pruebas      # solo tests/<m>/ contra clover_test_<m>
    .venv\\Scripts\\python -m scripts.modulo <m> pruebas --todo   # toda la suite (núcleo + tu módulo)
    .venv\\Scripts\\python -m scripts.modulo <m> revision -m "crea tablas"   # nueva migración en tu rama
    .venv\\Scripts\\python -m scripts.modulo <m> entorno      # variables para correr otras órdenes a mano

Lo que va después de la orden se pasa tal cual (a pytest, a uvicorn o a migrar).
"""

import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core.config import obtener_settings
from app.core.modulos import PLAZAS

BACKEND = Path(__file__).resolve().parents[1]
PY = sys.executable


def _url(base: str) -> str:
    return make_url(obtener_settings().database_url).set(database=base).render_as_string(hide_password=False)


def entorno(nombre: str) -> dict[str, str]:
    plaza = PLAZAS[nombre]
    return {
        "CLOVER_MODULOS": nombre,
        "CLOVER_ENTORNO": "ensayo",
        "CLOVER_DATABASE_URL": _url(plaza.base_vivo(nombre)),
        "CLOVER_DATABASE_URL_PRUEBAS": _url(plaza.base_pruebas(nombre)),
        "CLOVER_ALMACEN_CARPETA": str(BACKEND / "almacen" / nombre),
    }


def _correr(nombre: str, orden: list[str]) -> int:
    env = {**os.environ, **entorno(nombre)}
    return subprocess.call(orden, cwd=BACKEND, env=env)  # noqa: S603 (órdenes fijas de este archivo)


def crear_bases(nombre: str) -> None:
    plaza = PLAZAS[nombre]
    motor = create_engine(_url("postgres"), isolation_level="AUTOCOMMIT")
    with motor.connect() as c:
        existentes = {f[0] for f in c.execute(text("SELECT datname FROM pg_database"))}
        for base in (plaza.base_vivo(nombre), plaza.base_pruebas(nombre)):
            if base not in existentes:
                c.execute(text(f'CREATE DATABASE "{base}"'))
                print("Base creada:", base)
    motor.dispose()


def main() -> None:
    if len(sys.argv) < 3 or sys.argv[1] not in PLAZAS:
        print(__doc__)
        sys.exit(2)
    nombre, orden, resto = sys.argv[1], sys.argv[2], sys.argv[3:]
    plaza = PLAZAS[nombre]
    if orden == "bases":
        crear_bases(nombre)
    elif orden == "migrar":
        sys.exit(_correr(nombre, [PY, "-m", "scripts.migrar", *resto]))
    elif orden == "revision":
        sys.exit(_correr(nombre, [PY, "-m", "scripts.migrar", "--revision", nombre, *resto]))
    elif orden == "semilla":
        sys.exit(_correr(nombre, [PY, "-m", "scripts.sembrar", *resto]))
    elif orden == "api":
        crear_bases(nombre)
        for paso in (["scripts.migrar"], ["scripts.sembrar"]):
            if _correr(nombre, [PY, "-m", *paso]) != 0:
                sys.exit(1)
        uvicorn = str(Path(PY).with_name("uvicorn.exe" if os.name == "nt" else "uvicorn"))
        sys.exit(_correr(nombre, [uvicorn, "app.main:app", "--host", "127.0.0.1", "--port", str(plaza.puerto), *resto]))
    elif orden == "pruebas":
        crear_bases(nombre)
        objetivo = ["tests"] if "--todo" in resto else [f"tests/{nombre}"]
        resto = [r for r in resto if r != "--todo"]
        sys.exit(_correr(nombre, [PY, "-m", "pytest", "-q", *objetivo, *resto]))
    elif orden == "entorno":
        for k, v in entorno(nombre).items():
            print(f'$env:{k} = "{v}"')
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main()
