"""Comandos del piloto (desde backend/, con CLOVER_MODULOS=piloto y la base del despliegue en el entorno).

    python -m app.modulos.piloto.cli invitar persona@correo.com --nota "Familia"   # o su celular: 3001234567
    python -m app.modulos.piloto.cli retirar persona@correo.com
    python -m app.modulos.piloto.cli listar [--retirados]
    python -m app.modulos.piloto.cli crear-admin --correo tu@correo.com --nombres Ana --apellidos Pérez
    python -m app.modulos.piloto.cli contrasena --correo tu@correo.com --usuario-panel ana   # la pide sin mostrarla
    python -m app.modulos.piloto.cli verificar          # ¿la configuración sirve para internet?
    python -m app.modulos.piloto.cli verificar --produccion   # todo lo que falta para salir, sin mostrar secretos
    python -m app.modulos.piloto.cli rotar-boveda       # cuentas bancarias: pasa todo a la clave nueva
    python -m app.modulos.piloto.cli probar-correo tu@correo.com   # envía UN correo de prueba (gasta cupo)

Todo queda en la bitácora con actor «sistema» y origen «comando». Nunca imprime secretos.
"""

import argparse
import os
import sys

from app import modelos  # noqa: F401  (registra las tablas del núcleo)
from app.core import modulos
from app.core.db import nueva_sesion


def _sesion():  # type: ignore[no-untyped-def]
    modulos.importar_modelos()
    return nueva_sesion()


def invitar(correo: str, nota: str | None) -> None:
    from app.modulos.piloto import servicio

    with _sesion() as db:
        inv, nuevo = servicio.invitar(db, correo, None, nota)
        db.commit()
        print(("Invitado: " if nuevo else "Ya estaba invitado: ") + inv.contacto)


def retirar(correo: str) -> None:
    from app.modulos.piloto import servicio

    with _sesion() as db:
        inv = servicio.retirar(db, correo, None)
        db.commit()
        print("Retirado del piloto:", inv.contacto)


def listar(retirados: bool) -> None:
    from app.modulos.piloto import servicio

    with _sesion() as db:
        filas = servicio.listar_invitados(db, retirados)
        for i in filas:
            s = servicio.a_salida_invitado(db, i)
            estado = "retirado" if s["retirado_en"] else "vigente"
            print(
                f"{s['contacto']:<40} {estado:<9} cuenta={'sí' if s['tiene_cuenta'] else 'no':<3} "
                f"autorización={'sí' if s['consentimiento_vigente'] else 'no'}  {s['nota'] or ''}"
            )
        print(f"{len(filas)} invitado(s).")


def crear_admin(correo: str, nombres: str, apellidos: str) -> None:
    """Primera persona del equipo: rol administrador. Para entrar al panel le falta la contraseña: `contrasena`."""
    from app.modulos.acceso.modelos import Rol, Usuario, UsuarioRol
    from app.modulos.auditoria import servicio as auditoria
    from app.modulos.piloto import servicio

    correo = servicio.normalizar_correo(correo)
    with _sesion() as db:
        u = servicio.usuario_por_correo(db, correo)
        if u is None:
            u = Usuario(correo=correo, nombres=nombres, apellidos=apellidos)
            u.roles = [UsuarioRol(rol=Rol.ADMINISTRADOR)]
            db.add(u)
            db.flush()
            auditoria.registrar(
                db, "usuario.creado", "usuario", u.id, None, {"origen": "comando", "rol": "administrador"}
            )
            print("Administrador creado:", correo)
        elif not u.tiene_rol(Rol.ADMINISTRADOR):
            u.roles.append(UsuarioRol(rol=Rol.ADMINISTRADOR))
            auditoria.registrar(
                db, "usuario.rol_agregado", "usuario", u.id, None, {"origen": "comando", "rol": "administrador"}
            )
            print("Rol administrador agregado:", correo)
        else:
            print("Ya era administrador:", correo)
        servicio.invitar(db, correo, None, "Equipo")
        db.commit()


def verificar_produccion() -> int:
    from pydantic import ValidationError

    from app.core.config import Settings

    Settings.exigir = False  # este proceso solo revisa: sin esto se vería únicamente la primera falta
    try:
        from app.modulos.piloto import arranque, produccion

        arranque.armar_url_base(os.environ)
        modulos.importar_modelos()
        faltas = produccion.revisar()
    except ValidationError as e:  # un valor que ni siquiera se puede leer: se dice cuál, no qué tenía
        print("Variables con un valor que no sirve:")
        for x in e.errors(include_input=False, include_url=False, include_context=False):
            print(" - CLOVER_" + "_".join(str(p) for p in x["loc"]).upper())
        return 1
    return produccion.imprimir(faltas)


def verificar() -> int:
    from app.core.config import obtener_settings
    from app.modulos.acceso.notificador_correo import config_correo
    from app.modulos.archivos.almacen_s3 import config_almacen
    from app.modulos.piloto import configuracion

    lista = configuracion.problemas(
        obtener_settings(), configuracion.config_piloto(), config_correo(), config_almacen()
    )
    if not configuracion.va_a_internet(configuracion.config_piloto(), config_correo(), config_almacen()):
        print("Configuración local (sin correo real ni almacén externo): nada que revisar para internet.")
        return 0
    if lista:
        print("NO está lista para internet:")
        for p in lista:
            print(" -", p)
        return 1
    print("Configuración lista para internet.")
    return 0


def probar_correo(correo: str) -> int:
    from app.modulos.acceso.notificador_correo import ErrorEnvio, config_correo, crear_cliente, envolver_html

    c = config_correo()
    if c.faltantes():
        print("Faltan variables:", ", ".join(c.faltantes()))
        return 1
    texto = "Este es un correo de prueba del piloto de Clover. Si te llegó, el envío funciona."
    try:
        cliente = crear_cliente(c, intentos=2)
        proveedor_id, _ = cliente.enviar(
            c.correo_remitente, correo, "Prueba de correo de Clover", texto, envolver_html("Prueba", texto)
        )
    except ErrorEnvio as e:
        print("No salió:", e.motivo)
        return 1
    print("Enviado. Id del proveedor:", proveedor_id or "(sin id)")
    return 0


def main() -> None:
    p = argparse.ArgumentParser(description="Comandos del piloto cerrado de Clover.")
    sub = p.add_subparsers(dest="orden", required=True)
    a = sub.add_parser("invitar")
    a.add_argument("correo")
    a.add_argument("--nota")
    sub.add_parser("retirar").add_argument("correo")
    sub.add_parser("listar").add_argument("--retirados", action="store_true")
    c = sub.add_parser("crear-admin")
    c.add_argument("--correo", required=True)
    c.add_argument("--nombres", required=True)
    c.add_argument("--apellidos", required=True)
    k = sub.add_parser("contrasena")
    k.add_argument("--correo", required=True)
    k.add_argument("--usuario-panel")
    sub.add_parser("verificar").add_argument("--produccion", action="store_true")
    sub.add_parser("rotar-boveda")
    sub.add_parser("probar-correo").add_argument("correo")
    args = p.parse_args()
    if "piloto" not in modulos.nombres_activos():
        print("Activa el módulo: CLOVER_MODULOS=piloto")
        sys.exit(2)
    if args.orden == "invitar":
        invitar(args.correo, args.nota)
    elif args.orden == "retirar":
        retirar(args.correo)
    elif args.orden == "listar":
        listar(args.retirados)
    elif args.orden == "crear-admin":
        crear_admin(args.correo, args.nombres, args.apellidos)
    elif args.orden == "contrasena":
        from scripts import contrasena_panel

        extra = ["--usuario-panel", args.usuario_panel] if args.usuario_panel else []
        contrasena_panel.main(["--correo", args.correo, *extra])
    elif args.orden == "verificar":
        sys.exit(verificar_produccion() if args.produccion else verificar())
    elif args.orden == "rotar-boveda":
        from scripts import rotar_boveda

        sys.exit(rotar_boveda.main())
    elif args.orden == "probar-correo":
        sys.exit(probar_correo(args.correo))


if __name__ == "__main__":
    main()
