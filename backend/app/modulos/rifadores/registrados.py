"""Todas las cuentas de la gente, la más nueva primero (A3, pestaña «Registrados»).

    listar(db, actor, pag, tipo, busqueda) -> (list[dict], total)     # hace commit: queda en la bitácora

La cola de verificaciones solo trae a quien ya envió sus documentos. Aquí sale cualquiera desde que crea la cuenta:
quien compra, y quien empezó su registro de rifador y no lo ha terminado. No sale el equipo del panel ni una cuenta
eliminada. El correo y el celular van enmascarados.
"""

from typing import Any

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.paginacion import Paginacion
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import ROLES_PANEL, Canal, Sesion, Usuario, UsuarioRol
from app.modulos.acceso.panel import enmascarar_destino
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.rifadores.modelos import EstadoVerificacion, PerfilRifador, VerificacionIdentidad
from app.modulos.rifas.modelos import EstadoRifa, Rifa

ESTADO_VISIBLE = {
    "comprador": "Comprador",
    EstadoVerificacion.SIN_ENVIAR: "No ha terminado el registro",
    EstadoVerificacion.EN_REVISION_MANUAL: "Por revisar",
    EstadoVerificacion.APROBADA: "Verificado",
    EstadoVerificacion.RECHAZADA: "Rechazado",
}


def _busca(texto: str) -> Any:
    # Lo que escribe la persona es texto, no un patrón: «%» y «_» se buscan tal cual.
    patron = "%" + texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    nombre = func.concat_ws(" ", Usuario.nombres, Usuario.apellidos)
    return or_(*(c.ilike(patron, escape="\\") for c in (
        nombre, Usuario.codigo, Usuario.alias, Usuario.correo, PerfilRifador.nombre_titular,
    )))  # fmt: skip


def _grupo(db: Session, q: Select[Any]) -> dict[Any, Any]:
    return {clave: valor for clave, valor in db.execute(q).all()}


def listar(
    db: Session, actor: Usuario, pag: Paginacion, tipo: str = "todos", busqueda: str | None = None
) -> tuple[list[dict[str, Any]], int]:
    del_equipo = select(UsuarioRol.usuario_id).where(UsuarioRol.rol.in_(ROLES_PANEL))
    filtro: list[Any] = [
        Usuario.eliminado_en.is_(None),
        Usuario.usuario_panel.is_(None),
        Usuario.id.not_in(del_equipo),
    ]
    if tipo == "rifadores":
        filtro.append(PerfilRifador.usuario_id.is_not(None))
    elif tipo == "compradores":
        filtro.append(PerfilRifador.usuario_id.is_(None))
    elif tipo == "sin_terminar":
        filtro.append(PerfilRifador.estado_verificacion == EstadoVerificacion.SIN_ENVIAR)
    if busqueda and busqueda.strip():
        filtro.append(_busca(busqueda.strip()))
    base = select(Usuario, PerfilRifador).outerjoin(PerfilRifador, PerfilRifador.usuario_id == Usuario.id)
    total = db.scalar(select(func.count()).select_from(base.where(*filtro).subquery())) or 0
    filas = db.execute(
        base.where(*filtro).order_by(Usuario.creado_en.desc(), Usuario.id).offset(pag.desde).limit(pag.por_pagina)
    ).all()

    ids = [u.id for u, _ in filas]
    entradas = _grupo(
        db,
        select(Sesion.usuario_id, func.max(Sesion.creada_en))
        .where(Sesion.usuario_id.in_(ids))
        .group_by(Sesion.usuario_id),
    )
    boletos = _grupo(
        db,
        select(Boleto.titular_id, func.count())
        .where(Boleto.titular_id.in_(ids), Boleto.estado != EstadoBoleto.ANULADO)
        .group_by(Boleto.titular_id),
    )
    rifas = _grupo(db, select(Rifa.rifador_id, func.count()).where(Rifa.rifador_id.in_(ids)).group_by(Rifa.rifador_id))
    borradores = _grupo(
        db,
        select(Rifa.rifador_id, func.count())
        .where(Rifa.rifador_id.in_(ids), Rifa.estado == EstadoRifa.BORRADOR)
        .group_by(Rifa.rifador_id),
    )
    con_envio = set(
        db.scalars(select(VerificacionIdentidad.rifador_id).where(VerificacionIdentidad.rifador_id.in_(ids)))
    )
    salida = [
        {
            "usuario_codigo": u.codigo,
            "nombre": " ".join(x for x in (u.nombres, u.apellidos) if x)
            or (p.nombre_titular if p else None)
            or u.alias
            or None,
            "tipo": "rifador" if p else "comprador",
            "estado": (clave := p.estado_verificacion if p else "comprador"),
            "estado_visible": ESTADO_VISIBLE[clave],
            "con_documentos": u.id in con_envio,
            "correo": enmascarar_destino(Canal.CORREO, u.correo) if u.correo else None,
            "correo_confirmado": u.correo_confirmado_en is not None,
            "celular": enmascarar_destino(Canal.CELULAR, u.celular) if u.celular else None,
            "celular_confirmado": u.celular_confirmado_en is not None,
            "ciudad": (p.ciudad if p else None) or u.ciudad,
            "creada_en": reloj.en_zona(u.creado_en),
            "ultimo_ingreso": reloj.en_zona(entradas[u.id]) if u.id in entradas else None,
            "boletos": boletos.get(u.id, 0),
            "rifas": rifas.get(u.id, 0),
            "rifas_en_borrador": borradores.get(u.id, 0),
            "bloqueada": acceso.cuenta_bloqueada(db, u.id),
        }
        for u, p in filas
    ]
    auditoria.registrar(
        db,
        "panel.cuentas_consultadas",
        "usuario",
        None,
        actor,
        {"tipo": tipo, "pagina": pag.pagina, "resultados": len(salida), "total": total},
    )
    db.commit()
    return salida, total
