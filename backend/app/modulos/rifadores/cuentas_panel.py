"""La persona del equipo que confirma la cuenta bancaria de un rifador, o la devuelve con motivo (R5, panel).

    listar(db, pag, estado) -> (list[dict], total)     # la más antigua por confirmar primero
    detalle(db, cuenta_id) -> dict
    decidir(db, actor, cuenta_id, decision, motivo_codigo, motivo_detalle) -> dict      # hace commit

- Sin confirmar no sale ningún pago: ni el automático (`desembolsos_automaticos.condiciones`) ni el que aprueba una
  persona (`CUENTA_NO_VERIFICADA`).
- Se puede devolver una cuenta que ya estaba confirmada (por si algo aparece después) y confirmar una devuelta. Solo la
  activa: si el rifador ya la cambió, se revisa la nueva.
- El número completo no se ve nunca: se compara la certificación con los últimos 4 y el titular.
- El rifador lee el motivo y el detalle; nadie confirma su propia cuenta.
"""

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, NoEncontrado, SinPermiso
from app.core.paginacion import Paginacion
from app.core.proveedores import obtener as obtener_interfaz
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos.servicio import PREFIJO_REFERENCIA
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos
from app.modulos.rifadores import boveda, servicio
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador, TipoCuenta

LISTA_DEVOLVER = "devolver_cuenta_bancaria"
_FILTROS = {
    "por_confirmar": (CuentaBancaria.confirmada.is_(False), CuentaBancaria.devuelta_en.is_(None)),
    "devuelta": (CuentaBancaria.devuelta_en.is_not(None),),
    "confirmada": (CuentaBancaria.confirmada.is_(True),),
    "todas": (),
}


def _fila(db: Session, c: CuentaBancaria) -> dict[str, Any]:
    perfil, persona = db.get(PerfilRifador, c.rifador_id), db.get(Usuario, c.rifador_id)
    assert perfil is not None
    quien = db.get(Usuario, c.revisada_por) if c.revisada_por else None
    en_archivo = c.certificacion_ref.startswith(PREFIJO_REFERENCIA)
    return {
        "id": c.id,
        "estado": c.estado,
        "estado_visible": servicio.ESTADO_CUENTA_VISIBLE[c.estado],
        "activa": c.activa,
        "rifador_id": c.rifador_id,
        "usuario_codigo": persona.codigo if persona else None,
        "nombre_titular": perfil.nombre_titular,
        "titular_coincide": servicio.mismo_nombre(c.titular, perfil.nombre_titular),
        "banco": c.banco,
        "tipo": c.tipo,
        "tipo_visible": servicio.TIPO_CUENTA_VISIBLE[TipoCuenta(c.tipo)],
        "ultimos4": c.ultimos4,
        "titular": c.titular,
        "certificacion_ref": c.certificacion_ref,
        "certificacion_url": f"/archivos/{c.certificacion_ref}/contenido" if en_archivo else None,
        "lectura": c.certificacion_lectura,
        "registrada_en": reloj.en_zona(c.creada_en),
        "verificada_en": reloj.en_zona(c.verificada_en),
        "devuelta_en": reloj.en_zona(c.devuelta_en),
        "motivo_codigo": c.motivo_devolucion,
        "motivo": c.motivo_texto,
        "motivo_detalle": c.detalle_devolucion,
        "revisada_por": f"{quien.nombres or ''} {quien.apellidos or ''}".strip() or quien.codigo if quien else None,
    }


def listar(db: Session, pag: Paginacion, estado: str) -> tuple[list[dict[str, Any]], int]:
    filtro = [CuentaBancaria.activa.is_(True), *_FILTROS[estado]]
    total = db.scalar(select(func.count()).select_from(CuentaBancaria).where(*filtro)) or 0
    q = (
        select(CuentaBancaria)
        .where(*filtro)
        .order_by(CuentaBancaria.creada_en, CuentaBancaria.id)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    )
    return [_fila(db, c) for c in db.scalars(q)], total


def _cuenta(db: Session, cuenta_id: uuid.UUID, bloquear: bool = False) -> CuentaBancaria:
    c = db.get(CuentaBancaria, cuenta_id, with_for_update=bloquear or None, populate_existing=bloquear)
    if c is None:
        raise NoEncontrado("No encontramos esa cuenta bancaria.", "CUENTA_BANCARIA_NO_ENCONTRADA")
    return c


def detalle(db: Session, cuenta_id: uuid.UUID) -> dict[str, Any]:
    return _fila(db, _cuenta(db, cuenta_id))


def _confirmada_antes(db: Session, c: CuentaBancaria) -> CuentaBancaria | None:
    """La cuenta que reemplazó, si es la misma (solo renovó la certificación): no vuelve a esperar."""
    anterior = db.scalar(
        select(CuentaBancaria)
        .where(CuentaBancaria.rifador_id == c.rifador_id, CuentaBancaria.creada_en < c.creada_en)
        .order_by(CuentaBancaria.creada_en.desc())
        .limit(1)
    )
    misma = anterior and c.huella_numero and anterior.huella_numero == c.huella_numero and anterior.tipo == c.tipo
    # La que volvió porque no teníamos el número completo ya había hecho su espera.
    valia = anterior and (
        anterior.confirmada or (anterior.motivo_devolucion == boveda.SIN_NUMERO and anterior.verificada_en)
    )
    return anterior if misma and valia else None


def decidir(
    db: Session,
    actor: Usuario,
    cuenta_id: uuid.UUID,
    decision: str,
    motivo_codigo: str | None = None,
    motivo_detalle: str | None = None,
) -> dict[str, Any]:
    vista = _cuenta(db, cuenta_id)
    if vista.rifador_id == actor.id:
        raise SinPermiso("No puedes confirmar tu propia cuenta bancaria. Pásala a otra persona del equipo.")
    # Mismo orden que `guardar_cuenta`: primero el perfil. Así una cuenta que se está cambiando no se confirma.
    servicio.perfil_de(db, vista.rifador_id, bloquear=True)
    c = _cuenta(db, cuenta_id, bloquear=True)
    if not c.activa:
        raise Conflicto("CUENTA_BANCARIA_REEMPLAZADA", "El rifador ya cambió esta cuenta. Revisa la nueva.")
    ahora = reloj.ahora()
    datos: dict[str, Any] = {"rifador_id": str(c.rifador_id), "ultimos4": c.ultimos4, "estado_anterior": c.estado}
    terminada = f"{c.banco}, terminada en {c.ultimos4}"
    if decision == "confirmar":
        if c.confirmada:
            raise Conflicto("CUENTA_BANCARIA_YA_REVISADA", "Esta cuenta ya está confirmada.")
        if c.motivo_devolucion == boveda.SIN_NUMERO:
            boveda.exigir_numero(c)
        anterior = _confirmada_antes(db, c)
        c.confirmada = True
        c.verificada_en = (anterior.verificada_en if anterior else None) or ahora
        c.devuelta_en = c.motivo_devolucion = c.motivo_texto = c.detalle_devolucion = None
        accion, titulo = "rifador.cuenta_bancaria_confirmada", "Confirmamos tu cuenta bancaria"
        texto = f"{terminada}. Ahí te llegan los pagos de tus rifas."
    else:
        motivo = motivos.validar(db, LISTA_DEVOLVER, motivo_codigo, motivo_detalle)
        if c.devuelta_en is not None:
            raise Conflicto("CUENTA_BANCARIA_YA_REVISADA", "Esta cuenta ya se devolvió. Falta que la corrijan.")
        c.confirmada, c.verificada_en = False, None
        c.devuelta_en, c.motivo_devolucion, c.motivo_texto = ahora, motivo.codigo, motivo.texto
        c.detalle_devolucion = (motivo_detalle or "").strip() or None
        datos |= {"motivo_codigo": motivo.codigo, "motivo_detalle": c.detalle_devolucion}
        accion, titulo = "rifador.cuenta_bancaria_devuelta", "Corrige tu cuenta bancaria"
        texto = f"{terminada}: {servicio.motivo_cuenta(c)} Mientras tanto no salen pagos a esa cuenta."
    c.revisada_por = actor.id
    auditoria.registrar(db, accion, "cuenta_bancaria", c.id, actor, datos)
    # De seguridad: no se puede apagar y sale de una vez.
    obtener_interfaz("avisos").avisar(
        db, c.rifador_id, "seguridad", titulo, texto, app="rifadores", enlace=("mi_banco", {})
    )
    db.commit()
    db.refresh(c)
    mensaje = "Cuenta confirmada." if c.confirmada else "Cuenta devuelta. Le avisamos al rifador qué debe corregir."
    return {"mensaje": mensaje, "cuenta": _fila(db, c)}
