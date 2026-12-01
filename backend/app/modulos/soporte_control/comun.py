"""Piezas comunes del módulo: personas para la API, plazos con días hábiles, historial corto y avisos."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import NoEncontrado
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.acceso.notificador import notificador
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control import declaraciones
from app.modulos.soporte_control.modelos import SopEventoCaso

ROL_LEGIBLE = {
    "superadministrador": "Superadministrador",
    "administrador": "Superadministrador",
    "operaciones": "Operaciones",
    "cumplimiento": "Cumplimiento",
    "finanzas": "Finanzas",
    "moderacion": "Moderación",
    "fiscalizacion": "Fiscalización · solo lectura",
    "fiscalizador": "Fiscalización · solo lectura",
}


def nombre(u: Usuario) -> str:
    return " ".join(x for x in (u.nombres, u.apellidos) if x) or u.alias or u.usuario_panel or u.codigo


def persona_equipo(u: Usuario | None) -> dict[str, Any] | None:
    """Persona del panel (responsable, quien decide): nombre completo, usuario del panel y rol legible."""
    if u is None:
        return None
    roles = permisos.roles_panel(u)
    return {
        "id": str(u.id),
        "codigo": u.codigo,
        "nombre": nombre(u),
        "clave": u.usuario_panel,
        "rol": ROL_LEGIBLE.get(roles[0]) if roles else None,
    }


def persona_app(u: Usuario | None) -> dict[str, Any] | None:
    """Usuario de las apps visto desde el panel: alias o nombre público, nunca el documento completo."""
    if u is None:
        return None
    return {
        "id": str(u.id),
        "codigo": u.codigo,
        "alias": u.alias,
        "nombre": u.nombre_publico,
        "documento": u.documento_enmascarado,
        "creada_en": u.creado_en,
    }


def usuario_por_codigo(db: Session, ident: str) -> Usuario:
    """Por código «US-100552» o por id (uuid)."""
    try:
        u = db.get(Usuario, uuid.UUID(str(ident)))
    except ValueError:
        u = db.scalar(select(Usuario).where(Usuario.codigo == str(ident).upper()))
    if u is None:
        raise NoEncontrado("No encontramos esa cuenta.", "USUARIO_NO_ENCONTRADO")
    return u


def rifa_por_codigo(db: Session, codigo: str) -> Rifa:
    r = db.scalar(select(Rifa).where(Rifa.codigo == str(codigo).strip().upper()))
    if r is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return r


def mas_dias_habiles(db: Session, desde: datetime, clave_parametro: str) -> datetime:
    """`desde` + N días hábiles (lunes a viernes, sin festivos de Colombia), a la misma hora."""
    dias = int(declaraciones.valor(db, clave_parametro))
    return catalogo.sumar_dias_habiles(db, desde, dias)


def evento(
    db: Session,
    accion: str,
    detalle: str = "",
    actor: Usuario | None = None,
    caso_id: uuid.UUID | None = None,
    alerta_id: uuid.UUID | None = None,
) -> None:
    db.add(
        SopEventoCaso(
            caso_id=caso_id,
            alerta_id=alerta_id,
            actor_id=actor.id if actor else None,
            accion=accion,
            detalle=detalle,
            ocurrido_en=reloj.ahora(),
        )
    )


def avisar(db: Session, u: Usuario | None, asunto: str, cuerpo: str) -> None:
    """Aviso al usuario por su correo o celular (en ensayo va al buzón simulado). Nunca rompe la operación."""
    if u is None:
        return
    canal, destino = ("correo", u.correo) if u.correo else ("celular", u.celular)
    if not destino:
        return
    notificador().enviar(db, canal, destino, asunto, cuerpo)


def historial(db: Session, caso_id: uuid.UUID | None = None, alerta_id: uuid.UUID | None = None) -> list[dict]:
    q = select(SopEventoCaso).order_by(SopEventoCaso.id.desc()).limit(50)
    q = q.where(SopEventoCaso.caso_id == caso_id) if caso_id else q.where(SopEventoCaso.alerta_id == alerta_id)
    filas = list(db.scalars(q))
    actores = {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_({f.actor_id for f in filas})))}
    salida = []
    for f in filas:
        actor = actores.get(f.actor_id) if f.actor_id else None
        if actor is None:
            quien = "Sistema"
        elif permisos.tiene_acceso_panel(actor):
            quien = nombre(actor)
        else:
            quien = actor.alias or actor.nombre_publico
        salida.append({"cuando": f.ocurrido_en, "quien": quien, "accion": f.accion, "detalle": f.detalle})
    return salida
