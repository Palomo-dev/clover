"""Cómo se muestra una persona en el chat, sin datos personales.

Rifador: nombre del titular y si está verificado. Comprador: el alias de su perfil social (proveedor `relaciones`);
si no lo ha abierto, el de su cuenta, y si no tiene, «comprador.» + las cuatro últimas cifras de su código (nunca su
nombre ni su documento: C23 «Tu nombre… nunca se muestran»). La foto, solo si la muestra.
Consultas de solo lectura sobre tablas del núcleo (`usuarios`, `perfiles_rifador`).
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import proveedores
from app.modulos.acceso.modelos import ROLES_PANEL, Usuario, UsuarioRol
from app.modulos.archivos import enlaces
from app.modulos.rifadores.modelos import EstadoVerificacion, PerfilRifador


@dataclass(frozen=True)
class Persona:
    id: uuid.UUID
    codigo: str
    nombre: str
    es_rifador: bool
    verificado: bool
    foto_ref: str | None
    foto_url: str | None = None

    def salida(self) -> dict[str, object]:
        return {
            "id": str(self.id),
            "codigo": self.codigo,
            "nombre": self.nombre,
            "tipo": "rifador" if self.es_rifador else "comprador",
            "verificado": self.verificado,
            "foto_url": self.foto_url,
        }


def _nombre_comprador(u: Usuario) -> str:
    if u.alias:
        return u.alias
    return "comprador." + (u.codigo or "")[-4:]


def personas(db: Session, ids: set[uuid.UUID | None]) -> dict[uuid.UUID, Persona]:
    ids_validos = {i for i in ids if i is not None}
    if not ids_validos:
        return {}
    usuarios = {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_(ids_validos)))}
    perfiles = {
        p.usuario_id: p for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_(ids_validos)))
    }
    fichas = proveedores.obtener("relaciones").fichas(db, ids_validos - set(perfiles))
    salida: dict[uuid.UUID, Persona] = {}
    for uid, u in usuarios.items():
        p = perfiles.get(uid)
        if p is not None:
            salida[uid] = Persona(
                uid,
                u.codigo,
                p.nombre_titular,
                True,
                p.estado_verificacion == EstadoVerificacion.APROBADA,
                p.foto_ref,
                enlaces.foto_perfil(u.codigo, p.foto_ref),
            )
        else:
            ficha = fichas.get(uid) or {}
            nombre = ficha.get("alias") or _nombre_comprador(u)
            salida[uid] = Persona(uid, u.codigo, nombre, False, False, None, ficha.get("foto_url"))
    return salida


def persona(db: Session, uid: uuid.UUID) -> Persona | None:
    return personas(db, {uid}).get(uid)


def es_rifador(db: Session, uid: uuid.UUID) -> bool:
    return db.get(PerfilRifador, uid) is not None


def es_del_panel_solamente(db: Session, uid: uuid.UUID) -> bool:
    roles = set(db.scalars(select(UsuarioRol.rol).where(UsuarioRol.usuario_id == uid)))
    return bool(roles) and roles <= {str(r) for r in ROLES_PANEL}


def buscar_usuario(db: Session, ident: str) -> Usuario | None:
    """Por uuid o por código «US-100214»."""
    ident = (ident or "").strip()
    try:
        return db.get(Usuario, uuid.UUID(ident))
    except ValueError:
        return db.scalar(select(Usuario).where(Usuario.codigo == ident.upper()))
