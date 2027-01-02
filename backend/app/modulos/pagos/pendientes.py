"""Pagos que se quedaron «pendientes» porque el aviso de la pasarela no llegó: se le pregunta a ella.

La respuesta entra por `servicio.aplicar_resultado`, el mismo camino del aviso, así que da igual cuál llegue primero o
si llegan los dos. Se pregunta cada vez más espaciado. Pasado el plazo, el pago queda para que lo mire una persona de
Finanzas: que la pasarela no responda no significa que no haya cobrado, así que NO se da por rechazado.
"""

from datetime import datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.paginacion import Paginacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.pagos import servicio
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.pagos.pasarela import DIRECTAS, de

MOTIVOS = {
    "sin_respuesta": "La pasarela no ha dicho qué pasó con este pago. Búscalo en su portal antes de responderle a la "
    "persona.",
    "moneda_distinta": "La pasarela cobró en otra moneda. No se emitió el boleto: hay que resolverlo con ella.",
}
_POR_VUELTA = 50
_ESPERA_MAXIMA = timedelta(hours=1)
_HASTA = timedelta(days=30)  # después ya solo lo resuelve una persona

log = structlog.get_logger("clover.pagos")


def _toca(pago: Pago, ahora: datetime, base: timedelta) -> bool:
    consulta = (pago.detalle or {}).get("consulta") or {}
    if not consulta:
        return True
    espera = min(base * 2 ** min(int(consulta.get("veces", 1)), 10), _ESPERA_MAXIMA)
    return ahora >= datetime.fromisoformat(consulta["cuando"]) + espera


def preguntar(db: Session) -> int:
    """Trabajo en segundo plano. Devuelve cuántos pagos quedaron resueltos. Hace su propio commit, uno por pago."""
    base = timedelta(minutes=int(catalogo.parametro(db, "pago_consulta_minutos", 5)))
    plazo = timedelta(hours=int(catalogo.parametro(db, "pago_sin_respuesta_horas", 24)))
    # Hora de la base, la misma que puso `creado_en`: el reloj de ensayo se puede mover.
    ahora = db.scalar(select(func.now()))
    assert ahora is not None
    candidatos = db.scalars(
        select(Pago)
        .where(
            Pago.estado == EstadoPago.PENDIENTE,
            Pago.creado_en.between(ahora - _HASTA, ahora - base),
            Pago.pasarela.not_in(DIRECTAS),  # por la llave Bre-B no hay a quién preguntarle: la espera `breb`
        )
        .order_by(Pago.creado_en.desc())
    ).all()
    tocan = [p for p in candidatos if _toca(p, ahora, base)][:_POR_VUELTA]
    por_preguntar = [(p.referencia, p.referencia_pasarela, p.pasarela) for p in tocan]
    db.commit()  # no se le habla a nadie por red con una transacción abierta
    hechos = 0
    for referencia, de_la_pasarela, cual in por_preguntar:
        try:
            hechos += _preguntar_uno(db, referencia, de_la_pasarela, cual, ahora, plazo)
        except Exception:
            db.rollback()
            log.exception("consulta_de_pago_fallida", referencia=referencia)
    return hechos


def _preguntar_uno(
    db: Session, referencia: str, de_la_pasarela: str | None, cual: str, ahora: datetime, plazo: timedelta
) -> int:
    falla: Exception | None = None
    estado = None
    try:
        estado = de(cual).consultar_pago(referencia, de_la_pasarela)
    except Exception as e:  # se anota el intento igual: así una pasarela caída no se pregunta sin parar
        falla = e
    if estado is not None and estado.resultado in ("aprobado", "rechazado"):
        salida = servicio.aplicar_resultado(
            db,
            {
                "evento_id": f"CONSULTA-{referencia}-{estado.resultado}",
                "referencia": referencia,
                "resultado": estado.resultado,
                "monto": estado.monto,
                "moneda": estado.moneda,
                "referencia_pasarela": estado.referencia_pasarela,
                "motivo": estado.motivo,
                "origen": "consulta",
            },
        )
        if salida.get("estado_pago") not in (None, EstadoPago.PENDIENTE) or salida["duplicada"]:
            return 0 if salida["duplicada"] else 1
    _anotar(db, referencia, ahora, plazo)
    if falla is not None:
        raise falla
    return 0


def _anotar(db: Session, referencia: str, ahora: datetime, plazo: timedelta) -> None:
    pago = db.scalar(
        select(Pago).where(Pago.referencia == referencia).with_for_update().execution_options(populate_existing=True)
    )
    if pago is None or pago.estado != EstadoPago.PENDIENTE:
        db.commit()
        return
    detalle = dict(pago.detalle or {})
    veces = int((detalle.get("consulta") or {}).get("veces", 0)) + 1
    detalle["consulta"] = {"veces": veces, "cuando": ahora.isoformat()}
    if ahora - pago.creado_en >= plazo and not detalle.get("por_revisar"):
        detalle["por_revisar"] = "sin_respuesta"
        auditoria.registrar(db, "pago.por_revisar", "pago", referencia, None, {"motivo": "sin_respuesta"})
        log.warning("pago.por_revisar", referencia=referencia, motivo="sin_respuesta")
    pago.detalle = detalle
    db.commit()


# ---- Lo que mira Finanzas -------------------------------------------------------------------------------------------

_POR_REVISAR = (Pago.estado == EstadoPago.PENDIENTE, Pago.detalle["por_revisar"].astext.is_not(None))


def por_revisar(db: Session, pag: Paginacion) -> dict[str, Any]:
    q = select(Pago).where(*_POR_REVISAR).order_by(Pago.creado_en).offset(pag.desde).limit(pag.por_pagina)
    return {"filas": list(db.scalars(q)), "total": cuantos_por_revisar(db)}


def cuantos_por_revisar(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(Pago).where(*_POR_REVISAR)) or 0
