"""Lo que ve la persona en «Tu control»."""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.boletos.numeros import formato_numero
from app.modulos.juego_responsable import comun, servicio
from app.modulos.juego_responsable.modelos import (
    Autoexclusion,
    CambioLimite,
    EstadoExclusion,
    Pausa,
    Periodo,
    Plazo,
)
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.rifas.modelos import Rifa

Json = dict[str, Any]
iso = comun.iso


def _cambio(c: CambioLimite | None) -> Json | None:
    if c is None or c.confirmar_desde is None:
        return None
    return {
        "quitar": c.valor_nuevo is None,
        "valor": c.valor_nuevo,
        "pedido_en": iso(c.pedido_en),
        "confirmar_desde": iso(c.confirmar_desde),
        "confirmar_hasta": iso(c.confirmar_hasta),
        "se_puede_confirmar": reloj.ahora() >= c.confirmar_desde,
    }


def _limite(db: Session, m: servicio.Medida) -> Json:
    x, ahora = m.limite, reloj.ahora()
    obligatorio = x.obligatorio_hasta if x.obligatorio_hasta and x.obligatorio_hasta > ahora else None
    return {
        "periodo": x.periodo,
        "moneda": x.moneda,
        "valor": x.valor,
        "lleva": m.lleva,
        "en_reserva": m.reservado,
        "queda": m.queda,
        "porcentaje": min(100, m.lleva * 100 // x.valor),
        "renueva_en": iso(m.renueva),
        "renueva_texto": f"Se renueva {comun.cuando_se_renueva(x.periodo, m.renueva)}",
        "desde": iso(x.desde),
        "obligatorio_hasta": iso(obligatorio),
        "cambio": _cambio(servicio.cambio_vigente(db, x)),
    }


def _pausa(p: Pausa | None) -> Json | None:
    return {"desde": iso(p.inicio), "hasta": iso(p.fin), "texto": comun.dia_y_hora(p.fin)} if p else None


def _regreso(ex: Autoexclusion) -> Json | None:
    ahora = reloj.ahora()
    if ex.estado != EstadoExclusion.VOLVIENDO or ex.regreso_desde is None or ex.regreso_hasta is None:
        return None
    if ahora > ex.regreso_hasta:
        return None  # no respondió: sigue activa y puede pedirlo otra vez
    return {
        "pedido_en": iso(ex.regreso_pedido_en),
        "confirmar_desde": iso(ex.regreso_desde),
        "confirmar_hasta": iso(ex.regreso_hasta),
        "se_puede_confirmar": ahora >= ex.regreso_desde,
        "periodo": ex.regreso_periodo,
        "limite": ex.regreso_limite,
        "moneda": ex.regreso_moneda,
    }


def autoexclusion(ex: Autoexclusion | None, usuario_id: uuid.UUID | None = None) -> Json | None:
    if ex is None:
        return None
    ahora = reloj.ahora()
    cumplida = ahora >= ex.minimo_hasta
    return {
        "codigo": ex.codigo,
        "plazo": ex.plazo,
        "plazo_texto": comun.NOMBRE_PLAZO[Plazo(ex.plazo)],
        "desde": iso(ex.inicio),
        "hasta": iso(ex.fin),
        "hasta_texto": comun.dia_largo(ex.fin) if ex.fin else None,
        "dias_restantes": max(0, _dias_entre(ahora, ex.fin)) if ex.fin else None,
        "cumplida": cumplida,
        "puede_pedir_volver": cumplida and _regreso(ex) is None and usuario_id in (None, ex.usuario_id),
        "volver_desde": iso(ex.minimo_hasta),
        "regreso": _regreso(ex),
        "constancia": "/cuenta/control/constancia.pdf",
    }


def _dias_entre(a: datetime, b: datetime) -> int:
    return (b.astimezone(reloj.ZONA_NEGOCIO).date() - a.astimezone(reloj.ZONA_NEGOCIO).date()).days


def _opciones(db: Session, pais: str, pausa: Pausa | None) -> Json:
    ahora = reloj.ahora()
    base = pausa.fin if pausa else ahora
    tope = ahora + timedelta(days=int(comun.parametro(db, "juego_pausa_maxima_dias")))
    pausas = []
    for horas in comun.parametro(db, "juego_pausas_horas"):
        fin = base + timedelta(hours=int(horas))
        if fin <= tope:
            nombre = f"{horas} horas" if horas < 48 else f"{horas // 24} días"
            pausas.append({"horas": horas, "nombre": nombre, "hasta": iso(fin), "texto": comun.dia_y_hora(fin)})
    plazos = []
    for plazo in Plazo:
        fin, minimo = servicio.fechas_del_plazo(db, plazo)
        meses = int(comun.parametro(db, "juego_sin_fecha_minimo_meses"))
        minimo_texto = "1 año" if meses == 12 else f"{meses} meses"
        plazos.append(
            {
                "plazo": plazo.value,
                "nombre": comun.NOMBRE_PLAZO[plazo][0].upper() + comun.NOMBRE_PLAZO[plazo][1:],
                "hasta": iso(fin),
                "minimo_hasta": iso(minimo),
                "texto": f"Hasta el {comun.dia_largo(fin)}"
                if fin
                else f"Dura al menos {minimo_texto}. Después decides tú",
            }
        )
    return {
        "botones": {p.value: list(comun.parametro(db, f"juego_botones_{p.value}", pais)) for p in Periodo},
        "botones_volver": list(comun.parametro(db, "juego_botones_volver", pais)),
        "pausas": pausas,
        "autoexclusion": plazos,
        "espera_subir_dias": int(comun.parametro(db, "juego_espera_subir_dias")),
        "confirmar_dias": int(comun.parametro(db, "juego_confirmar_dias")),
        "espera_volver_dias": int(comun.parametro(db, "juego_espera_volver_dias")),
        "limite_volver_meses": int(comun.parametro(db, "juego_limite_volver_meses")),
    }


def control(db: Session, usuario: Usuario) -> Json:
    ex = servicio.autoexclusion_de(db, usuario)
    pausa = servicio.pausa_de(db, usuario.id) if ex is None else None
    moneda = servicio.moneda_de(db, usuario)
    ahora = reloj.ahora()
    medidas = servicio.medir(db, usuario.id, moneda)
    en_reserva = servicio.reservado(db, usuario.id, moneda)
    gastado = {
        p.value: servicio.pagado(db, usuario.id, moneda, comun.medianoche(comun.inicio_de(p, ahora))) for p in Periodo
    }
    mes = comun.medianoche(comun.inicio_de(Periodo.MES))
    boletos, rifas = _cuantos(db, usuario.id, moneda, mes)
    pregunta = None if ex or pausa or medidas else servicio.pregunta_pendiente(db, usuario.id)
    return {
        "estado": "autoexclusion" if ex else "pausa" if pausa else "libre",
        "moneda": moneda,
        "gastado": gastado,
        "ultimo_mes": servicio.pagado(db, usuario.id, moneda, ahora - timedelta(days=30)),
        "en_reserva": en_reserva,
        "mes": {"boletos": boletos, "rifas": rifas},
        "limites": [_limite(db, m) for m in medidas],
        "falta_en_esta_moneda": not medidas and bool(servicio.limites(db, usuario.id)),
        "pausa": _pausa(pausa),
        "autoexclusion": autoexclusion(ex, usuario.id),
        "opciones": _opciones(db, usuario.pais, pausa),
        "preguntar_limite": {"gastado": gastado["mes"]} if pregunta else None,
        "linea_ayuda": str(comun.parametro(db, "juego_linea_ayuda", usuario.pais)),
        "por_sortear": db.scalar(
            select(func.count())
            .select_from(Boleto)
            .where(Boleto.titular_id == usuario.id, Boleto.estado == EstadoBoleto.VIGENTE)
        )
        or 0,
    }


def _cuantos(db: Session, usuario_id: uuid.UUID, moneda: str, desde: datetime | None) -> tuple[int, int]:
    q = (
        select(func.count(), func.count(Boleto.rifa_id.distinct()))
        .select_from(Boleto)
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(Boleto.titular_id == usuario_id, Boleto.estado != EstadoBoleto.ANULADO, Rifa.moneda == moneda)
    )
    fila = db.execute(q if desde is None else q.where(Boleto.emitido_en >= desde)).one()
    return int(fila[0]), int(fila[1])


def actividad(db: Session, usuario: Usuario, ano: int | None = None, mes: int | None = None) -> Json:
    """«En qué has gastado»: un mes, los seis últimos y el total desde que entró."""
    hoy = comun.inicio_de(Periodo.MES)
    elegido = hoy.replace(year=ano, month=mes) if ano and mes else hoy
    desde = comun.medianoche(elegido)
    hasta = comun.medianoche(comun.siguiente(Periodo.MES, elegido))
    moneda = servicio.moneda_de(db, usuario)
    barras, cursor = [], hoy
    for _ in range(6):
        fin = comun.medianoche(comun.siguiente(Periodo.MES, cursor))
        barras.append(
            {
                "mes": f"{cursor:%Y-%m}",
                "gastado": servicio.pagado(db, usuario.id, moneda, comun.medianoche(cursor), fin),
            }
        )
        cursor = comun.inicio_de(Periodo.MES, comun.medianoche(cursor) - timedelta(days=1))
    filas = db.execute(
        select(Boleto, Rifa)
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(
            Boleto.titular_id == usuario.id,
            Boleto.emitido_en >= desde,
            Boleto.emitido_en < hasta,
            Rifa.moneda == moneda,
        )
        .order_by(Boleto.emitido_en.desc(), Boleto.numero)
    ).all()
    compras: dict[uuid.UUID, Json] = {}
    for boleto, rifa in filas:
        c = compras.setdefault(
            boleto.pago_id,
            {
                "rifa_codigo": rifa.codigo,
                "rifa": rifa.nombre_premio,
                "comprada_en": iso(boleto.emitido_en),
                "numeros": [],
                "boleto_id": str(boleto.id),
                "valor": 0,
                "devuelto": 0,
            },
        )
        c["numeros"].append(formato_numero(boleto.numero, rifa.cantidad_boletos))
        c["devuelto" if boleto.estado == EstadoBoleto.ANULADO else "valor"] += boleto.precio_pagado
    ganados = db.scalar(
        select(func.count()).where(Boleto.titular_id == usuario.id, Boleto.estado == EstadoBoleto.GANADOR)
    )
    devuelto = db.scalar(
        select(func.coalesce(func.sum(Pago.monto), 0)).where(
            Pago.pagador_id == usuario.id, Pago.estado == EstadoPago.DEVUELTO
        )
    )
    anulados = db.scalar(
        select(func.coalesce(func.sum(Boleto.precio_pagado), 0))
        .join(Pago, Pago.id == Boleto.pago_id)
        .where(
            Boleto.titular_id == usuario.id,
            Boleto.estado == EstadoBoleto.ANULADO,
            Pago.estado != EstadoPago.DEVUELTO,
        )
    )
    boletos, _ = _cuantos(db, usuario.id, moneda, None)
    return {
        "mes": f"{elegido:%Y-%m}",
        "moneda": moneda,
        "gastado": servicio.pagado(db, usuario.id, moneda, desde, hasta),
        "meses": list(reversed(barras)),
        "compras": list(compras.values()),
        "siempre": {
            "gastado": servicio.pagado(db, usuario.id, moneda, usuario.creado_en - timedelta(days=1)),
            "devuelto": int(devuelto or 0) + int(anulados or 0),
            "premios": int(ganados or 0),
            "boletos": boletos,
        },
    }
