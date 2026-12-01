"""Permisos del panel (matriz de A11) leídos de la tabla `permisos_rol`.

Contrato público:
    roles_panel(usuario) -> list[str]                 # roles del panel que tiene la persona
    tiene_acceso_panel(usuario) -> bool
    es_solo_lectura(usuario) -> bool                  # solo roles de solo lectura (fiscalización)
    permisos_de(db, usuario) -> frozenset[str]        # unión de los permisos de sus roles (caché por petición)
    exigir(db, usuario, *permisos, lectura=False)     # lanza SOLO_LECTURA o SIN_PERMISO (403)
    matriz(db) -> dict[str, list[str]]                # rol -> permisos, tal como está en la tabla

Reglas:
- Basta UNO de los permisos pedidos (`exigir(db, u, "bitacora.exportar", "fiscalizacion.exportar")`).
- Quien solo tiene roles de solo lectura no cambia nada: toda ruta que no sea de lectura → SOLO_LECTURA.
- En rutas de lectura (`lectura=True`), `fiscalizacion.ver` también da acceso: la autoridad consulta las
  colas del panel mientras no existen las rutas propias de A12.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover, SinPermiso
from app.modulos.acceso.modelos import ROLES_PANEL, ROLES_SOLO_LECTURA, PermisoRol, Usuario

PERMISO_FISCALIZACION_VER = "fiscalizacion.ver"
MENSAJE_SOLO_LECTURA = "Tu rol es de solo lectura: no puedes cambiar nada."
MENSAJE_SIN_PANEL = "Esta cuenta no tiene acceso al panel."
MENSAJE_SIN_PERMISO = "Tu rol no tiene permiso para hacer esto. Pídeselo a quien administra el equipo."

# Orden para mostrar (y para elegir el rol «principal» de una persona en A11).
ORDEN_ROLES = [
    "superadministrador",
    "administrador",
    "operaciones",
    "cumplimiento",
    "finanzas",
    "moderacion",
    "fiscalizacion",
    "fiscalizador",
]

_CACHE = "_clover_permisos_cache"


def roles_panel(usuario: Usuario) -> list[str]:
    valores = {str(r) for r in ROLES_PANEL}
    return [r for r in ORDEN_ROLES if r in valores and usuario.tiene_rol(r)]


def tiene_acceso_panel(usuario: Usuario) -> bool:
    return bool(roles_panel(usuario))


def es_solo_lectura(usuario: Usuario) -> bool:
    """True si la persona tiene rol de panel y TODOS sus roles de panel son de solo lectura."""
    roles = roles_panel(usuario)
    lectura = {str(r) for r in ROLES_SOLO_LECTURA}
    return bool(roles) and all(r in lectura for r in roles)


def permisos_de(db: Session, usuario: Usuario) -> frozenset[str]:
    """Permisos de la persona según sus roles. Se guardan en el objeto (vive lo que dura la petición)."""
    roles = tuple(roles_panel(usuario))
    if not roles:
        return frozenset()
    cache: dict[tuple[str, ...], frozenset[str]] | None = getattr(usuario, _CACHE, None)
    if cache is None:
        cache = {}
        setattr(usuario, _CACHE, cache)
    if roles not in cache:
        cache[roles] = frozenset(db.scalars(select(PermisoRol.permiso).where(PermisoRol.rol.in_(roles))))
    return cache[roles]


def error_solo_lectura() -> ErrorClover:
    return ErrorClover("SOLO_LECTURA", MENSAJE_SOLO_LECTURA, 403)


def error_sin_permiso(permisos: tuple[str, ...]) -> ErrorClover:
    return ErrorClover(
        "SIN_PERMISO",
        MENSAJE_SIN_PERMISO,
        403,
        detalles={"permiso": permisos[0] if permisos else None, "permisos": list(permisos)},
    )


def exigir(
    db: Session,
    usuario: Usuario,
    *permisos: str,
    lectura: bool = False,
    fiscalizacion_ve: bool = True,
) -> None:
    """Lanza 403 si la persona no puede. `fiscalizacion_ve=False` quita el acceso extra de la autoridad
    en rutas de lectura (p. ej. exportar, que pide su propio permiso)."""
    if not tiene_acceso_panel(usuario):
        raise SinPermiso(MENSAJE_SIN_PANEL)
    if not lectura and es_solo_lectura(usuario):
        raise error_solo_lectura()
    propios = permisos_de(db, usuario)
    if any(p in propios for p in permisos):
        return
    if lectura and fiscalizacion_ve and PERMISO_FISCALIZACION_VER in propios:
        return
    raise error_sin_permiso(permisos)


def puede(db: Session, usuario: Usuario, *permisos: str, lectura: bool = False) -> bool:
    try:
        exigir(db, usuario, *permisos, lectura=lectura)
    except ErrorClover:
        return False
    return True


def matriz(db: Session) -> dict[str, list[str]]:
    salida: dict[str, list[str]] = {}
    for fila in db.scalars(select(PermisoRol).order_by(PermisoRol.rol, PermisoRol.permiso)):
        salida.setdefault(fila.rol, []).append(fila.permiso)
    orden = {r: i for i, r in enumerate(ORDEN_ROLES)}
    return dict(sorted(salida.items(), key=lambda kv: (orden.get(kv[0], len(orden)), kv[0])))
