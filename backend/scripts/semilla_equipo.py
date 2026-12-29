"""Equipo del panel de ensayo con sus roles finos (matriz de A11) y su usuario y contraseña.

Es idempotente y aditivo: crea a quien falte, ajusta roles y contraseña de quien exista, y no toca nada más.
Las contraseñas salen de `credenciales-ensayo.example.env` (nunca de este archivo ni de la bitácora).
"""

import os
from pathlib import Path

from argon2 import PasswordHasher
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Rol, Usuario, UsuarioRol
from app.modulos.auditoria import servicio as auditoria

ARCHIVO_CREDENCIALES = Path(__file__).resolve().parents[1] / "credenciales-ensayo.example.env"

# usuario_panel, correo, nombres, apellidos, roles
EQUIPO: list[tuple[str, str, str, str, tuple[str, ...]]] = [
    ("agomez", "andrea.gomez@clover.example", "Andrea", "Gómez", (Rol.OPERACIONES,)),
    ("jtorres", "julian.torres@clover.example", "Julián", "Torres", (Rol.OPERACIONES,)),
    ("crios", "camila.rios@clover.example", "Camila", "Ríos", (Rol.FINANZAS,)),
    ("smejia", "santiago.mejia@clover.example", "Santiago", "Mejía", (Rol.MODERACION,)),
    ("vortiz", "valentina.ortiz@clover.example", "Valentina", "Ortiz", (Rol.CUMPLIMIENTO,)),
    ("dcardenas", "daniel.cardenas@clover.example", "Daniel", "Cárdenas", (Rol.SUPERADMINISTRADOR,)),
    # Segunda superadministración: sin ella nadie puede dar la segunda aprobación de lo que propone Daniel.
    ("slara", "sofia.lara@clover.example", "Sofía", "Lara", (Rol.SUPERADMINISTRADOR,)),
    ("fiscal.01", "fiscal.01@autoridad.example", "Fiscal", "Uno", (Rol.FISCALIZACION, Rol.FISCALIZADOR)),
]
ROLES_VIEJOS_DEL_PANEL = {Rol.ADMINISTRADOR}


def leer_credenciales(ruta: Path = ARCHIVO_CREDENCIALES) -> dict[str, str]:
    claves: dict[str, str] = {}
    if not ruta.exists():
        return claves
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        nombre, valor = linea.split("=", 1)
        if nombre.startswith("CLOVER_ENSAYO_"):
            claves[nombre.removeprefix("CLOVER_ENSAYO_").lower().replace("_", ".")] = valor.strip()
    for nombre, valor in os.environ.items():  # una variable de entorno gana sobre el archivo
        if nombre.startswith("CLOVER_ENSAYO_"):
            claves[nombre.removeprefix("CLOVER_ENSAYO_").lower().replace("_", ".")] = valor
    return claves


def sembrar_equipo(db: Session) -> list[str]:
    """Devuelve la lista de usuarios del panel listos (sin contraseñas)."""
    claves = leer_credenciales()
    hasher = PasswordHasher()
    listos = []
    for usuario_panel, correo, nombres, apellidos, roles in EQUIPO:
        u = db.scalar(select(Usuario).where(Usuario.correo == correo))
        if u is None:
            ahora = reloj.ahora()
            u = Usuario(
                correo=correo,
                nombres=nombres,
                apellidos=apellidos,
                mayor_de_edad_declarado_en=ahora,
                terminos_aceptados_en=ahora,
                datos_autorizados_en=ahora,
            )
            db.add(u)
            db.flush()
        u.usuario_panel = usuario_panel
        clave = claves.get(usuario_panel)
        if clave:
            u.contrasena_huella = hasher.hash(clave)
            u.intentos_fallidos = 0
            u.bloqueado_hasta = None
        actuales = {r.rol for r in u.roles}
        for r in list(u.roles):
            if r.rol in ROLES_VIEJOS_DEL_PANEL:
                u.roles.remove(r)
        for rol in roles:
            if rol not in actuales:
                u.roles.append(UsuarioRol(rol=rol))
        listos.append(usuario_panel)
    db.flush()
    auditoria.registrar(db, "semilla.equipo_panel", "sistema", None, None, {"usuarios": listos})
    return listos
