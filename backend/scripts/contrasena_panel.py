r"""Fija la contraseña de una persona del panel (pedido N9 del piloto: al panel se entra con contraseña + código).

Uso (desde backend/, con las variables del entorno donde corre la API):
    .venv\Scripts\python -m scripts.contrasena_panel --usuario agomez
    .venv\Scripts\python -m scripts.contrasena_panel --correo persona@dominio.co --usuario-panel pgarcia

Dentro del contenedor (allí la base llega por partes y la arma `arranque`):
    python -m app.modulos.piloto.arranque cli contrasena --correo persona@dominio.co --usuario-panel pgarcia

Pide la contraseña dos veces sin mostrarla (nunca va en la línea de órdenes ni en la bitácora). Si la persona no
tiene usuario del panel, `--usuario-panel` se lo asigna. Desbloquea la cuenta. Queda en la bitácora sin la clave.
"""

import argparse
import getpass
import sys

from sqlalchemy import func, select

from app import modelos  # noqa: F401
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.acceso import panel, permisos
from app.modulos.acceso.modelos import Usuario


def main(argumentos: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Fija la contraseña del panel de una persona del equipo.")
    grupo = parser.add_mutually_exclusive_group(required=True)
    grupo.add_argument("--usuario", help="Usuario del panel (p. ej. agomez)")
    grupo.add_argument("--correo", help="Correo de la persona")
    parser.add_argument("--usuario-panel", help="Usuario del panel a asignar si no tiene")
    args = parser.parse_args(argumentos)
    with nueva_sesion() as db:
        if args.usuario:
            u = db.scalar(select(Usuario).where(Usuario.usuario_panel == args.usuario.strip().lower()))
        else:
            u = db.scalar(select(Usuario).where(func.lower(Usuario.correo) == args.correo.strip().lower()))
        if u is None or not permisos.tiene_acceso_panel(u):
            print("No hay una persona del panel con ese usuario o correo.")
            sys.exit(1)
        if not u.usuario_panel:
            if not args.usuario_panel:
                print("Esa persona no tiene usuario del panel: pásalo con --usuario-panel.")
                sys.exit(1)
            u.usuario_panel = args.usuario_panel.strip().lower()
        clave = getpass.getpass("Contraseña nueva: ")
        if clave != getpass.getpass("Repítela: "):
            print("No coinciden.")
            sys.exit(1)
        try:
            panel.fijar_contrasena(db, u, clave)
        except ErrorClover as e:
            print(e.mensaje)
            sys.exit(1)
        print(f"Contraseña fijada para «{u.usuario_panel}».")


if __name__ == "__main__":
    main()
