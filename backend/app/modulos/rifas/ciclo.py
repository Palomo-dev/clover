"""Contrato público del ciclo de vida de una rifa (lo usan rifas, sorteos y el panel).

    obtener(db, codigo, bloquear=False) -> Rifa              # NoEncontrado si no existe
    cambiar_estado(db, rifa, hacia, actor=None, motivo=None)  # valida la máquina, guarda historial y bitácora
    cupo_mes(db, rifador_id, instante=None) -> CupoMes        # regla de 2 rifas al mes
    quien_aprobo(db, rifa_id) -> set[uuid]                     # para la separación de funciones

`cambiar_estado` no hace commit.
"""

import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import NoEncontrado
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas.modelos import MAQUINA_RIFA, EstadoRifa, HistorialEstadoRifa, Rifa


def obtener(db: Session, codigo: str, bloquear: bool = False) -> Rifa:
    q = select(Rifa).where(Rifa.codigo == codigo.upper())
    if bloquear:
        q = q.with_for_update()
    rifa = db.scalar(q)
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def cambiar_estado(
    db: Session,
    rifa: Rifa,
    hacia: EstadoRifa,
    actor: Any | None = None,
    motivo: str | None = None,
    datos: dict[str, Any] | None = None,
) -> None:
    desde = rifa.estado
    MAQUINA_RIFA.validar(desde, hacia)
    ahora = reloj.ahora()
    rifa.estado = hacia
    rifa.actualizada_en = ahora
    if hacia == EstadoRifa.VENTAS_CERRADAS and rifa.ventas_cerradas_en is None:
        rifa.ventas_cerradas_en = ahora
    db.add(
        HistorialEstadoRifa(
            rifa_id=rifa.id,
            desde=desde,
            hacia=hacia,
            actor_id=getattr(actor, "id", None),
            motivo=motivo,
            ocurrido_en=ahora,
        )
    )
    auditoria.registrar(
        db,
        f"rifa.{hacia}",
        "rifa",
        rifa.codigo,
        actor,
        {"desde": desde, "hacia": str(hacia), "motivo": motivo, **(datos or {})},
    )
    db.flush()
    eventos.publicar(
        db,
        "rifa.estado_cambiado",
        {
            "rifa_codigo": rifa.codigo,
            "rifa_id": str(rifa.id),
            "rifador_id": str(rifa.rifador_id),
            "desde": str(desde),
            "hacia": str(hacia),
            "motivo": motivo,
            "actor_id": str(actor.id) if getattr(actor, "id", None) else None,
        },
    )


def historial(db: Session, rifa_id: uuid.UUID) -> list[HistorialEstadoRifa]:
    return list(
        db.scalars(
            select(HistorialEstadoRifa).where(HistorialEstadoRifa.rifa_id == rifa_id).order_by(HistorialEstadoRifa.id)
        )
    )


def quien_aprobo(db: Session, rifa_id: uuid.UUID) -> set[uuid.UUID]:
    filas = db.scalars(
        select(HistorialEstadoRifa.actor_id).where(
            HistorialEstadoRifa.rifa_id == rifa_id, HistorialEstadoRifa.hacia == EstadoRifa.APROBADA
        )
    )
    return {f for f in filas if f is not None}


@dataclass(frozen=True)
class CupoMes:
    mes: str  # «2026-11»
    usadas: int
    maximo: int
    restantes: int
    proximo_mes_desde: date


def _inicio_mes(d: date) -> date:
    return d.replace(day=1)


def _mes_siguiente(d: date) -> date:
    return (d.replace(day=28) + timedelta(days=4)).replace(day=1)


def cupo_mes(db: Session, rifador_id: uuid.UUID, instante: datetime | None = None) -> CupoMes:
    """Rifas contadas por mes de envío a revisión, en hora de Bogotá (rifa/COMUN.md)."""
    params = catalogo.parametros(db)
    hoy = (instante or reloj.ahora()).astimezone(reloj.ZONA_NEGOCIO).date()
    inicio = reloj.en_bogota(_inicio_mes(hoy), datetime.min.time())
    fin = reloj.en_bogota(_mes_siguiente(hoy), datetime.min.time())
    usadas = (
        db.scalar(
            select(func.count())
            .select_from(Rifa)
            .where(Rifa.rifador_id == rifador_id, Rifa.enviada_en >= inicio, Rifa.enviada_en < fin)
        )
        or 0
    )
    return CupoMes(
        mes=f"{hoy:%Y-%m}",
        usadas=usadas,
        maximo=params.max_rifas_mes,
        restantes=max(params.max_rifas_mes - usadas, 0),
        proximo_mes_desde=_mes_siguiente(hoy),
    )


# ---- Sello de garantías (C2, C3, C7, C10, C15): mismo contenido en tarjeta, ficha y boleto ----------


def sello_garantias(db: Session, rifa: Rifa) -> dict[str, Any]:
    """Las cinco garantías, en el orden y con el texto de las pantallas."""
    from app.modulos.rifadores.requisitos import perfil as perfil_rifador

    p = perfil_rifador(db, rifa.rifador_id)
    autorizada = rifa.numero_autorizacion is not None
    filas = [
        {
            "clave": "rifador_verificado",
            "titulo": "Rifador verificado",
            "cumple": bool(p and p.verificado),
            "dato": f"NIT {p.nit}" if p and p.nit else None,
        },
        {
            "clave": "premio_verificado",
            "titulo": "Premio verificado",
            "cumple": rifa.estado not in ("borrador", "en_revision", "devuelta", "rechazada"),
            "dato": None,
        },
        {
            "clave": "autorizada",
            "titulo": f"Autorizada · {rifa.numero_autorizacion}" if autorizada else "Autorizada",
            "cumple": autorizada,
            "dato": rifa.numero_autorizacion,
        },
        {
            "clave": "poliza_vigente",
            "titulo": "Póliza vigente",
            "cumple": bool(rifa.poliza_numero) and autorizada,
            "dato": f"Póliza N.º {rifa.poliza_numero}" if rifa.poliza_numero else None,
        },
        {
            "clave": "derechos_pagados",
            "titulo": "Derechos pagados",
            "cumple": rifa.derechos_pagados is not None,
            "dato": f"Comprobante N.º {rifa.comprobante_derechos}" if rifa.comprobante_derechos else None,
        },
    ]
    cumplidas = sum(1 for f in filas if f["cumple"])
    return {
        "completo": cumplidas == len(filas),
        "resumen": f"{cumplidas} garantías · {rifa.numero_autorizacion}" if autorizada else f"{cumplidas} garantías",
        "filas": filas,
    }
