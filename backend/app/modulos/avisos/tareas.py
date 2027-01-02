"""Avisos que nacen del reloj, no de un evento: reserva por vencer, sorteo cercano y resumen de ventas.

Cada uno se puede repetir sin avisar dos veces (la clave lleva la reserva, la rifa y el día, o el día).
"""

from datetime import datetime, time, timedelta

from sqlalchemy import String, cast, func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.modulos.acceso.modelos import Usuario
from app.modulos.avisos import difusiones, recordatorios, servicio, sorteo_aleatorio
from app.modulos.avisos.difusiones import cuando_es, fecha_hora, premio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import Aviso
from app.modulos.boletos.modelos import Boleto, EstadoReserva, Reserva
from app.modulos.catalogo import servicio as catalogo
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.rifas.modelos import EstadoRifa, Rifa


def _dia(d: datetime) -> tuple[datetime, datetime]:
    inicio = datetime.combine(d.astimezone(reloj.ZONA_NEGOCIO).date(), time(0), tzinfo=reloj.ZONA_NEGOCIO)
    return inicio, inicio + timedelta(days=1)


def reservas_por_vencer(db: Session) -> int:
    ahora = reloj.ahora()
    minutos = int(catalogo.parametro(db, "avisos_reserva_minutos", 3))
    pagando = select(Pago.id).where(Pago.reserva_id == Reserva.id, Pago.estado == EstadoPago.PENDIENTE).exists()
    filas = db.execute(
        select(Reserva, Rifa)
        .join(Rifa, Rifa.id == Reserva.rifa_id)
        .where(
            Reserva.estado == EstadoReserva.ACTIVA,
            Reserva.usuario_id.is_not(None),
            Reserva.expira_en > ahora,
            Reserva.expira_en <= ahora + timedelta(minutes=minutos),
            ~pagando,
        )
        .limit(500)
    ).all()
    hechos = 0
    for r, rifa in filas:
        cuantos = len(r.numeros)
        aviso = servicio.avisar(
            db,
            r.usuario_id,
            "reserva_por_vencer",
            f"Tu{'s' if cuantos > 1 else ''} número{'s' if cuantos > 1 else ''} se libera{'n' if cuantos > 1 else ''} "
            f"a las {r.expira_en.astimezone(reloj.ZONA_NEGOCIO):%H:%M}",
            f"{premio(rifa)}. Termina tu pago para no perder{'los' if cuantos > 1 else 'lo'}.",
            clave=f"reserva:{r.id}",
            enlace=enlace("compra_pago", reserva=r.id, rifa=rifa.codigo),
        )
        hechos += aviso is not None
    db.commit()
    return hechos


def sorteos_cercanos(db: Session) -> int:
    """El día del sorteo (y los días antes que diga el parámetro), desde la hora configurada."""
    ahora = reloj.ahora()
    if ahora.astimezone(reloj.ZONA_NEGOCIO).hour < int(catalogo.parametro(db, "avisos_sorteo_hora", 9)):
        return 0
    hechos = 0
    for dias in catalogo.parametro(db, "avisos_sorteo_dias_antes", [0]):
        desde, hasta = _dia(ahora + timedelta(days=int(dias)))
        rifas = db.scalars(
            select(Rifa).where(
                Rifa.estado.in_([EstadoRifa.EN_VENTA, EstadoRifa.VENTAS_CERRADAS]),
                Rifa.fecha_sorteo >= desde,
                Rifa.fecha_sorteo < hasta,
                Rifa.fecha_sorteo > ahora,
            )
        ).all()
        for rifa in rifas:
            clave = f"sorteo_cercano:{rifa.codigo}:{desde.date()}:{dias}"
            aviso = servicio.avisar(
                db,
                rifa.rifador_id,
                "sorteo_rifador",
                f"{cuando_es(int(dias))} el sorteo: {premio(rifa)}",
                f"Es el {fecha_hora(rifa.fecha_sorteo)}.",
                clave=clave,
                enlace=enlace("mi_rifa_sorteo", rifa=rifa.codigo),
            )
            if aviso is not None:
                difusiones.abrir(db, clave, "sorteo_cercano", {"rifa_id": str(rifa.id), "dias": int(dias)})
                hechos += 1
    db.commit()
    return hechos


def resumenes_de_ventas(db: Session) -> int:
    """Cada día a las 20:00, a quien lo activó y vendió algo."""
    ahora = reloj.ahora()
    if ahora.astimezone(reloj.ZONA_NEGOCIO).hour < int(catalogo.parametro(db, "avisos_resumen_hora", 20)):
        return 0
    desde, _ = _dia(ahora)
    clave = f"resumen_ventas:{desde.date()}"
    ya = select(Aviso.id).where(Aviso.usuario_id == Usuario.id, Aviso.clave == clave).exists()
    filas = db.execute(
        select(
            Rifa.rifador_id,
            func.count(Boleto.id),
            func.count(Rifa.id.distinct()),
            func.coalesce(func.sum(Boleto.precio_pagado), 0),
            func.min(Rifa.moneda),  # quien rifa lo hace en un solo país
        )
        .join(Boleto, Boleto.rifa_id == Rifa.id)
        .join(Usuario, Usuario.id == Rifa.rifador_id)
        .where(
            Boleto.emitido_en >= desde,
            Boleto.emitido_en <= ahora,
            Boleto.estado != "anulado",
            cast(Usuario.preferencias_notificacion["resumen_ventas"], String) == "true",
            ~ya,
        )
        .group_by(Rifa.rifador_id)
        .limit(500)
    ).all()
    for rifador_id, boletos, rifas, total, moneda in filas:
        servicio.avisar(
            db,
            rifador_id,
            "resumen_ventas",
            f"Hoy vendiste {boletos} boleto{'s' if boletos != 1 else ''}",
            f"{'En tu rifa' if rifas == 1 else f'En {rifas} rifas'}, por {formato_pesos(int(total), moneda)}.",
            clave=clave,
            enlace=enlace("mis_rifas"),
        )
    db.commit()
    return len(filas)


def programar(db: Session) -> int:
    return (
        reservas_por_vencer(db)
        + recordatorios.avisar(db)
        + sorteos_cercanos(db)
        + resumenes_de_ventas(db)
        + sorteo_aleatorio.avisar(db)
    )
