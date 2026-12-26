"""Lo que corre solo. Cada función hace su commit por persona: si una falla, las demás siguen."""

from datetime import time
from typing import Any

import structlog
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Reserva
from app.modulos.juego_responsable import comun, servicio
from app.modulos.juego_responsable.modelos import (
    VIGENTES,
    Autoexclusion,
    CambioLimite,
    EstadoCambio,
    EstadoExclusion,
    LimiteGasto,
    Pausa,
    Periodo,
)
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.trabajos import sigue

log = structlog.get_logger("clover.juego_responsable")
TANDA = 100
HORA_DE_AVISOS = time(8)


def _uno_por_uno(db: Session, consulta: Any, hacer: Any) -> int:
    """Toma una fila a la vez, saltando las que otro está cambiando."""
    n = 0
    while n < TANDA:
        fila = db.scalar(consulta.limit(1).with_for_update(skip_locked=True))
        if fila is None:
            db.rollback()
            break
        hacer(fila)
        db.commit()
        n += 1
        if not sigue():
            break
    return n


def terminar_pausas(db: Session) -> int:
    """Cada minuto. La compra vuelve sola al pasar la hora; aquí se avisa."""

    def hacer(p: Pausa) -> None:
        p.terminada_en = reloj.ahora()
        dueno = db.get(Usuario, p.usuario_id)
        if dueno is not None and servicio.autoexclusion_de(db, dueno) is None:
            eventos.publicar(db, "juego.pausa_terminada", {"usuario_id": str(p.usuario_id), "pausa_id": str(p.id)})

    return _uno_por_uno(db, select(Pausa).where(Pausa.terminada_en.is_(None), Pausa.fin <= reloj.ahora()), hacer)


def preguntar_cambios(db: Session) -> int:
    """Al cumplirse la espera pregunta si todavía lo quiere; si no contesta a tiempo, queda como estaba."""
    ahora = reloj.ahora()

    def preguntar(c: CambioLimite) -> None:
        c.estado = EstadoCambio.POR_CONFIRMAR
        limite = db.get(LimiteGasto, c.limite_id)
        assert limite is not None and c.confirmar_hasta is not None
        eventos.publicar(
            db,
            "juego.confirmar_cambio",
            {
                "usuario_id": str(c.usuario_id),
                "cambio_id": str(c.id),
                "periodo": limite.periodo,
                "moneda": limite.moneda,
                "antes": limite.valor,
                "valor": c.valor_nuevo,
                "hasta": c.confirmar_hasta.isoformat(),
                "pedido_en": c.pedido_en.isoformat(),
            },
        )

    vencidos = db.execute(
        update(CambioLimite)
        .where(
            CambioLimite.estado.in_((EstadoCambio.EN_ESPERA, EstadoCambio.POR_CONFIRMAR)),
            CambioLimite.confirmar_hasta <= ahora,
        )
        .values(estado=EstadoCambio.VENCIDO, resuelto_en=ahora)
    ).rowcount
    db.commit()
    por_preguntar = select(CambioLimite).where(
        CambioLimite.estado == EstadoCambio.EN_ESPERA, CambioLimite.confirmar_desde <= ahora
    )
    return int(vencidos or 0) + _uno_por_uno(db, por_preguntar, preguntar)


def cumplir_plazos(db: Session) -> int:
    """Desde las 08:00: se cumplió el plazo (no reactiva la compra), ya puede confirmar que vuelve, y empezó otro
    periodo de un límite que había llegado al aviso."""
    ahora = reloj.ahora()
    if ahora.astimezone(reloj.ZONA_NEGOCIO).time() < HORA_DE_AVISOS:
        return 0

    def cumplida(ex: Autoexclusion) -> None:
        ex.cumplida_avisada_en = ahora
        eventos.publicar(db, "juego.plazo_cumplido", {"usuario_id": str(ex.usuario_id), "codigo": ex.codigo})

    def puede_volver(ex: Autoexclusion) -> None:
        ex.regreso_preguntado_en = ahora
        eventos.publicar(db, "juego.confirmar_regreso", {"usuario_id": str(ex.usuario_id), "codigo": ex.codigo})

    def no_respondio(ex: Autoexclusion) -> None:
        ex.estado = EstadoExclusion.ACTIVA
        servicio.olvidar_regreso(ex)

    n = _uno_por_uno(
        db,
        select(Autoexclusion).where(
            Autoexclusion.estado == EstadoExclusion.ACTIVA,
            Autoexclusion.fin <= ahora,
            Autoexclusion.cumplida_avisada_en.is_(None),
        ),
        cumplida,
    )
    volviendo = select(Autoexclusion).where(Autoexclusion.estado == EstadoExclusion.VOLVIENDO)
    n += _uno_por_uno(db, volviendo.where(Autoexclusion.regreso_hasta < ahora), no_respondio)
    n += _uno_por_uno(
        db,
        volviendo.where(Autoexclusion.regreso_desde <= ahora, Autoexclusion.regreso_preguntado_en.is_(None)),
        puede_volver,
    )
    for periodo in Periodo:
        n += _renovados(db, periodo)
    return n


def _renovados(db: Session, periodo: Periodo) -> int:
    def hacer(x: LimiteGasto) -> None:
        x.avisado_periodo = None
        dueno = db.get(Usuario, x.usuario_id)
        # El del día se renueva cada mañana: no se avisa. Y a quien está en pausa o con autoexclusión, tampoco.
        if periodo != Periodo.DIA and dueno is not None and servicio.bloqueo(db, dueno) is None:
            eventos.publicar(
                db,
                "juego.limite_renovado",
                {
                    "usuario_id": str(x.usuario_id),
                    "periodo": x.periodo,
                    "moneda": x.moneda,
                    "limite": x.valor,
                    "inicio": comun.inicio_de(periodo).isoformat(),
                },
            )

    return _uno_por_uno(
        db,
        select(LimiteGasto).where(
            LimiteGasto.quitado_en.is_(None),
            LimiteGasto.periodo == periodo,
            LimiteGasto.avisado_periodo < comun.inicio_de(periodo),
        ),
        hacer,
    )


def cobros_tarde() -> Any:
    """Pagos de compra que la pasarela confirmó cuando la persona ya tenía la autoexclusión, y no se entregaron."""
    return (
        select(Pago)
        .join(Reserva, Reserva.id == Pago.reserva_id)
        .join(Autoexclusion, Autoexclusion.usuario_id == Pago.pagador_id)
        .where(
            Pago.tipo == TipoPago.COMPRA_BOLETOS,
            Pago.estado.in_((EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO)),
            Pago.resuelto_en >= Autoexclusion.inicio,
            Reserva.creada_en <= Autoexclusion.inicio,
        )
    )


def buscar_cobros_tarde(db: Session) -> int:
    """La devolución se abre sola cuando el pago queda por devolver. Esto la vuelve a pedir si aquello falló."""
    if proveedores.es_sustituto("entregas"):
        return 0
    from app.modulos.dinero_entrega import devoluciones
    from app.modulos.dinero_entrega.modelos import Devolucion

    abierta = select(Devolucion.id).where(Devolucion.clave == "pago:" + Pago.referencia).exists()
    n = 0
    vigente = Autoexclusion.estado.in_(VIGENTES)
    for pago in list(
        db.scalars(cobros_tarde().where(vigente, Pago.estado == EstadoPago.POR_DEVOLVER, ~abierta).limit(TANDA))
    ):
        if devoluciones.para_pago_por_devolver(db, pago) is not None:
            n += 1
    db.commit()
    return n
