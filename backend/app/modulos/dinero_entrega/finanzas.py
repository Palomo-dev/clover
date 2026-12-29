"""Finanzas (A7): el encabezado y las colas de derechos y de comisiones.

resumen(db) -> dict                  # encabezado: pone al día la conciliación y los desembolsos, y cuenta
pendientes(db) -> dict               # para el menú (`GET /admin/pendientes`): solo cuenta, no escribe nada
derechos(db, filtros, pag) -> dict   # derechos de explotación pagados, causados y por girar, rifa por rifa
comisiones(db, filtros, pag) -> dict # comisión de Clover, rifa por rifa

Las cifras salen de lo que ya está guardado: la liquidación, la rifa y el libro. Aquí no se calcula dinero.
"""

import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import ModoOperador
from app.core.dinero import formato_pb, formato_pesos
from app.core.errores import ErrorClover
from app.core.paginacion import Paginacion
from app.modulos.boletos import numeros
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.dinero_entrega import comun, conciliacion, desembolsos, deudas, giros, ordenes
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    CONTRACARGOS_ABIERTOS,
    Contracargo,
    Desembolso,
    Devolucion,
    EstadoDesembolso,
    EstadoDevolucion,
    EstadoPartida,
    GiroDerechos,
    Partida,
)
from app.modulos.pagos import pendientes as pagos_pendientes
from app.modulos.pagos.modelos import EstadoPago, MovimientoContable, Pago
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import Liquidacion

D = EstadoDesembolso
CUENTA_DERECHOS = "derechos_por_pagar_operador"

# Los mismos segmentos «abiertos» y «por_aprobar» de la cola de desembolsos, para contarlos en la base.
_PAGO_PENDIENTE = and_(
    Desembolso.retenido_en.is_(None),
    or_(
        Desembolso.estado.in_((D.POR_PEDIR, D.EN_TRANSFERENCIA, D.DEVUELTO_BANCO)),
        and_(Desembolso.programado_para.is_(None), Desembolso.estado.in_((D.POR_APROBAR, D.APROBACION_1))),
    ),
)
_DEVOLUCION_ABIERTA = Devolucion.estado != EstadoDevolucion.DEVUELTA
_CONTRACARGO_ABIERTO = Contracargo.estado.in_(CONTRACARGOS_ABIERTOS)
_PARTIDA_ABIERTA = Partida.estado == EstadoPartida.ABIERTA


def _partidas_a_la_vista() -> Any:
    return (
        select(Partida.rifa_id)
        .join(Rifa, Rifa.id == Partida.rifa_id)
        .where(_PARTIDA_ABIERTA, Rifa.estado.in_(conciliacion.A_LA_VISTA))
    )


def resumen(db: Session) -> dict[str, Any]:
    corte = conciliacion.ultimo_corte(db)
    conciliacion.sincronizar_todas(db, corte)
    segmentos, por_salir = desembolsos.conteos(db)
    abiertas = _partidas_a_la_vista().subquery()
    partidas, con_partidas = db.execute(
        select(func.count(), func.count(func.distinct(abiertas.c.rifa_id))).select_from(abiertas)
    ).one()
    devueltas = db.scalar(select(func.count()).select_from(Devolucion).where(_DEVOLUCION_ABIERTA)) or 0
    contracargos = db.scalar(select(func.count()).select_from(Contracargo).where(_CONTRACARGO_ABIERTO)) or 0
    por_aprobar = segmentos["por_aprobar"]
    salida = {
        "pendientes": por_aprobar + segmentos["abiertos"] + devueltas + contracargos + partidas,
        "partidas_abiertas": partidas,
        "desembolsos_por_aprobar": por_aprobar,
        "corte": {"cuando": iso(corte.corte_en) if corte else None},
        "pestanas": {
            "conciliacion": con_partidas,
            "derechos": _conteos_derechos(db, Filtros())["por_girar"],
            "comisiones": _conteos_comisiones(db, Filtros())["por_liquidar"],
            "desembolsos": segmentos["abiertos"] + por_aprobar + segmentos["retenidos"] + por_salir,
            "devoluciones": devueltas,
            "contracargos": contracargos,
        },
        "segmentos": segmentos,
        "pagos_por_revisar": pagos_pendientes.cuantos_por_revisar(db) + len(desembolsos.por_revisar(db)),
        "ordenes_sin_salir": ordenes.sin_salir(db),
        "deudas_rifadores": deudas.resumen(db),
    }
    db.commit()
    return salida


def pagos_por_revisar(db: Session, pag: Paginacion) -> dict[str, Any]:
    """Pagos que la pasarela no ha confirmado y que debe mirar una persona (ver `pagos/pendientes.py`). Adelante, en la
    primera página, las transferencias en las que el banco dijo otro valor."""
    hallados = pagos_pendientes.por_revisar(db, pag)
    del_banco = desembolsos.por_revisar(db)
    filas = [_transferencia_por_revisar(db, d) for d in del_banco] if pag.desde == 0 else []
    for p in hallados["filas"]:
        rifa = db.get(Rifa, p.rifa_id) if p.rifa_id else None
        motivo = str(p.detalle["por_revisar"])
        filas.append(
            {
                "referencia": p.referencia,
                "referencia_pasarela": p.referencia_pasarela,
                "tipo": p.tipo,
                "valor": p.monto,
                "medio": p.medio,
                "rifa": rifa.codigo if rifa else None,
                "usuario": comun.usuario_breve(db, p.pagador_id),
                "desde": iso(p.creado_en),
                "motivo": {"codigo": motivo, "texto": pagos_pendientes.MOTIVOS.get(motivo, motivo)},
            }
        )
    return {"filas": filas, "total": hallados["total"] + len(del_banco)}


def _transferencia_por_revisar(db: Session, d: Desembolso) -> dict[str, Any]:
    rifa = db.get(Rifa, d.rifa_id)
    assert rifa is not None and d.banco_dijo_valor is not None
    texto = (
        f"El banco dice que le pagó {formato_pesos(d.banco_dijo_valor, rifa.moneda)} al rifador y le pedimos "
        f"{formato_pesos(d.valor, rifa.moneda)}. Aclara con el banco: el pago queda en espera hasta que lo corrija."
    )
    return {
        "referencia": d.referencia_banco,
        "referencia_pasarela": None,
        "tipo": "transferencia",
        "valor": d.valor,
        "medio": "banco",
        "rifa": rifa.codigo,
        "usuario": comun.usuario_breve(db, rifa.rifador_id),
        "desde": iso(d.aprobado_en or d.pedido_en),
        "motivo": {"codigo": "banco_otro_valor", "texto": texto},
    }


def pendientes(db: Session) -> dict[str, Any]:
    """Lo mismo que `resumen()["pendientes"]`, leído de lo ya guardado. Un trabajo en segundo plano lo tiene al día."""
    ahora = reloj.ahora()
    inicio = reloj.en_bogota(ahora.date(), datetime.min.time())
    fin = inicio + timedelta(days=1)
    total = hoy = vencidos = 0
    antiguos: list[datetime] = []
    for modelo, filtro, desde in (
        (Desembolso, _PAGO_PENDIENTE, Desembolso.pedido_en),
        (Devolucion, _DEVOLUCION_ABIERTA, Devolucion.pedida_en),
        (Contracargo, _CONTRACARGO_ABIERTO, Contracargo.recibido_en),
    ):
        n, vence_hoy, vencio, antiguo = db.execute(
            select(
                func.count(),
                func.count().filter(modelo.vence >= inicio, modelo.vence < fin),
                func.count().filter(modelo.vence < ahora),
                func.min(desde),
            )
            .select_from(modelo)
            .where(filtro)
        ).one()
        total, hoy, vencidos = total + n, hoy + vence_hoy, vencidos + vencio
        antiguos += [antiguo] if antiguo else []
    n, antiguo = db.execute(
        select(func.count(), func.min(Partida.creada_en))
        .select_from(Partida)
        .join(Rifa, Rifa.id == Partida.rifa_id)
        .where(_PARTIDA_ABIERTA, Rifa.estado.in_(conciliacion.A_LA_VISTA))
    ).one()
    antiguos += [antiguo] if antiguo else []
    return {
        "pendientes": total + n,
        "vencen_hoy": hoy,
        "vencidos": vencidos,
        "mas_antiguo": min(antiguos, default=None),
    }


class ProveedorFinanzas:
    """Proveedor «finanzas» (app/core/proveedores.py): lo que el menú del panel dice de A7."""

    def pendientes(self, db: Session) -> dict[str, Any]:
        return pendientes(db)


# ---- Filtros -------------------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Filtros:
    q: str | None = None
    loteria: str | None = None
    rifador: str | None = None
    desde: date | None = None  # fecha del sorteo
    hasta: date | None = None
    solo_radicadas: bool = False  # la autoridad solo ve lo que se le radicó

    def condiciones(self, db: Session) -> list[Any]:
        if self.desde and self.hasta and self.desde > self.hasta:
            raise ErrorClover(
                "RANGO_INVALIDO", "La fecha inicial va antes de la final.", 422, detalles={"campo": "desde"}
            )
        salida = comun.filtros_rifa(db, self.q, self.loteria, self.rifador)
        if self.desde:
            salida.append(Rifa.fecha_sorteo >= reloj.en_bogota(self.desde, datetime.min.time()))
        if self.hasta:
            salida.append(Rifa.fecha_sorteo < reloj.en_bogota(self.hasta + timedelta(days=1), datetime.min.time()))
        if self.solo_radicadas:
            salida.append(Rifa.radicado.is_not(None))
        return salida

    def textos(self) -> list[tuple[str, str]]:
        """Para decirlos en el reporte."""
        pares = (("Búsqueda", self.q), ("Lotería", self.loteria), ("Quien rifa", self.rifador))
        return [(k, v.strip()) for k, v in pares if v and v.strip()]


def _tarifa(db: Session, rifa: Rifa, clave: str) -> str | None:
    params = (
        catalogo.parametros_desde_dict(rifa.parametros_congelados)
        if rifa.parametros_congelados
        else catalogo.parametros(db)
    )
    valor = getattr(params, clave, None)
    return formato_pb(valor) if valor is not None else None


# ---- Derechos de explotación -----------------------------------------------------------------------------------------

_SALDO = (
    select(
        MovimientoContable.rifa_id,
        func.sum(MovimientoContable.credito - MovimientoContable.debito).label("saldo"),
    )
    .where(MovimientoContable.cuenta == CUENTA_DERECHOS)
    .group_by(MovimientoContable.rifa_id)
    .subquery()
)
_POR_GIRAR = func.coalesce(_SALDO.c.saldo, 0)
_DEVUELTOS = Rifa.estado == EstadoRifa.RECHAZADA
SEGMENTOS_DERECHOS: dict[str, Any] = {
    "por_liquidar": and_(~_DEVUELTOS, Liquidacion.id.is_(None)),
    "por_girar": and_(~_DEVUELTOS, Liquidacion.id.is_not(None), _POR_GIRAR > 0),
    "girados": Rifa.id.in_(select(GiroDerechos.rifa_id)),
    "devueltos": _DEVUELTOS,
}
TEXTO_DERECHOS = {
    "por_liquidar": "Pagados, por liquidar",
    "por_girar": "Por girar al operador",
    "devueltos": "Se devuelven a quien rifa",
    "girados": "Girados al operador",
    "sin_saldo": "Sin saldo por girar",
}


# «Verificada por Clover» no paga derechos ni tiene operador: ahí no hay nada que cobrar, girar ni devolver.
CON_DERECHOS = (Rifa.nivel_garantias == NivelGarantias.CINCO_GARANTIAS, Rifa.modo_operador != ModoOperador.SIN_OPERADOR)


def _de_derechos(*columnas: Any, condiciones: list[Any]) -> Any:
    return (
        select(*columnas)
        .select_from(Rifa)
        .outerjoin(Liquidacion, Liquidacion.rifa_id == Rifa.id)
        .outerjoin(_SALDO, _SALDO.c.rifa_id == Rifa.id)
        .where(Rifa.derechos_pagados > 0, *CON_DERECHOS, *condiciones)
    )


def _conteos_derechos(db: Session, f: Filtros) -> dict[str, int]:
    columnas = [func.count(), *(func.count().filter(c) for c in SEGMENTOS_DERECHOS.values())]
    fila = db.execute(_de_derechos(*columnas, condiciones=f.condiciones(db))).one()
    return dict(zip(("todos", *SEGMENTOS_DERECHOS), fila, strict=True))


def derechos(db: Session, f: Filtros, pag: Paginacion, segmento: str = "todos") -> dict[str, Any]:
    from app.modulos.dinero_entrega.entregas import rifas_breves

    condiciones = f.condiciones(db)
    if segmento in SEGMENTOS_DERECHOS:
        condiciones.append(SEGMENTOS_DERECHOS[segmento])
    emitido = func.coalesce(Rifa.cantidad_boletos, 0) * func.coalesce(Rifa.precio_boleto, 0)
    n, total_emitido, pagado, por_girar = db.execute(
        _de_derechos(
            func.count(),
            func.coalesce(func.sum(emitido), 0),
            func.coalesce(func.sum(Rifa.derechos_pagados), 0),
            func.coalesce(func.sum(_POR_GIRAR), 0),
            condiciones=condiciones,
        )
    ).one()
    filas = db.execute(
        _de_derechos(Rifa, Liquidacion, _POR_GIRAR, condiciones=condiciones)
        .order_by(Rifa.fecha_sorteo.desc().nullslast(), Rifa.codigo)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    ).all()
    breves = rifas_breves(db, [r for r, *_ in filas])
    referencias = [r.pago_previo_referencia for r, *_ in filas if r.pago_previo_referencia]
    pagos = {p.referencia: p for p in db.scalars(select(Pago).where(Pago.referencia.in_(referencias)))}
    girados = giros.de_rifas(db, [r.id for r, *_ in filas])
    esperan = giros.pendientes(db, [r.codigo for r, *_ in filas])
    items = []
    for r, liq, saldo in filas:
        if r.estado == EstadoRifa.RECHAZADA:
            estado = "devueltos"
        elif liq is None:
            estado = "por_liquidar"
        else:
            estado = "por_girar" if saldo > 0 else "girados" if r.id in girados else "sin_saldo"
        giro, pedido = girados.get(r.id), esperan.get(r.codigo)
        pago = pagos.get(r.pago_previo_referencia or "")
        cobrado = pago is not None and pago.estado in (
            EstadoPago.APROBADO,
            EstadoPago.POR_DEVOLVER,
            EstadoPago.DEVUELTO,
        )
        items.append(
            {
                "rifa": breves[r.id],
                "estado": estado,
                "estado_texto": TEXTO_DERECHOS[estado],
                "total_emitido": (r.cantidad_boletos or 0) * (r.precio_boleto or 0),
                "tarifa": _tarifa(db, r, "derechos_explotacion_pb"),
                "pagado": r.derechos_pagados,
                "causado": liq.derechos_causados if liq else None,
                "por_devolver": liq.devolucion_derechos if liq else None,
                "por_girar": int(saldo),
                "recibido_en": iso(pago.resuelto_en) if pago is not None and cobrado else None,
                "girado_en": giro.girado_en if giro else None,
                "giro": giros.breve(giro) if giro else None,
                "giro_pedido": {"codigo": pedido.codigo, "en": iso(pedido.pedida_en)} if pedido else None,
                "pago_referencia": r.pago_previo_referencia,
                "comprobante": r.comprobante_derechos,
                "documento": f"/admin/rifas/{r.codigo}/derechos.pdf",
            }
        )
    totales = {
        "rifas": n,
        "total_emitido": int(total_emitido),
        "pagado": int(pagado),
        "por_girar": int(por_girar),
    }
    return {"resumen": {"conteos": _conteos_derechos(db, f), "totales": totales}, "filas": items, "total": n}


# ---- Comisión de Clover ----------------------------------------------------------------------------------------------

SEGMENTOS_COMISIONES: dict[str, Any] = {
    "por_liquidar": Liquidacion.id.is_(None),
    "liquidadas": Liquidacion.id.is_not(None),
}
TEXTO_COMISIONES = {"por_liquidar": "Por liquidar", "liquidada": "Liquidada"}
_CON_VENTAS = tuple(conciliacion.A_LA_VISTA - {EstadoRifa.CANCELADA})  # una cancelada no se liquida


def _de_comisiones(*columnas: Any, condiciones: list[Any]) -> Any:
    return (
        select(*columnas)
        .select_from(Rifa)
        .outerjoin(Liquidacion, Liquidacion.rifa_id == Rifa.id)
        .where(or_(Liquidacion.id.is_not(None), Rifa.estado.in_(_CON_VENTAS)), *condiciones)
    )


def _conteos_comisiones(db: Session, f: Filtros) -> dict[str, int]:
    columnas = [func.count(), *(func.count().filter(c) for c in SEGMENTOS_COMISIONES.values())]
    fila = db.execute(_de_comisiones(*columnas, condiciones=f.condiciones(db))).one()
    return dict(zip(("todas", *SEGMENTOS_COMISIONES), fila, strict=True))


def comisiones(db: Session, f: Filtros, pag: Paginacion, segmento: str = "todas") -> dict[str, Any]:
    from app.modulos.dinero_entrega.entregas import rifas_breves

    condiciones = f.condiciones(db)
    if segmento in SEGMENTOS_COMISIONES:
        condiciones.append(SEGMENTOS_COMISIONES[segmento])
    sumas = (
        Liquidacion.ventas,
        Liquidacion.comision_causada,
        Liquidacion.costo_pasarela,
        Liquidacion.desembolso,
    )
    n, liquidadas, *totales = db.execute(
        _de_comisiones(
            func.count(),
            func.count(Liquidacion.id),
            *(func.coalesce(func.sum(c), 0) for c in sumas),
            condiciones=condiciones,
        )
    ).one()
    filas = db.execute(
        _de_comisiones(Rifa, Liquidacion, condiciones=condiciones)
        .order_by(Rifa.fecha_sorteo.desc().nullslast(), Rifa.codigo)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    ).all()
    rifas = [r for r, _ in filas]
    breves = rifas_breves(db, rifas)
    vendido: dict[uuid.UUID, tuple[int, int]] = numeros.ventas(db, [r.id for r, liq in filas if liq is None])
    pagos = {d.rifa_id: d for d in db.scalars(select(Desembolso).where(Desembolso.rifa_id.in_([r.id for r in rifas])))}
    items = []
    for r, liq in filas:
        estado = "liquidada" if liq else "por_liquidar"
        d = pagos.get(r.id)
        items.append(
            {
                "rifa": breves[r.id],
                "verificada": r.modo_operador == ModoOperador.SIN_OPERADOR,
                "estado": estado,
                "estado_texto": TEXTO_COMISIONES[estado],
                "vendido": liq.ventas if liq else vendido.get(r.id, (0, 0))[1],
                "tarifa": _tarifa(db, r, "comision_plataforma_pb"),
                "cobrada_al_publicar": r.comision_pagada or 0,
                "comision": liq.comision_causada if liq else None,
                "por_devolver": liq.devolucion_comision if liq else None,
                "descontada": liq.comision_descontada if liq else None,
                "pasarela": liq.costo_pasarela if liq else None,
                "neto": liq.desembolso if liq else None,
                "estado_desembolso": desembolsos.estado_panel(d) if d else None,
                "liquidada_en": iso(liq.calculada_en) if liq else None,
            }
        )
    nombres = ("vendido", "comision", "pasarela", "neto")
    return {
        "resumen": {
            "conteos": _conteos_comisiones(db, f),
            "totales": {"rifas": liquidadas, **{k: int(v) for k, v in zip(nombres, totales, strict=True)}},
        },
        "filas": items,
        "total": n,
    }
