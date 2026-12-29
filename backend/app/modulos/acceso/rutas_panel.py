"""Rutas del panel de acceso: matriz de permisos y equipo (A11), pendientes de las colas (A2).

Este router se incluye dentro de `acceso.rutas.router` (no hace falta tocar main.py).
"""

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.modulos.acceso import asignaciones, permisos
from app.modulos.acceso import pendientes as servicio_pendientes
from app.modulos.acceso.dependencias import lectura_panel, requiere_permiso
from app.modulos.acceso.esquemas import MatrizPermisos, Pendientes, PersonaEquipo, PersonasAsignables
from app.modulos.acceso.modelos import ROLES_PANEL, ROLES_SOLO_LECTURA, TipoAsignacion, Usuario, UsuarioRol

router = APIRouter(prefix="/admin", tags=["Panel · Equipo y permisos"])


@router.get(
    "/permisos",
    response_model=MatrizPermisos,
    summary="Matriz de roles y permisos del panel (A11)",
)
def matriz_permisos(
    _: Usuario = Depends(requiere_permiso("configuracion.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> MatrizPermisos:
    m = permisos.matriz(db)
    todos = sorted({p for lista in m.values() for p in lista})
    return MatrizPermisos(
        roles=list(m),
        permisos=todos,
        matriz=m,
        solo_lectura=sorted(str(r) for r in ROLES_SOLO_LECTURA),
    )


def _nombre(u: Usuario) -> str:
    completo = " ".join(x for x in (u.nombres, u.apellidos) if x)
    return completo or u.alias or u.usuario_panel or u.codigo


def persona_equipo(u: Usuario) -> dict[str, Any]:
    roles = permisos.roles_panel(u)
    return {
        "id": str(u.id),
        "codigo": u.codigo,
        "usuario_panel": u.usuario_panel,
        "clave": u.usuario_panel,
        "nombre": _nombre(u),
        "correo": u.correo,
        "roles": roles,
        "rol": roles[0] if roles else None,
        "activo": u.activo,
        "ultimo_ingreso": u.ultimo_ingreso,
        "segundo_factor": "activo" if u.contrasena_huella else "inactivo",
        "bloqueado_hasta": u.bloqueado_hasta,
    }


@router.get(
    "/equipo",
    response_model=list[PersonaEquipo],
    summary="Personas del equipo con rol de panel (A11 · Equipo)",
)
def equipo(
    _: Usuario = Depends(requiere_permiso("configuracion.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> list[PersonaEquipo]:
    ids = select(UsuarioRol.usuario_id).where(UsuarioRol.rol.in_([str(r) for r in ROLES_PANEL]))
    personas = db.scalars(select(Usuario).where(Usuario.id.in_(ids)).order_by(Usuario.nombres, Usuario.apellidos))
    return [PersonaEquipo(**persona_equipo(u)) for u in personas]


@router.get(
    "/pendientes",
    response_model=Pendientes,
    summary="Pendientes de cada cola para el menú y el tablero (A2); no deja registro en la bitácora",
)
def pendientes(
    _: Usuario = Depends(requiere_permiso("tablero.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> Pendientes:
    return Pendientes(**servicio_pendientes.pendientes(db))


@router.get(
    "/asignaciones/personas",
    response_model=PersonasAsignables,
    summary="A quién se le puede pasar un perfil, una rifa o una autorización (A3, A4, A5)",
)
def personas_asignables(
    tipo: TipoAsignacion, lector: Usuario = Depends(lectura_panel), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    permisos.exigir(db, lector, asignaciones.PERMISO[tipo])
    return {"personas": asignaciones.personas(db, tipo)}
