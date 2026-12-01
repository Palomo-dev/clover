"""Migra la base con la cadena del núcleo y las ramas de los módulos activos, y siembra el catálogo que falte.

Uso (desde backend/):
    .venv\\Scripts\\python -m scripts.migrar                         # sube todas las cabezas (heads) y siembra
    .venv\\Scripts\\python -m scripts.migrar --estado                # revisión actual y cabezas
    .venv\\Scripts\\python -m scripts.migrar --revision <modulo> -m "crea tablas"   # nueva revisión en su rama
    .venv\\Scripts\\python -m scripts.migrar --revision <modulo> -m "…" --autogenerar

La base es la de CLOVER_DATABASE_URL (o --url). Con un módulo en construcción activo (CLOVER_MODULOS) se niega a
tocar las bases de la integradora (clover, clover_test, clover_recorrido).
"""

import argparse

from alembic import command
from app.core import migraciones, modulos
from app.core.config import obtener_settings


def main() -> None:
    parser = argparse.ArgumentParser(description="Migraciones del núcleo y de los módulos activos.")
    parser.add_argument("--url", help="Base a migrar (por defecto CLOVER_DATABASE_URL).")
    parser.add_argument("--estado", action="store_true", help="Muestra la revisión actual y las cabezas.")
    parser.add_argument("--revision", metavar="MODULO", help="Crea una revisión nueva en la rama de ese módulo.")
    parser.add_argument("-m", "--mensaje", default="cambios", help="Mensaje de la revisión.")
    parser.add_argument("--autogenerar", action="store_true", help="Compara los modelos con la base (revísala!).")
    parser.add_argument("--sin-semilla", action="store_true", help="No siembra el catálogo después de subir.")
    args = parser.parse_args()

    url = args.url or obtener_settings().database_url
    modulos.verificar_base(url)
    print("Módulos activos:", ", ".join(modulos.nombres_activos()) or "(ninguno de extensión)")
    if args.revision:
        migraciones.nueva_revision(args.revision, args.mensaje, args.autogenerar)
        return
    cfg = migraciones.configuracion(url)
    if args.estado:
        command.current(cfg, verbose=False)
        command.heads(cfg, verbose=False)
        return
    migraciones.subir(url)
    if not args.sin_semilla:
        from app import modelos  # noqa: F401
        from app.core.db import configurar_motor, nueva_sesion
        from app.core.semilla_catalogo import sembrar_todo

        configurar_motor(url)
        with nueva_sesion() as db:
            sembrar_todo(db)
    print("Base al día:", modulos.nombre_base(url))


if __name__ == "__main__":
    main()
