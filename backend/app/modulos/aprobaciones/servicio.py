"""Contrato público de la doble aprobación (COMUN §8.3): una persona pide, otra distinta aprueba o rechaza.

    registrar_accion(accion, objeto_tipo, permiso_pedir, permiso_aprobar, al_aprobar,
                     validar_pedido=None, separacion=None, *, lista_motivos, lista_rechazo=None, titulo=None)
    acciones() -> list[AccionAprobable]
    pedir(db, actor, accion, objeto_id, motivo_codigo, motivo_detalle, datos) -> Aprobacion
    aprobar(db, actor, ident, nota) -> Aprobacion
    rechazar(db, actor, ident, motivo_codigo, motivo_detalle) -> Aprobacion
    cancelar(db, actor, ident) -> Aprobacion
    obtener(db, ident) -> Aprobacion                       # por uuid o por código «DA-000001»
    listar(db, pag, estado=None, accion=None, ...) -> (list[Aprobacion], total)
    salida(db, aprobacion, lector) -> dict                 # para la API, con «puedes_*» de quien mira

Cómo registra una acción el módulo dueño (al importar su módulo):

    def al_aprobar(db, aprobacion, actor) -> dict:      # se ejecuta en la MISMA transacción de la aprobación;
        ...                                            # si lanza, nada cambia y la API responde ese error.
        return {"resultado": "..."}                     # queda en aprobacion.resultado

    def validar_pedido(db, objeto_id, datos, actor) -> dict | None:   # valida y normaliza `datos` al pedir;
        ...                                            # si devuelve "rifa_codigo", se guarda en la aprobación

    def separacion(db, aprobacion, actor, paso) -> str | None:        # paso: «pedir» | «aprobar» | «rechazar»
        ...                                            # devuelve la razón si esa persona no puede (409)

    registrar_accion("rifa.reabrir", "rifa", "rifas.reabrir", "rifas.reabrir", al_aprobar,
                     validar_pedido, separacion, lista_motivos="reabrir_rifa", lista_rechazo="rechazo_reapertura")

Reglas del servidor: quien pide no aprueba ni rechaza (409 MISMA_PERSONA); permisos de pedir y aprobar por
acción (403 SIN_PERMISO / SOLO_LECTURA); separación opcional (409 SEPARACION_DE_FUNCIONES); una sola
aprobación pendiente por acción y objeto (409 APROBACION_PENDIENTE); estados con MAQUINA_APROBACION.
Cada paso deja evento en la bitácora.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import MAQUINA_APROBACION, Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos

AlAprobar = Callable[[Session, Aprobacion, Usuario], dict[str, Any]]
ValidarPedido = Callable[[Session, str, dict[str, Any], Usuario], dict[str, Any] | None]
Separacion = Callable[[Session, Aprobacion, Usuario, str], str | None]

# Rechazo de una acción que no declara lista de motivos de rechazo: código libre (por omisión «otro») y
# detalle con este mínimo (el mismo mínimo general de los motivos del panel).
MINIMO_DETALLE_RECHAZO_LIBRE = 10


@dataclass(frozen=True)
class AccionAprobable:
    accion: str
    objeto_tipo: str
    permiso_pedir: str
    permiso_aprobar: str
    al_aprobar: AlAprobar
    lista_motivos: str
    lista_rechazo: str | None = None
    validar_pedido: ValidarPedido | None = None
    separacion: Separacion | None = None
    titulo: str = ""


_ACCIONES: dict[str, AccionAprobable] = {}


def registrar_accion(
    accion: str,
    objeto_tipo: str,
    permiso_pedir: str,
    permiso_aprobar: str,
    al_aprobar: AlAprobar,
    validar_pedido: ValidarPedido | None = None,
    separacion: Separacion | None = None,
    *,
    lista_motivos: str,
    lista_rechazo: str | None = None,
    titulo: str | None = None,
) -> AccionAprobable:
    """Registra (o reemplaza) una acción con doble aprobación. Idempotente."""
    definida = AccionAprobable(
        accion=accion,
        objeto_tipo=objeto_tipo,
        permiso_pedir=permiso_pedir,
        permiso_aprobar=permiso_aprobar,
        al_aprobar=al_aprobar,
        lista_motivos=lista_motivos,
        lista_rechazo=lista_rechazo,
        validar_pedido=validar_pedido,
        separacion=separacion,
        titulo=titulo or accion,
    )
    _ACCIONES[accion] = definida
    return definida


def acciones() -> list[AccionAprobable]:
    return sorted(_ACCIONES.values(), key=lambda a: a.accion)


def _accion(accion: str) -> AccionAprobable:
    definida = _ACCIONES.get(accion)
    if definida is None:
        raise ErrorClover(
            "ACCION_DESCONOCIDA",
            "Esa acción no se puede pedir con doble aprobación.",
            422,
            detalles={"accion": accion, "acciones": sorted(_ACCIONES)},
        )
    return definida


def _evento(db: Session, accion: str, ap: Aprobacion, actor: Usuario, extra: dict[str, Any] | None = None) -> None:
    datos = {
        "codigo": ap.codigo,
        "accion": ap.accion,
        "objeto_tipo": ap.objeto_tipo,
        "objeto_id": ap.objeto_id,
        "rifa_codigo": ap.rifa_codigo,
        **(extra or {}),
    }
    auditoria.registrar(db, accion, "aprobacion", ap.id, actor, datos)


def _separacion(db: Session, definida: AccionAprobable, ap: Aprobacion, actor: Usuario, paso: str) -> None:
    if definida.separacion is None:
        return
    razon = definida.separacion(db, ap, actor, paso)
    if razon:
        raise ErrorClover("SEPARACION_DE_FUNCIONES", razon, 409, detalles={"paso": paso})


def pedir(
    db: Session,
    actor: Usuario,
    accion: str,
    objeto_id: str,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
    datos: dict[str, Any] | None = None,
    *,
    commit: bool = True,
) -> Aprobacion:
    """Primera aprobación. `commit=False`: el pedido es parte de otra decisión, que lo confirma al terminar."""
    definida = _accion(accion)
    permisos.exigir(db, actor, definida.permiso_pedir)
    objeto_id = (objeto_id or "").strip()
    if not objeto_id:
        raise ErrorClover("OBJETO_REQUERIDO", "Di sobre qué objeto es el pedido.", 422)
    motivo = motivos.validar(db, definida.lista_motivos, motivo_codigo, motivo_detalle)
    datos = dict(datos or {})
    if definida.validar_pedido is not None:
        normalizados = definida.validar_pedido(db, objeto_id, datos, actor)
        if normalizados is not None:
            datos = dict(normalizados)
    ya = db.scalar(
        select(Aprobacion).where(
            Aprobacion.accion == accion,
            Aprobacion.objeto_id == objeto_id,
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )
    if ya is not None:
        raise Conflicto(
            "APROBACION_PENDIENTE",
            f"Ya hay un pedido pendiente sobre esto ({ya.codigo}). Resuélvelo o retíralo antes de pedir otro.",
            detalles={"id": str(ya.id), "codigo": ya.codigo},
        )
    ahora = reloj.ahora()
    ap = Aprobacion(
        id=uuid.uuid4(),
        accion=accion,
        objeto_tipo=definida.objeto_tipo,
        objeto_id=objeto_id,
        rifa_codigo=datos.get("rifa_codigo"),
        estado=EstadoAprobacion.PENDIENTE,
        motivo_codigo=motivo.codigo,
        motivo_detalle=(motivo_detalle or "").strip(),
        datos=datos,
        pedida_por=actor.id,
        pedida_en=ahora,
    )
    _separacion(db, definida, ap, actor, "pedir")
    db.add(ap)
    db.flush()
    db.refresh(ap)  # trae el código «DA-…» que pone la base
    _evento(db, "aprobacion.pedida", ap, actor, {"motivo_codigo": ap.motivo_codigo, "motivo": ap.motivo_detalle})
    if commit:
        db.commit()
    return ap


def obtener(db: Session, ident: str, bloquear: bool = False) -> Aprobacion:
    try:
        filtro = Aprobacion.id == uuid.UUID(str(ident))
    except ValueError:
        filtro = Aprobacion.codigo == str(ident).upper()
    q = select(Aprobacion).where(filtro)
    if bloquear:
        q = q.with_for_update()
    ap = db.scalar(q)
    if ap is None:
        raise NoEncontrado("No encontramos esa aprobación.", "APROBACION_NO_ENCONTRADA")
    return ap


def _resolver(db: Session, actor: Usuario, ident: str, hacia: EstadoAprobacion) -> tuple[Aprobacion, AccionAprobable]:
    ap = obtener(db, ident, bloquear=True)
    definida = _accion(ap.accion)
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    MAQUINA_APROBACION.validar(ap.estado, hacia)
    if ap.pedida_por == actor.id:
        raise Conflicto(
            "MISMA_PERSONA",
            "Tú pediste este cambio: la segunda aprobación la da otra persona del equipo.",
            detalles={"pedida_por": str(ap.pedida_por)},
        )
    permisos.exigir(db, actor, definida.permiso_aprobar)
    _separacion(db, definida, ap, actor, "aprobar" if hacia == EstadoAprobacion.APROBADA else "rechazar")
    return ap, definida


def aprobar(db: Session, actor: Usuario, ident: str, nota: str | None = None) -> Aprobacion:
    """Segunda aprobación: ejecuta la acción en la misma transacción. Si falla, no cambia nada."""
    try:
        ap, definida = _resolver(db, actor, ident, EstadoAprobacion.APROBADA)
        resultado = definida.al_aprobar(db, ap, actor) or {}
        ap.estado = EstadoAprobacion.APROBADA
        ap.resuelta_por = actor.id
        ap.resuelta_en = reloj.ahora()
        ap.nota = (nota or "").strip() or None
        ap.resultado = resultado
        _evento(db, "aprobacion.aprobada", ap, actor, {"nota": ap.nota, "resultado": resultado})
        db.commit()
    except Exception:
        db.rollback()
        raise
    return ap


def rechazar(
    db: Session, actor: Usuario, ident: str, motivo_codigo: str | None, motivo_detalle: str | None
) -> Aprobacion:
    try:
        ap, definida = _resolver(db, actor, ident, EstadoAprobacion.RECHAZADA)
        detalle = (motivo_detalle or "").strip()
        if definida.lista_rechazo:
            codigo = motivos.validar(db, definida.lista_rechazo, motivo_codigo, motivo_detalle).codigo
        else:
            codigo = (motivo_codigo or "").strip()[:48] or "otro"
            if len(detalle) < MINIMO_DETALLE_RECHAZO_LIBRE:
                raise ErrorClover(
                    "MOTIVO_REQUERIDO",
                    f"Escribe el motivo con al menos {MINIMO_DETALLE_RECHAZO_LIBRE} caracteres.",
                    422,
                    detalles={"minimo": MINIMO_DETALLE_RECHAZO_LIBRE, "lista": None, "campo": "motivo_detalle"},
                )
            if len(detalle) > motivos.MAXIMO_DETALLE:
                raise ErrorClover(
                    "MOTIVO_MUY_LARGO",
                    f"El motivo no puede pasar de {motivos.MAXIMO_DETALLE} caracteres.",
                    422,
                    detalles={"maximo": motivos.MAXIMO_DETALLE},
                )
        ap.estado = EstadoAprobacion.RECHAZADA
        ap.resuelta_por = actor.id
        ap.resuelta_en = reloj.ahora()
        ap.rechazo_motivo_codigo = codigo
        ap.rechazo_motivo_detalle = detalle
        _evento(db, "aprobacion.rechazada", ap, actor, {"motivo_codigo": codigo, "motivo": detalle})
        db.commit()
    except Exception:
        db.rollback()
        raise
    return ap


def cancelar(db: Session, actor: Usuario, ident: str) -> Aprobacion:
    try:
        ap = obtener(db, ident, bloquear=True)
        if permisos.es_solo_lectura(actor):
            raise permisos.error_solo_lectura()
        if ap.pedida_por != actor.id:
            raise ErrorClover(
                "SOLO_QUIEN_PIDIO", "Solo quien hizo el pedido lo puede retirar.", 403, detalles={"codigo": ap.codigo}
            )
        MAQUINA_APROBACION.validar(ap.estado, EstadoAprobacion.CANCELADA)
        ap.estado = EstadoAprobacion.CANCELADA
        ap.resuelta_por = actor.id
        ap.resuelta_en = reloj.ahora()
        _evento(db, "aprobacion.cancelada", ap, actor)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return ap


def listar(
    db: Session,
    pag: Paginacion,
    estado: str | None = None,
    accion: str | None = None,
    objeto_tipo: str | None = None,
    objeto_id: str | None = None,
    rifa_codigo: str | None = None,
) -> tuple[list[Aprobacion], int]:
    filtros = []
    if estado and estado != "todas":
        filtros.append(Aprobacion.estado == estado)
    if accion:
        filtros.append(Aprobacion.accion == accion)
    if objeto_tipo:
        filtros.append(Aprobacion.objeto_tipo == objeto_tipo)
    if objeto_id:
        filtros.append(Aprobacion.objeto_id == objeto_id)
    if rifa_codigo:
        filtros.append(Aprobacion.rifa_codigo == rifa_codigo.upper())
    total = db.scalar(select(func.count()).select_from(Aprobacion).where(*filtros)) or 0
    filas = db.scalars(
        select(Aprobacion)
        .where(*filtros)
        .order_by(Aprobacion.pedida_en.desc(), Aprobacion.codigo.desc())
        .offset(pag.desde)
        .limit(pag.por_pagina)
    )
    return list(filas), total


# ---- Salida para la API ----------------------------------------------------------------------------------


def _persona(u: Usuario | None) -> dict[str, Any] | None:
    if u is None:
        return None
    nombre = " ".join(x for x in (u.nombres, u.apellidos) if x) or u.alias or u.usuario_panel or u.codigo
    return {"id": str(u.id), "codigo": u.codigo, "nombre": nombre, "clave": u.usuario_panel}


def _puede(db: Session, ap: Aprobacion, lector: Usuario, paso: str) -> tuple[bool, str | None]:
    if ap.estado != EstadoAprobacion.PENDIENTE:
        return False, "Este pedido ya se resolvió."
    if permisos.es_solo_lectura(lector):
        return False, permisos.MENSAJE_SOLO_LECTURA
    if paso == "cancelar":
        return (True, None) if ap.pedida_por == lector.id else (False, "Solo quien hizo el pedido lo puede retirar.")
    definida = _ACCIONES.get(ap.accion)
    if definida is None:
        return False, "Esta acción ya no está disponible."
    if not permisos.puede(db, lector, definida.permiso_aprobar):
        return False, permisos.MENSAJE_SIN_PERMISO
    if ap.pedida_por == lector.id:
        return False, "Tú pediste este cambio: la segunda aprobación la da otra persona del equipo."
    if definida.separacion is not None:
        razon = definida.separacion(db, ap, lector, paso)
        if razon:
            return False, razon
    return True, None


def salida(db: Session, ap: Aprobacion, lector: Usuario) -> dict[str, Any]:
    pide = db.get(Usuario, ap.pedida_por)
    resuelve = db.get(Usuario, ap.resuelta_por) if ap.resuelta_por else None
    definida = _ACCIONES.get(ap.accion)
    textos = {m.codigo: m.texto for m in motivos.listar(db, definida.lista_motivos)} if definida else {}
    textos_rechazo = (
        {m.codigo: m.texto for m in motivos.listar(db, definida.lista_rechazo)}
        if definida and definida.lista_rechazo
        else {}
    )
    puede_aprobar, razon = _puede(db, ap, lector, "aprobar")
    puede_rechazar, _ = _puede(db, ap, lector, "rechazar")
    puede_cancelar, _ = _puede(db, ap, lector, "cancelar")
    segunda = None
    rechazo = None
    if ap.estado == EstadoAprobacion.APROBADA:
        segunda = {"quien": _persona(resuelve), "cuando": ap.resuelta_en, "nota": ap.nota}
    elif ap.estado == EstadoAprobacion.RECHAZADA:
        rechazo = {
            "quien": _persona(resuelve),
            "cuando": ap.resuelta_en,
            "motivo_codigo": ap.rechazo_motivo_codigo,
            "motivo_texto": textos_rechazo.get(ap.rechazo_motivo_codigo or ""),
            "motivo_detalle": ap.rechazo_motivo_detalle,
        }
    return {
        "id": str(ap.id),
        "codigo": ap.codigo,
        "accion": ap.accion,
        "titulo": definida.titulo if definida else ap.accion,
        "objeto_tipo": ap.objeto_tipo,
        "objeto_id": ap.objeto_id,
        "rifa_codigo": ap.rifa_codigo,
        "estado": ap.estado,
        "motivo": {
            "codigo": ap.motivo_codigo,
            "texto": textos.get(ap.motivo_codigo),
            "detalle": ap.motivo_detalle,
        },
        "datos": ap.datos or {},
        "primera": {"quien": _persona(pide), "cuando": ap.pedida_en},
        "segunda": segunda,
        "rechazo": rechazo,
        "cancelada_en": ap.resuelta_en if ap.estado == EstadoAprobacion.CANCELADA else None,
        "resultado": ap.resultado,
        "puedes_aprobar": puede_aprobar,
        "puedes_rechazar": puede_rechazar,
        "puedes_cancelar": puede_cancelar,
        "razon": razon,
    }
