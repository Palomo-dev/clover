"""Lo que ve Finanzas: lo que llegó, de qué pago puede ser, los sospechosos y la comparación de cada noche."""

import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Select, String, cast, func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.avisos.difusiones import premio
from app.modulos.boletos.modelos import Boleto, EstadoReserva, Reserva
from app.modulos.boletos.numeros import formato_numero
from app.modulos.breb import bancos, comun, transferencias
from app.modulos.breb.modelos import (
    BrebCobro,
    BrebCorreo,
    BrebExtracto,
    BrebLlave,
    BrebNoche,
    BrebTransferencia,
    EstadoCobro,
    EstadoTransferencia,
)
from app.modulos.dinero_entrega.modelos import EstadoOrden, OrdenDinero
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.rifas.modelos import Rifa

T = EstadoTransferencia
_ZONA = "America/Bogota"
ESTADOS = {
    T.CONFIRMADA: "Confirmada sola",
    T.POR_IDENTIFICAR: "Por identificar",
    T.VALOR_DISTINTO: "Valor distinto",
    T.SOSPECHOSA: "Sospechosa",
    T.PRUEBA: "Transferencia de prueba",
    T.REPETIDA: "Repetida",
    T.POR_DEVOLVER: "Por devolver",
    T.DEVUELTA: "Devuelta",
    T.DESCARTADA: "Descartada",
}
REVISIONES = {
    "firma": "Firma del banco",
    "remitente": "Quién lo mandó",
    "nuevo": "No se había usado",
    "destino": "A dónde llegó",
    "valor": "Valor",
    "hora": "Hora",
}
# Las pestañas. Lo repetido se ve con los sospechosos: no cuenta plata.
PESTANAS: dict[str, tuple[T, ...]] = {
    "recibidas": (
        T.CONFIRMADA,
        T.POR_IDENTIFICAR,
        T.VALOR_DISTINTO,
        T.SOSPECHOSA,
        T.PRUEBA,
        T.POR_DEVOLVER,
        T.DEVUELTA,
    ),
    "por_identificar": (T.POR_IDENTIFICAR,),
    "valor_distinto": (T.VALOR_DISTINTO,),
    "sospechosas": (T.SOSPECHOSA, T.REPETIDA, T.DESCARTADA),
}


def _inicio(dia: date) -> datetime:
    return reloj.en_bogota(dia, time(0, 0))


def _plata(valor: int | None) -> dict[str, Any]:
    return {"valor": valor, "valor_texto": comun.pesos(valor) if valor is not None else None}


# ---- arriba de la pantalla ----------------------------------------------------------------------------------------


def resumen(db: Session) -> dict[str, Any]:
    hoy = _inicio(reloj.hoy_bogota())
    fila = db.execute(
        select(
            func.count().filter(BrebTransferencia.confiable.is_(True)),
            func.count().filter(BrebTransferencia.estado == T.CONFIRMADA, BrebTransferencia.atendida_por.is_(None)),
            func.coalesce(func.sum(BrebTransferencia.valor).filter(BrebTransferencia.confiable.is_(True)), 0),
            func.avg(func.extract("epoch", BrebTransferencia.leida_en - BrebTransferencia.hora)).filter(
                BrebTransferencia.estado == T.CONFIRMADA, BrebTransferencia.atendida_por.is_(None)
            ),
            func.count().filter(BrebTransferencia.estado == T.SOSPECHOSA),
        ).where(BrebTransferencia.leida_en >= hoy)
    ).one()
    abiertas = dict(
        db.execute(select(BrebTransferencia.estado, func.count()).group_by(BrebTransferencia.estado)).tuples().all()
    )
    sin_aclarar = select(func.count()).where(BrebTransferencia.no_aparece_desde.is_not(None))
    return {
        "hasta": reloj.ahora(),
        "hoy": {
            "recibidas": fila[0],
            "confirmadas_solas": fila[1],
            "entro": int(fila[2]),
            "entro_texto": comun.pesos(int(fila[2])),
            "segundos_promedio": max(0, round(float(fila[3]))) if fila[3] is not None else None,
            "sospechosas": fila[4],
        },
        "pestanas": {
            "recibidas": fila[0] + fila[4],
            "por_identificar": abiertas.get(T.POR_IDENTIFICAR, 0),
            "valor_distinto": abiertas.get(T.VALOR_DISTINTO, 0),
            "sospechosas": abiertas.get(T.SOSPECHOSA, 0),
            "extracto": db.scalar(sin_aclarar) or 0,
        },
        "por_aprobar": len(_pedidos(db)),
        "por_transferir": db.scalar(select(func.count()).where(OrdenDinero.estado == EstadoOrden.POR_TRANSFERIR)) or 0,
    }


# ---- el listado ---------------------------------------------------------------------------------------------------


def buscar(
    db: Session, pestana: str, texto: str | None, desde: date | None, hasta: date | None, pag: Paginacion
) -> Any:
    q: Select[Any] = (
        select(BrebTransferencia, Pago.referencia)
        .outerjoin(Pago, Pago.id == BrebTransferencia.pago_id)
        .where(BrebTransferencia.estado.in_(PESTANAS[pestana]))
    )
    if desde:
        q = q.where(BrebTransferencia.hora >= _inicio(desde))
    if hasta:
        q = q.where(BrebTransferencia.hora < _inicio(hasta + timedelta(days=1)))
    if texto and (limpio := " ".join(texto.split())):
        numeros = limpio.replace("$", "").replace(".", "").replace(",", "").strip()
        parecido = f"%{_literal(limpio)}%"
        q = q.where(
            or_(
                BrebTransferencia.nombre.ilike(parecido, escape="\\"),
                BrebTransferencia.comprobante.ilike(parecido, escape="\\"),
                Pago.referencia.ilike(parecido, escape="\\"),
                *([cast(BrebTransferencia.valor, String).like(f"{numeros}%")] if numeros.isdecimal() else []),
            )
        )
    total = db.scalar(select(func.count()).select_from(q.order_by(None).subquery())) or 0
    orden = BrebTransferencia.leida_en if pestana in ("por_identificar", "valor_distinto") else None
    q = q.order_by(orden if orden is not None else BrebTransferencia.leida_en.desc(), BrebTransferencia.id)
    filas = db.execute(q.offset(pag.desde).limit(pag.por_pagina)).all()
    return pag.armar([fila(t, referencia) for t, referencia in filas], total)


def _literal(texto: str) -> str:
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def fila(t: BrebTransferencia, referencia: str | None) -> dict[str, Any]:
    texto = ESTADOS[T(t.estado)]
    if t.estado == T.CONFIRMADA:
        texto = "Unida por una persona" if t.atendida_por else ("Llegó tarde" if t.tarde else texto)
    abierta = t.estado in (T.POR_IDENTIFICAR, T.VALOR_DISTINTO)
    return {
        "id": str(t.id),
        "hora": t.hora,
        **_plata(t.valor),
        "banco": bancos.nombre(t.banco),
        "banco_origen": t.banco_origen,
        "quien_paga": t.nombre,
        "pago": referencia,
        "estado": t.estado,
        "estado_texto": texto,
        "tarde": t.tarde,
        "origen": t.origen,
        "motivo": t.motivo,
        "segundos": None if abierta else max(0, int((t.leida_en - t.hora).total_seconds())),
        "espera_desde": t.leida_en if abierta else None,
        "caso": t.caso,
        "no_aparece_en_extracto": t.no_aparece_desde is not None,
    }


# ---- una ----------------------------------------------------------------------------------------------------------


def detalle(db: Session, ident: str, lector: Usuario) -> dict[str, Any]:
    t = transferencias.obtener(db, ident)
    pago = db.get(Pago, t.pago_id) if t.pago_id else None
    correo = db.get(BrebCorreo, t.correo_id) if t.correo_id else None
    llave = db.get(BrebLlave, t.llave_id) if t.llave_id else None
    hechas = {r["clave"]: r for r in t.revisiones}
    abierta = t.estado in (T.POR_IDENTIFICAR, T.VALOR_DISTINTO)
    pedidos = transferencias.pedidos_abiertos(db, t)
    return {
        **fila(t, pago.referencia if pago else None),
        "comprobante": t.comprobante,
        "llego_a": correo.destino if correo else (llave.llave if llave else None),
        "correo": correo.correo if correo else None,
        "remitente": t.remitente,
        "leida_en": t.leida_en,
        "texto": t.texto,
        "revisiones": [
            {
                "clave": c,
                "nombre": nombre,
                "pasa": hechas[c]["pasa"] if c in hechas else None,
                "detalle": hechas[c]["detalle"] if c in hechas else "No se alcanzó a mirar",
            }
            for c, nombre in REVISIONES.items()
        ],
        "pago_detalle": _pago(db, pago, t) if pago else None,
        "candidatos": candidatos(db, t) if abierta else [],
        "aprobaciones": [aprobaciones.salida(db, a, lector) for a in pedidos],
        "atendida_por": comun.quien(db, t.atendida_por),
        "atendida_en": t.atendida_en,
        "en_extracto_en": t.en_extracto_en,
        "no_aparece_desde": t.no_aparece_desde,
        "puede_unir": abierta and not pedidos,
        "puede_devolver": (abierta or t.estado == T.PRUEBA) and not pedidos,
        "puede_descartar": t.estado == T.SOSPECHOSA,
        "puede_abrir_caso": t.caso is None,
    }


def _pago(db: Session, pago: Pago, t: BrebTransferencia) -> dict[str, Any]:
    cobro = db.scalar(select(BrebCobro).where(BrebCobro.pago_id == pago.id))
    rifa = db.get(Rifa, pago.rifa_id) if pago.rifa_id else None
    reserva = db.get(Reserva, pago.reserva_id) if pago.reserva_id else None
    boletos = db.scalars(select(Boleto).where(Boleto.pago_id == pago.id)).all()
    espera = cobro.valor if cobro else pago.monto
    diferencia = (t.valor or 0) - espera
    return {
        "referencia": pago.referencia,
        "estado": pago.estado,
        "comprador": comun.quien(db, pago.pagador_id),
        "pidio_pagar_en": cobro.creado_en if cobro else pago.creado_en,
        "rifa": {"codigo": rifa.codigo, "premio": premio(rifa)} if rifa else None,
        "numeros": [formato_numero(n, rifa.cantidad_boletos) for n in reserva.numeros] if rifa and reserva else [],
        "numeros_apartados": reserva is not None and reserva.estado == EstadoReserva.ACTIVA,
        "boletos": len(boletos),
        "boletos_frenados": sum(b.frenado_en is not None for b in boletos),
        "valor_esperado": espera,
        "valor_esperado_texto": comun.pesos(espera),
        "precio": cobro.precio if cobro else pago.monto,
        "diferencia": diferencia,
        "diferencia_texto": "Es el valor exacto"
        if diferencia == 0
        else f"llegaron {comun.pesos(abs(diferencia))} de {'más' if diferencia > 0 else 'menos'}",
        "pidio_devolucion_en": cobro.pidio_devolucion_en if cobro else None,
        "se_puede_unir": cobro is not None
        and cobro.pidio_devolucion_en is None
        and pago.estado == EstadoPago.PENDIENTE
        and 0 <= cobro.precio - (t.valor or 0) <= 99,
    }


def candidatos(db: Session, t: BrebTransferencia) -> list[dict[str, Any]]:
    """Los pagos sin resolver de esas horas que esperan un valor parecido, el mejor de primero."""
    valor = int(t.valor or 0)
    horas = timedelta(hours=int(comun.parametro(db, "breb_tarde_horas")))
    filas = db.execute(
        select(Pago, Usuario)
        .join(BrebCobro, BrebCobro.pago_id == Pago.id)
        .join(Usuario, Usuario.id == Pago.pagador_id)
        .where(
            Pago.estado == EstadoPago.PENDIENTE,
            BrebCobro.estado.in_([EstadoCobro.ESPERANDO, EstadoCobro.VENCIDO, EstadoCobro.REVISION]),
            BrebCobro.creado_en >= t.hora - horas,
            or_(BrebCobro.precio.between(valor, valor + 99), Pago.id == t.pago_id),
        )
        .order_by(func.abs(BrebCobro.valor - valor), BrebCobro.creado_en)
        .limit(50)
    ).all()
    suyos = [
        {**_pago(db, pago, t), "mismo_nombre": comun.mismo_nombre(t.nombre, f"{u.nombres or ''} {u.apellidos or ''}")}
        for pago, u in filas
    ]
    return sorted(suyos, key=lambda c: not c["mismo_nombre"])[:10]


# ---- lo que espera un sí ------------------------------------------------------------------------------------------


def _pedidos(db: Session) -> list[Aprobacion]:
    return list(
        db.scalars(
            select(Aprobacion)
            .where(
                Aprobacion.accion.in_([transferencias.ACCION_UNIR, transferencias.ACCION_DEVOLVER]),
                Aprobacion.estado == EstadoAprobacion.PENDIENTE,
            )
            .order_by(Aprobacion.pedida_en)
        )
    )


def por_aprobar(db: Session, lector: Usuario) -> list[dict[str, Any]]:
    salida = []
    for ap in _pedidos(db):
        t = db.get(BrebTransferencia, uuid.UUID(ap.objeto_id))
        if t is not None:
            pago = db.get(Pago, t.pago_id) if t.pago_id else None
            salida.append(
                {
                    "transferencia": fila(t, pago.referencia if pago else None),
                    "aprobacion": aprobaciones.salida(db, ap, lector),
                }
            )
    return salida


def por_transferir(db: Session, pag: Paginacion) -> Any:
    """Las devoluciones que tiene que hacer una persona desde el banco."""
    from app.modulos.dinero_entrega.modelos import DestinatarioDevolucion

    q = select(OrdenDinero).where(OrdenDinero.estado == EstadoOrden.POR_TRANSFERIR)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    items = []
    for o in db.scalars(q.order_by(OrdenDinero.creada_en).offset(pag.desde).limit(pag.por_pagina)):
        dest = db.get(DestinatarioDevolucion, o.destinatario_id) if o.destinatario_id else None
        t = db.get(BrebTransferencia, o.transferencia_id) if o.transferencia_id else None
        pago_id = dest.pago_id if dest else (t.pago_id if t else None)
        pago = db.get(Pago, pago_id) if pago_id else None
        cobro = db.scalar(select(BrebCobro).where(BrebCobro.pago_id == pago_id)) if pago_id else None
        items.append(
            {
                "orden": o.referencia,
                **_plata(o.valor),
                "pago": pago.referencia if pago else None,
                "para": comun.quien(db, pago.pagador_id) if pago else (t.nombre if t else None),
                "llave": cobro.llave_tapada if cobro else None,
                "falta_la_llave": cobro is None or cobro.llave_tapada is None,
                "desde": o.creada_en,
            }
        )
    return pag.armar(items, total)


def llave_para_devolver(db: Session, orden: OrdenDinero) -> str | None:
    """La llave completa de la persona, para quien haga la transferencia. Quien la muestre debe anotarlo en la
    bitácora: es un dato personal."""
    from app.modulos.dinero_entrega.modelos import DestinatarioDevolucion

    dest = db.get(DestinatarioDevolucion, orden.destinatario_id) if orden.destinatario_id else None
    t = db.get(BrebTransferencia, orden.transferencia_id) if orden.transferencia_id else None
    pago_id = dest.pago_id if dest else (t.pago_id if t else None)
    fila_ = db.execute(
        select(BrebCobro, Pago.referencia).join(Pago, Pago.id == BrebCobro.pago_id).where(Pago.id == pago_id)
    ).first()
    return comun.abrir(fila_[0].llave_devolucion, fila_[1]) if fila_ else None


# ---- el extracto --------------------------------------------------------------------------------------------------


def noches(db: Session, desde: date | None, hasta: date | None, pag: Paginacion) -> Any:
    dia = func.date(func.timezone(_ZONA, BrebTransferencia.hora))
    confirmada = (BrebTransferencia.estado == T.CONFIRMADA) & (BrebTransferencia.origen == "correo")
    q = select(
        dia.label("dia"),
        func.count().filter(confirmada).label("confirmadas"),
        func.coalesce(func.sum(BrebTransferencia.valor).filter(confirmada), 0).label("valor"),
        func.count().filter(BrebTransferencia.no_aparece_desde.is_not(None)).label("diferencias"),
        func.coalesce(
            func.sum(BrebTransferencia.valor).filter(BrebTransferencia.no_aparece_desde.is_not(None)), 0
        ).label("por_explicar"),
    ).where(BrebTransferencia.confiable.is_(True), BrebTransferencia.hora < _inicio(reloj.hoy_bogota()))
    if desde:
        q = q.where(BrebTransferencia.hora >= _inicio(desde))
    if hasta:
        q = q.where(BrebTransferencia.hora < _inicio(hasta + timedelta(days=1)))
    q = q.group_by(dia)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    filas = db.execute(q.order_by(dia.desc()).offset(pag.desde).limit(pag.por_pagina)).all()
    con = _con_extracto(db, [f.dia for f in filas])
    return pag.armar(
        [
            {
                "dia": f.dia,
                "confirmadas": f.confirmadas,
                **_plata(int(f.por_explicar or f.valor)),
                "diferencias": f.diferencias,
                "estado": "diferencia" if f.diferencias else ("cuadra" if f.dia in con else "sin_extracto"),
                "estado_texto": (f"{f.diferencias} diferencia" + ("s" if f.diferencias != 1 else ""))
                if f.diferencias
                else ("Cuadra" if f.dia in con else "Falta el extracto"),
            }
            for f in filas
        ],
        total,
    )


def _con_extracto(db: Session, dias: list[date]) -> set[date]:
    if not dias:
        return set()
    lapsos = db.execute(
        select(BrebExtracto.desde, BrebExtracto.hasta).where(
            BrebExtracto.desde <= max(dias), BrebExtracto.hasta >= min(dias)
        )
    ).all()
    return {d for d in dias if any(a <= d <= b for a, b in lapsos)}


def noche(db: Session, dia: date) -> dict[str, Any]:
    if dia >= reloj.hoy_bogota():
        raise NoEncontrado("Ese día todavía no termina.", "DIA_SIN_COMPARAR")
    del_dia = (BrebTransferencia.hora >= _inicio(dia), BrebTransferencia.hora < _inicio(dia + timedelta(days=1)))
    todas = db.scalars(
        select(BrebTransferencia)
        .where(BrebTransferencia.confiable.is_(True), *del_dia)
        .order_by(BrebTransferencia.hora)
    ).all()
    confirmadas = [t for t in todas if t.estado == T.CONFIRMADA and t.origen == "correo"]
    estan = [t for t in confirmadas if t.en_extracto_en is not None]
    faltan = [t for t in todas if t.no_aparece_desde is not None]
    comparada = db.get(BrebNoche, dia)
    ultimo = db.scalar(
        select(BrebExtracto)
        .where(BrebExtracto.desde <= dia, BrebExtracto.hasta >= dia)
        .order_by(BrebExtracto.subido_en.desc())
        .limit(1)
    )
    return {
        "dia": dia,
        "comparada_en": comparada.comparada_en if comparada else None,
        "extracto": {"subido_en": ultimo.subido_en, "subido_por": comun.quien(db, ultimo.subido_por)}
        if ultimo
        else None,
        "confirmo": _suma(confirmadas),
        "en_extracto": _suma(estan),
        "no_aparece": _suma(faltan),
        "las_que_no_aparecen": [_no_aparece(db, t) for t in faltan],
        "no_las_vio_clover": [fila(t, None) for t in todas if t.origen == "extracto"],
        "se_busca_otra_vez": _inicio(reloj.hoy_bogota() + timedelta(days=1)) + timedelta(hours=2) if faltan else None,
    }


def _suma(suyas: list[BrebTransferencia]) -> dict[str, Any]:
    return {"cuantas": len(suyas), **_plata(sum(int(t.valor or 0) for t in suyas))}


def _no_aparece(db: Session, t: BrebTransferencia) -> dict[str, Any]:
    pago = db.get(Pago, t.pago_id) if t.pago_id else None
    return {
        **fila(t, pago.referencia if pago else None),
        "comprobante": t.comprobante,
        "desde": t.no_aparece_desde,
        "pago_detalle": _pago(db, pago, t) if pago else None,
    }
