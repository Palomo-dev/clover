"""Suspender y reanudar todas las ventas.

suspender(db, actor, motivo_codigo, motivo_detalle) -> EstadoVentas        # una persona, inmediato
pedir_reanudar(db, actor, motivo_codigo, motivo_detalle) -> EstadoVentas   # queda para la segunda aprobación
estado(db, lector) -> EstadoVentas

Quién la suspendió, cuándo y por qué se lee de la bitácora: no hay otra copia que se pueda desajustar.
"""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso import permisos
from app.modulos.acceso.asignaciones import persona
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo import motivos, ventas
from app.modulos.catalogo.modelos import Motivo, Parametro

ACCION = "ventas.reanudar"
OBJETO = "ventas"
SUSPENDER, REANUDAR = "ventas.suspender", "ventas.reanudar"
SUSPENDIDAS, REANUDADAS = "configuracion.ventas_suspendidas", "configuracion.ventas_reanudadas"


def _interruptor(db: Session) -> Parametro:
    param = db.get(Parametro, ventas.CLAVE, with_for_update=True)
    if param is None:
        raise ErrorClover("PARAMETRO_FALTANTE", "Falta sembrar el interruptor de las ventas.", 500)
    return param


def _cambiar(db: Session, param: Parametro, suspendidas: bool, actor: Usuario, datos: dict[str, Any]) -> None:
    param.valor, param.actualizado_en = suspendidas, reloj.ahora()
    accion = SUSPENDIDAS if suspendidas else REANUDADAS
    auditoria.registrar(db, accion, "parametro", ventas.CLAVE, actor, datos)


def suspender(db: Session, actor: Usuario, motivo_codigo: str | None, motivo_detalle: str | None) -> dict[str, Any]:
    permisos.exigir(db, actor, SUSPENDER)
    motivo = motivos.validar(db, "suspender_ventas", motivo_codigo, motivo_detalle)
    param = _interruptor(db)
    if param.valor is True:
        raise Conflicto("VENTAS_YA_SUSPENDIDAS", "Las ventas ya están suspendidas.")
    datos = {"motivo_codigo": motivo.codigo, "motivo": (motivo_detalle or "").strip()}
    _cambiar(db, param, True, actor, datos)
    db.commit()
    return estado(db, actor)


def pedir_reanudar(
    db: Session, actor: Usuario, motivo_codigo: str | None, motivo_detalle: str | None
) -> dict[str, Any]:
    aprobaciones.pedir(db, actor, ACCION, OBJETO, motivo_codigo, motivo_detalle)
    return estado(db, actor)


def _validar_pedido(db: Session, _objeto: str, _datos: dict[str, Any], _actor: Usuario) -> dict[str, Any]:
    if not ventas.suspendidas(db):
        raise Conflicto("VENTAS_ACTIVAS", "Las ventas ya están abiertas.")
    return {}


def _al_aprobar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    param = _interruptor(db)
    if param.valor is not True:
        raise Conflicto("VENTAS_ACTIVAS", "Las ventas ya están abiertas.")
    datos = {"aprobacion": ap.codigo, "pedida_por": str(ap.pedida_por), "motivo_codigo": ap.motivo_codigo}
    _cambiar(db, param, False, actor, datos)
    return {"ventas_suspendidas": False}


def registrar_acciones() -> None:
    aprobaciones.registrar_accion(
        ACCION,
        OBJETO,
        SUSPENDER,
        REANUDAR,
        _al_aprobar,
        _validar_pedido,
        lista_motivos="reanudar_ventas",
        lista_rechazo="sop_rechazo_configuracion",
        titulo="Reanudar todas las ventas",
    )


def _aviso(db: Session, pedida_por: Any) -> str | None:
    """Quien aprueba es alguien distinto de quien pide. Si no hay nadie más, se dice de una vez."""
    if any(u.id != pedida_por for u in permisos.personas_con(db, REANUDAR)):
        return None
    return "Nadie más del equipo puede aprobar que se reanuden las ventas. Asigna el rol a otra persona."


def _texto_motivo(db: Session, codigo: str) -> str | None:
    return db.scalar(select(Motivo.texto).where(Motivo.lista == "suspender_ventas", Motivo.codigo == codigo))


def estado(db: Session, lector: Usuario) -> dict[str, Any]:
    suspendidas = ventas.suspendidas(db)
    evento = None
    if suspendidas:
        evento = db.scalar(
            select(EventoAuditoria)
            .where(EventoAuditoria.accion == SUSPENDIDAS, EventoAuditoria.entidad_id == ventas.CLAVE)
            .order_by(EventoAuditoria.id.desc())
            .limit(1)
        )
    datos = (evento.datos or {}) if evento else {}
    pedida = db.scalar(
        select(Aprobacion).where(Aprobacion.accion == ACCION, Aprobacion.estado == EstadoAprobacion.PENDIENTE)
    )
    codigo = datos.get("motivo_codigo")
    return {
        "suspendidas": suspendidas,
        "desde": reloj.en_zona(evento.ocurrido_en) if evento else None,
        "por": persona(db.get(Usuario, evento.actor_id)) if evento and evento.actor_id else None,
        "motivo": {
            "codigo": codigo,
            "texto": _texto_motivo(db, codigo),
            "detalle": datos.get("motivo"),
        }
        if codigo
        else None,
        "reanudacion": aprobaciones.salida(db, pedida, lector) if pedida else None,
        "puedes_suspender": permisos.puede(db, lector, SUSPENDER),
        "puedes_reanudar": permisos.puede(db, lector, REANUDAR),
        "aviso": _aviso(db, pedida.pedida_por if pedida else lector.id) if suspendidas else None,
        "texto_publico": ventas.TEXTO_PUBLICO,
    }
