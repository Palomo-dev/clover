"""Conciliación (A7 «Conciliación»): lo que Clover vendió por rifa contra el corte diario de la pasarela.

leer_corte(db, actor, fecha=None, duplicados=()) -> CortePasarela
    Lee el corte de un día: solo trae lo ocurrido desde el corte anterior (simulada: lo arma con los pagos que la
    pasarela aprobó). En ensayo se le pueden agregar cobros duplicados para probar diferencias. Releer la misma fecha
    lo reemplaza.
trabajo_leer_cortes(db)
    Lee solo, cada día, los cortes que falten, en orden.
calcular(db, rifa) -> Conciliacion
    Compara contra TODOS los cortes leídos (una línea que venga en dos cuenta una vez) y abre partidas (idempotente):
    pago_sin_boleto, boleto_sin_pago, cobro_duplicado, contracargo, valor_distinto.
conciliar(db, actor, codigo)
    Sin partidas abiertas: la rifa queda «Conciliada» y se asienta la liquidación de la pasarela al banco. El costo es
    el que ella reportó; `pasarela_pb` solo estima lo que no lo traiga. Si llega después, se asienta la diferencia.
"""

import uuid
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from typing import Any

import structlog
from sqlalchemy import BigInteger, case, cast, delete, exists, func, select, text
from sqlalchemy.orm import Session, aliased

from app.core import eventos, reloj
from app.core.dinero import en_su_moneda, formato_pesos, porcentaje
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import comun, devoluciones, libro
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    MAQUINA_PARTIDA,
    Conciliacion,
    CortePasarela,
    EstadoConciliacion,
    EstadoPartida,
    LineaCorte,
    Partida,
    TipoDevolucion,
    TipoLineaCorte,
    TipoPartida,
)
from app.modulos.pagos import aportes, pasarela
from app.modulos.pagos.modelos import Pago, TipoPago
from app.modulos.pagos.pasarela import MONEDA, LineaReporte, Pasarela
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa

P = EstadoPartida
HORA_CORTE = time(6, 0)
_SIGUE_EN_EL_CORTE = timedelta(days=180)  # lo que tarda en llegar el último contracargo de una pasarela que se dejó
DIAS_POR_RECUPERAR = 31  # hasta dónde busca el trabajo cortes que falten
log = structlog.get_logger("clover.conciliacion")
RIFAS_CONCILIABLES = {
    EstadoRifa.VENTAS_CERRADAS,
    EstadoRifa.GANADOR_NO_VENDIDO,
    EstadoRifa.SORTEADA,
    EstadoRifa.PREMIO_ENTREGADO,
    EstadoRifa.LIQUIDADA,
    EstadoRifa.CANCELADA,
}


def _exigir_escritura(db: Session, actor: Usuario) -> None:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    permisos.exigir(db, actor, "finanzas.aprobar")


# ---- Corte ------------------------------------------------------------------------------------------


def cortes(db: Session, pag: Paginacion, desde: date | None = None, hasta: date | None = None) -> dict[str, Any]:
    """Los cortes ya leídos, del más nuevo al más viejo, con lo que trajo cada uno. Dos consultas, sin importar cuántos
    sean."""
    condiciones = []
    if desde:
        condiciones.append(CortePasarela.fecha >= desde)
    if hasta:
        condiciones.append(CortePasarela.fecha <= hasta)
    total = db.scalar(select(func.count()).select_from(CortePasarela).where(*condiciones)) or 0
    hoja = (
        select(CortePasarela)
        .where(*condiciones)
        .order_by(CortePasarela.fecha.desc())
        .offset(pag.desde)
        .limit(pag.por_pagina)
        .subquery()
    )

    def de(tipo: str) -> tuple[Any, Any]:
        es = LineaCorte.tipo == tipo
        return func.count(LineaCorte.id).filter(es), func.coalesce(func.sum(LineaCorte.monto).filter(es), 0)

    filas = db.execute(
        select(
            hoja.c.fecha,
            hoja.c.corte_en,
            hoja.c.origen,
            hoja.c.leido_en,
            Usuario,
            *de(TipoLineaCorte.COBRO),
            *de(TipoLineaCorte.DEVOLUCION),
            *de(TipoLineaCorte.CONTRACARGO),
            func.count(LineaCorte.rifa_codigo.distinct()),
        )
        .select_from(hoja)
        .outerjoin(Usuario, Usuario.id == hoja.c.leido_por)
        .outerjoin(LineaCorte, LineaCorte.corte_id == hoja.c.id)
        .group_by(hoja.c.fecha, hoja.c.corte_en, hoja.c.origen, hoja.c.leido_en, Usuario.id)
        .order_by(hoja.c.fecha.desc())
    ).all()
    items = []
    for fecha, corte_en, origen, leido_en, quien, n_c, v_c, n_d, v_d, n_x, v_x, rifas in filas:
        items.append(
            {
                "fecha": fecha,
                "corte_en": iso(corte_en),
                "origen": origen,
                "leido_en": iso(leido_en),
                "leido_por": comun.persona(db, quien.id) if quien else None,  # None: lo leyó el sistema
                "rifas": rifas,
                "cobros": {"cantidad": n_c, "valor": int(v_c)},
                "devoluciones": {"cantidad": n_d, "valor": int(v_d)},
                "contracargos": {"cantidad": n_x, "valor": int(v_x)},
                "neto": int(v_c) - int(v_d) - int(v_x),
            }
        )
    return {"filas": items, "total": total}


def _hora_del_corte(fecha: date) -> datetime:
    return datetime.combine(fecha, HORA_CORTE, tzinfo=reloj.ZONA_NEGOCIO)


def trabajo_leer_cortes(db: Session) -> int:
    """Lee los cortes que falten hasta hoy, del más viejo al más nuevo. Si uno falla, los siguientes esperan: un día
    saltado haría ver boletos sin pago que sí se cobraron. Hace su propio commit, uno por corte."""
    hoy = reloj.hoy_bogota()
    if reloj.ahora() < _hora_del_corte(hoy):
        hoy -= timedelta(days=1)
    primero = db.scalar(select(func.min(CortePasarela.fecha)))
    desde = max(primero, hoy - timedelta(days=DIAS_POR_RECUPERAR)) if primero else hoy
    leidos = set(db.scalars(select(CortePasarela.fecha).where(CortePasarela.fecha >= desde)))
    hechos = 0
    for n in range((hoy - desde).days + 1):
        fecha = desde + timedelta(days=n)
        if fecha in leidos:
            continue
        try:
            leer_corte(db, None, fecha)
        except ErrorClover as error:
            db.rollback()
            log.warning("corte_no_leido", fecha=fecha.isoformat(), codigo=error.codigo)
            break
        db.commit()
        hechos += 1
    return hechos


def _reporte(db: Session, quien: Pasarela, desde: datetime | None, hasta: datetime) -> list[LineaReporte]:
    """Lo que dice la pasarela, completo o nada: con una línea que no se entienda, el día entero espera."""
    try:
        lineas = quien.leer_reporte(db, desde, hasta)
    except ErrorClover:
        raise
    except Exception as e:
        log.warning("reporte_sin_respuesta", pasarela=quien.nombre, error=type(e).__name__)
        raise ErrorClover(
            "PASARELA_NO_RESPONDE", "La pasarela no entregó el reporte del día. Intenta más tarde.", 503
        ) from e
    for x in lineas:
        entero = isinstance(x.monto, int) and not isinstance(x.monto, bool) and x.monto > 0
        if x.tipo not in set(TipoLineaCorte) or not entero or x.moneda != MONEDA or not x.referencia_pasarela:
            raise ErrorClover(
                "REPORTE_NO_SE_ENTIENDE",
                "El reporte de la pasarela trae un movimiento que no entendemos. No se guardó nada.",
                502,
                detalles={"tipo": str(x.tipo)[:24], "referencia": str(x.referencia_pasarela)[:64]},
            )
    return list(lineas)


def _las_del_corte(db: Session, hasta: datetime) -> list[Pasarela]:
    """Las activas y las que ya no lo están pero cobraron hace poco: todavía les llegan devoluciones y contracargos."""
    listas = pasarela.exigir_alguna()
    ya = {p.nombre for p in listas}
    cobraron = db.scalars(select(Pago.pasarela).where(Pago.creado_en >= hasta - _SIGUE_EN_EL_CORTE).distinct())
    return [*listas, *(p for n in sorted(set(cobraron) - ya) if (p := pasarela.de(n)).nombre == n)]


def leer_corte(
    db: Session, actor: Usuario | None, fecha: date | None = None, duplicados: list[str] | None = None
) -> CortePasarela:
    """Les pide a las pasarelas lo que movieron entre el corte anterior y las 06:00 de esa fecha. `duplicados`
    (solo ensayo) agrega un segundo cobro del mismo pago."""
    hoy = reloj.hoy_bogota()
    fecha = fecha or hoy
    if fecha > hoy:
        raise ErrorClover(
            "CORTE_EN_EL_FUTURO",
            f"El {comun.fecha_txt(fecha)} todavía no llega. Elige hoy o un día anterior.",
            422,
            {"campo": "fecha"},
        )
    corte_en = _hora_del_corte(fecha)
    desde = db.scalar(select(func.max(CortePasarela.corte_en)).where(CortePasarela.fecha < fecha))
    quienes = _las_del_corte(db, corte_en)
    # Todas o ninguna: con el reporte de una sola, los pagos de la otra parecerían boletos sin pago.
    lineas = [(quien.nombre, x) for quien in quienes for x in _reporte(db, quien, desde, corte_en)]
    # Uno a la vez por día: si el corte es nuevo no hay fila que bloquear, y dos lecturas lo crearían dos veces.
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:c, 0))"), {"c": f"corte:{fecha.isoformat()}"})
    corte = db.scalar(select(CortePasarela).where(CortePasarela.fecha == fecha).with_for_update())
    if corte is None:
        corte = CortePasarela(id=uuid.uuid4(), fecha=fecha, corte_en=corte_en, origen="", leido_en=reloj.ahora())
        db.add(corte)
    else:
        db.execute(delete(LineaCorte).where(LineaCorte.corte_id == corte.id))
        corte.leido_en = reloj.ahora()
    corte.origen = quienes[0].nombre[:16] if len(quienes) == 1 else "varias"
    corte.leido_por = actor.id if actor else None
    db.flush()
    for ref in duplicados or []:
        pago = db.scalar(select(Pago).where(Pago.referencia == ref))
        if pago is None:
            raise NoEncontrado(f"No encontramos el pago {ref}.", "PAGO_NO_ENCONTRADO")
        repetido = LineaReporte("cobro", ref, f"SIM-DUP-{ref}", pago.monto, pago.resuelto_en or corte_en)
        lineas.append((pago.pasarela, repetido))
    referencias = {x.referencia_pago for _, x in lineas}
    con_rifa = select(Pago.referencia, Rifa.codigo).join(Rifa, Rifa.id == Pago.rifa_id)
    rifas = dict(db.execute(con_rifa.where(Pago.referencia.in_(referencias))).tuples().all())
    for cual, x in lineas:
        db.add(
            LineaCorte(
                corte_id=corte.id,
                tipo=x.tipo,
                pasarela=cual,
                referencia_pago=x.referencia_pago,
                referencia_pasarela=x.referencia_pasarela,
                rifa_codigo=rifas.get(x.referencia_pago),
                monto=x.monto,
                costo=x.costo,
                ocurrido_en=x.ocurrido_en,
            )
        )
    db.flush()
    auditoria.registrar(
        db,
        "conciliacion.corte_leido",
        "corte_pasarela",
        fecha.isoformat(),
        actor,
        {"corte": iso(corte_en), "duplicados": len(duplicados or [])},
    )
    return corte


def ultimo_corte(db: Session) -> CortePasarela | None:
    return db.scalar(select(CortePasarela).order_by(CortePasarela.fecha.desc()).limit(1))


# ---- Calcular -----------------------------------------------------------------------------------------


def _partida(
    db: Session,
    rifa: Rifa,
    tipo: TipoPartida,
    referencia: str,
    valor: int,
    detalle: str,
    usuario_id: uuid.UUID | None = None,
    pago_id: uuid.UUID | None = None,
    boleto: int | None = None,
) -> Partida:
    existente = db.scalar(
        select(Partida).where(Partida.rifa_id == rifa.id, Partida.tipo == tipo, Partida.referencia == referencia)
    )
    if existente is not None:
        return existente
    p = Partida(
        id=uuid.uuid4(),
        rifa_id=rifa.id,
        tipo=tipo,
        referencia=referencia,
        valor=valor,
        detalle=detalle[:500],
        usuario_id=usuario_id,
        pago_id=pago_id,
        boleto_numero=boleto,
        estado=P.ABIERTA,
    )
    db.add(p)
    db.flush()
    db.refresh(p)
    auditoria.registrar(
        db,
        "conciliacion.partida_abierta",
        "partida",
        p.codigo,
        None,
        {"rifa": rifa.codigo, "tipo": tipo, "valor": valor},
    )
    return p


def _vigente() -> Any:
    """La misma línea de la pasarela puede venir en dos cortes: cuenta la del más nuevo."""
    otra, su_corte, este_corte = aliased(LineaCorte), aliased(CortePasarela), aliased(CortePasarela)
    fecha = select(este_corte.fecha).where(este_corte.id == LineaCorte.corte_id).correlate(LineaCorte).scalar_subquery()
    return ~(
        select(otra.id)
        .join(su_corte, su_corte.id == otra.corte_id)
        .where(
            otra.pasarela == LineaCorte.pasarela,
            otra.referencia_pasarela == LineaCorte.referencia_pasarela,
            otra.tipo == LineaCorte.tipo,
            su_corte.fecha > fecha,
        )
        .correlate(LineaCorte)
        .exists()
    )


def _reportado(db: Session, rifa: Rifa, referencia: str) -> None:
    """Un corte posterior trajo el cobro que faltaba: la partida se cierra sola."""
    p = db.scalar(
        select(Partida).where(
            Partida.rifa_id == rifa.id,
            Partida.tipo == TipoPartida.BOLETO_SIN_PAGO,
            Partida.referencia == referencia,
            Partida.estado == P.ABIERTA,
        )
    )
    if p is not None:
        _cambiar_partida(db, p, P.RESUELTA, None, "reportado_despues", "La pasarela lo reportó en un corte posterior")


@en_su_moneda
def calcular(db: Session, rifa: Rifa, corte: CortePasarela | None = None) -> Conciliacion:
    """Compara Clover contra los cortes leídos y abre las partidas que falten. `corte` es el último. No hace commit."""
    corte = corte or ultimo_corte(db)
    conc = db.scalar(select(Conciliacion).where(Conciliacion.rifa_id == rifa.id).with_for_update())
    if conc is None:
        conc = Conciliacion(
            id=uuid.uuid4(), rifa_id=rifa.id, estado=EstadoConciliacion.CON_DIFERENCIA, calculada_en=reloj.ahora()
        )
        db.add(conc)
        db.flush()
    boletos = db.scalars(select(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.estado != EstadoBoleto.ANULADO)).all()
    conc.clover_boletos = len(boletos)
    conc.clover_valor = sum(b.precio_pagado for b in boletos)
    conc.calculada_en = reloj.ahora()
    if corte is None:
        return conc
    conc.corte_id = corte.id
    lineas = db.scalars(
        select(LineaCorte)
        .where(LineaCorte.rifa_codigo == rifa.codigo, _vigente())
        .order_by(LineaCorte.ocurrido_en, LineaCorte.referencia_pasarela)
    ).all()
    cobros: dict[str, list[LineaCorte]] = defaultdict(list)
    for ln in lineas:
        if ln.tipo == TipoLineaCorte.COBRO:
            cobros[ln.referencia_pago].append(ln)
    contracargos = [ln for ln in lineas if ln.tipo == TipoLineaCorte.CONTRACARGO]
    conc.pasarela_pagos = sum(len(v) for v in cobros.values())
    conc.pasarela_valor = sum(ln.monto for v in cobros.values() for ln in v)
    conc.contracargos_cantidad = len(contracargos)
    conc.contracargos_valor = sum(ln.monto for ln in contracargos)
    pagos_rifa = {
        p.referencia: p
        for p in db.scalars(select(Pago).where(Pago.rifa_id == rifa.id, Pago.tipo == TipoPago.COMPRA_BOLETOS))
    }
    con_boleto = {b.pago_id for b in boletos}
    for ref, lns in cobros.items():
        pago = pagos_rifa.get(ref)
        if pago is not None:
            # El cobro propio va primero; los demás del mismo pago son los duplicados.
            lns.sort(key=lambda ln: ln.referencia_pasarela != pago.referencia_pasarela)
            _reportado(db, rifa, ref)
            cobrado = devoluciones.cobrado_de(pago)
            if lns[0].monto != cobrado:
                _partida(
                    db,
                    rifa,
                    TipoPartida.VALOR_DISTINTO,
                    ref,
                    lns[0].monto - cobrado,
                    f"La pasarela reporta {formato_pesos(lns[0].monto)} por el pago {ref}, y en Clover es de "
                    f"{formato_pesos(cobrado)}",
                    pago.pagador_id,
                    pago.id,
                )
        if len(lns) > 1:
            for extra in lns[1:]:
                _partida(
                    db,
                    rifa,
                    TipoPartida.COBRO_DUPLICADO,
                    extra.referencia_pasarela,
                    extra.monto,
                    f"Cobro duplicado del pago {ref} ({extra.referencia_pasarela})",
                    pago.pagador_id if pago else None,
                    pago.id if pago else None,
                )
                libro.asentar_una_vez(
                    db,
                    f"cobro_duplicado:{extra.referencia_pasarela}",
                    f"Cobro duplicado del pago {ref} en la pasarela",
                    [(libro.PASARELA_POR_COBRAR, extra.monto, 0), (libro.POR_IDENTIFICAR, 0, extra.monto)],
                    rifa_id=rifa.id,
                    pago_id=pago.id if pago else None,
                )
        if pago is not None and pago.id not in con_boleto:
            _partida(
                db,
                rifa,
                TipoPartida.PAGO_SIN_BOLETO,
                ref,
                lns[0].monto,
                f"Pago aprobado el {comun.fecha_txt(pago.resuelto_en)} sin boleto: {pago.motivo or 'no se aplicó'}",
                pago.pagador_id,
                pago.id,
            )
    for ref, pago in pagos_rifa.items():
        if pago.id in con_boleto and ref not in cobros and pago.resuelto_en and pago.resuelto_en < corte.corte_en:
            _partida(
                db,
                rifa,
                TipoPartida.BOLETO_SIN_PAGO,
                ref,
                -pago.monto,
                f"Boleto emitido con el pago {ref}, que la pasarela no reporta",
                pago.pagador_id,
                pago.id,
            )
    for ln in contracargos:
        pago = pagos_rifa.get(ln.referencia_pago)
        _partida(
            db,
            rifa,
            TipoPartida.CONTRACARGO,
            ln.referencia_pasarela,
            -ln.monto,
            f"Contracargo {ln.referencia_pasarela} del pago {ln.referencia_pago}",
            pago.pagador_id if pago else None,
            pago.id if pago else None,
        )
    aporte = aportes.por_rifa(db, [rifa.id]).get(rifa.id, 0)
    conc.diferencia = conc.pasarela_valor + aporte - conc.contracargos_valor - conc.clover_valor
    abiertas = _abiertas(db, rifa.id)
    if conc.estado == EstadoConciliacion.CONCILIADO and abiertas:
        conc.estado = EstadoConciliacion.CON_DIFERENCIA
    db.flush()
    return conc


A_LA_VISTA = RIFAS_CONCILIABLES | {EstadoRifa.EN_VENTA}
_TOTALES = (
    "clover_boletos",
    "clover_valor",
    "pasarela_pagos",
    "pasarela_valor",
    "contracargos_cantidad",
    "contracargos_valor",
)


def _con_partidas_por_abrir(db: Session, corte: CortePasarela) -> set[uuid.UUID]:
    """Rifas en las que `calcular` abriría (o cerraría sola) alguna partida: las mismas reglas, en consultas."""
    cobro = LineaCorte.tipo == TipoLineaCorte.COBRO

    def falta(tipo: TipoPartida, referencia: Any) -> Any:
        return ~exists().where(Partida.rifa_id == Rifa.id, Partida.tipo == tipo, Partida.referencia == referencia)

    con_boleto = exists().where(
        Boleto.pago_id == Pago.id, Boleto.rifa_id == Rifa.id, Boleto.estado != EstadoBoleto.ANULADO
    )
    de_boletos = (Pago.rifa_id == Rifa.id) & (Pago.tipo == TipoPago.COMPRA_BOLETOS)
    pago_sin_boleto = (
        select(Rifa.id)
        .join(LineaCorte, LineaCorte.rifa_codigo == Rifa.codigo)
        .join(Pago, (Pago.referencia == LineaCorte.referencia_pago) & de_boletos)
        .where(cobro, ~con_boleto, falta(TipoPartida.PAGO_SIN_BOLETO, LineaCorte.referencia_pago))
    )
    boleto_sin_pago = (
        select(Rifa.id)
        .join(Pago, de_boletos)
        .where(
            Pago.resuelto_en < corte.corte_en,
            con_boleto,
            ~exists().where(
                cobro, LineaCorte.rifa_codigo == Rifa.codigo, LineaCorte.referencia_pago == Pago.referencia
            ),
            falta(TipoPartida.BOLETO_SIN_PAGO, Pago.referencia),
        )
    )
    contracargo = (
        select(Rifa.id)
        .join(LineaCorte, LineaCorte.rifa_codigo == Rifa.codigo)
        .where(
            LineaCorte.tipo == TipoLineaCorte.CONTRACARGO,
            falta(TipoPartida.CONTRACARGO, LineaCorte.referencia_pasarela),
        )
    )
    # De un pago cobrado n veces, n - 1 líneas deben tener su partida.
    con_partida = exists().where(
        Partida.rifa_id == Rifa.id,
        Partida.tipo == TipoPartida.COBRO_DUPLICADO,
        Partida.referencia == LineaCorte.referencia_pasarela,
    )
    duplicado = (
        select(Rifa.id)
        .join(LineaCorte, LineaCorte.rifa_codigo == Rifa.codigo)
        .where(cobro, _vigente())
        .group_by(Rifa.id, LineaCorte.referencia_pago)
        .having(func.count() - 1 > func.count().filter(con_partida))
    )
    cobrado = func.coalesce(cast(Pago.detalle["monto_por_devolver"].astext, BigInteger), Pago.monto)
    otro_valor = (
        select(Rifa.id)
        .join(LineaCorte, LineaCorte.rifa_codigo == Rifa.codigo)
        .join(Pago, (Pago.referencia == LineaCorte.referencia_pago) & de_boletos)
        .where(
            cobro,
            _vigente(),
            LineaCorte.monto != cobrado,
            ~con_partida,
            falta(TipoPartida.VALOR_DISTINTO, LineaCorte.referencia_pago),
        )
    )
    reportado_despues = (
        select(Partida.rifa_id)
        .join(LineaCorte, LineaCorte.referencia_pago == Partida.referencia)
        .where(cobro, Partida.tipo == TipoPartida.BOLETO_SIN_PAGO, Partida.estado == P.ABIERTA)
    )
    consultas = (pago_sin_boleto, boleto_sin_pago, contracargo, duplicado, otro_valor, reportado_despues)
    return {id_ for q in consultas for id_ in db.scalars(q)}


def sincronizar_todas(db: Session, corte: CortePasarela | None = None) -> int:
    """Deja al día la conciliación de todas las rifas con ventas. Da lo mismo que `calcular` una por una, pero suma
    en la base; `calcular` solo corre en las que tienen algo por abrir. No hace commit. Devuelve cuántas cambiaron."""
    corte = corte or ultimo_corte(db)
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.estado.in_(A_LA_VISTA)).order_by(Rifa.codigo))}
    if not rifas:
        return 0
    abiertas = set(db.scalars(select(Partida.rifa_id).where(Partida.estado == P.ABIERTA).distinct()))
    guardadas = {c.rifa_id: c for c in db.scalars(select(Conciliacion).where(Conciliacion.rifa_id.in_(rifas)))}
    una_por_una = {id_ for id_ in rifas if id_ not in guardadas}
    una_por_una |= {i for i, c in guardadas.items() if c.estado == EstadoConciliacion.CONCILIADO and i in abiertas}
    if corte is not None:
        una_por_una |= _con_partidas_por_abrir(db, corte) & rifas.keys()

    ceros = dict.fromkeys(_TOTALES, 0)
    totales: dict[uuid.UUID, dict[str, int]] = {i: dict(ceros) for i in rifas}
    vendido = (
        select(Boleto.rifa_id, func.count(), func.coalesce(func.sum(Boleto.precio_pagado), 0))
        .where(Boleto.rifa_id.in_(rifas), Boleto.estado != EstadoBoleto.ANULADO)
        .group_by(Boleto.rifa_id)
    )
    for id_, cantidad, valor in db.execute(vendido):
        totales[id_].update(clover_boletos=cantidad, clover_valor=int(valor))
    if corte is not None:
        por_codigo = {r.codigo: r.id for r in rifas.values()}
        lineas = (
            select(LineaCorte.rifa_codigo, LineaCorte.tipo, func.count(), func.sum(LineaCorte.monto))
            .where(LineaCorte.rifa_codigo.in_(por_codigo), _vigente())
            .group_by(LineaCorte.rifa_codigo, LineaCorte.tipo)
        )
        claves = {
            TipoLineaCorte.COBRO: ("pasarela_pagos", "pasarela_valor"),
            TipoLineaCorte.CONTRACARGO: ("contracargos_cantidad", "contracargos_valor"),
        }
        for codigo, tipo, cantidad, monto in db.execute(lineas):
            if tipo in claves:
                totales[por_codigo[codigo]].update(zip(claves[tipo], (cantidad, int(monto)), strict=True))

    puestos = aportes.por_rifa(db, rifas)
    cambian = 0
    for id_, conc in guardadas.items():
        if id_ in una_por_una:
            continue
        nuevos: dict[str, Any] = dict(totales[id_])
        if corte is None:  # sin corte no se toca lo de la pasarela
            nuevos = {k: nuevos[k] for k in ("clover_boletos", "clover_valor")}
        else:
            nuevos["corte_id"] = corte.id
            entro = nuevos["pasarela_valor"] + puestos.get(id_, 0)
            nuevos["diferencia"] = entro - nuevos["contracargos_valor"] - nuevos["clover_valor"]
        if any(getattr(conc, k) != v for k, v in nuevos.items()):
            for k, v in nuevos.items():
                setattr(conc, k, v)
            conc.calculada_en = reloj.ahora()
            cambian += 1
    db.flush()
    for id_ in sorted(una_por_una, key=lambda i: rifas[i].codigo):
        calcular(db, rifas[id_], corte)
    return cambian + len(una_por_una)


def trabajo_comparar(db: Session) -> int:
    """Compara contra el último corte aunque nadie abra Finanzas, para que «Pendientes» cuente lo que hay."""
    n = sincronizar_todas(db)
    db.commit()
    return n


def _abiertas(db: Session, rifa_id: uuid.UUID) -> int:
    return len(db.scalars(select(Partida.id).where(Partida.rifa_id == rifa_id, Partida.estado == P.ABIERTA)).all())


# ---- Acciones ---------------------------------------------------------------------------------------


def _partida_de(db: Session, rifa: Rifa, codigo_partida: str) -> Partida:
    p = db.scalar(
        select(Partida).where(Partida.codigo == codigo_partida.upper(), Partida.rifa_id == rifa.id).with_for_update()
    )
    if p is None:
        raise NoEncontrado("No encontramos esa partida en esta rifa.", "PARTIDA_NO_ENCONTRADA")
    return p


def _cambiar_partida(
    db: Session, p: Partida, hacia: EstadoPartida, actor: Usuario | None, accion: str, nota: str | None
) -> None:
    MAQUINA_PARTIDA.validar(p.estado, hacia)
    p.estado, p.accion, p.nota, p.resuelta_en = hacia, accion, nota, reloj.ahora()
    p.resuelta_por = actor.id if actor else None
    auditoria.registrar(
        db, f"conciliacion.partida_{hacia}", "partida", p.codigo, actor, {"accion": accion, "nota": nota}
    )


def explicar(
    db: Session, actor: Usuario, codigo: str, partida: str, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    rifa = ciclo.obtener(db, codigo)
    p = _partida_de(db, rifa, partida)
    codigo_m, texto = comun.validar_motivo(db, "partida_explicada", motivo_codigo, detalle)
    p.motivo_codigo = codigo_m
    _cambiar_partida(
        db, p, P.EXPLICADA, actor, "marcar_explicada", texto or comun.texto_motivo(db, "partida_explicada", codigo_m)
    )
    db.commit()
    return detalle_conciliacion(db, codigo, actor)


def pedir_devolucion(
    db: Session, actor: Usuario, codigo: str, partida: str, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    """Pago sin boleto o cobro duplicado → devolución (dos aprobaciones en «Devoluciones»).

    La partida queda explicada."""
    _exigir_escritura(db, actor)
    rifa = ciclo.obtener(db, codigo)
    p = _partida_de(db, rifa, partida)
    if p.tipo not in (TipoPartida.PAGO_SIN_BOLETO, TipoPartida.COBRO_DUPLICADO):
        raise Conflicto("ACCION_NO_APLICA", "Esta partida no se resuelve con una devolución.")
    codigo_m, texto = comun.validar_motivo(db, "devolucion", motivo_codigo, detalle)
    pago = db.get(Pago, p.pago_id) if p.pago_id else None
    if pago is None or p.usuario_id is None:
        raise Conflicto("PAGO_DESCONOCIDO", "No sabemos a quién devolver: abre un caso.")
    if p.tipo == TipoPartida.PAGO_SIN_BOLETO:
        dev = devoluciones.para_pago_por_devolver(db, pago, actor.id, partida=p)
        if dev is None:
            raise Conflicto("PAGO_NO_POR_DEVOLVER", "Ese pago no está pendiente de devolución en Pagos.")
    else:
        dev = devoluciones.crear(
            db,
            TipoDevolucion.COBRO_DUPLICADO,
            [(p.usuario_id, pago.id, None, p.valor)],
            codigo_m,
            texto or f"Cobro duplicado del pago {pago.referencia}",
            f"duplicado:{p.referencia}",
            rifa=rifa,
            pedida_por=actor.id,
            partida=p,
        )
    _cambiar_partida(db, p, P.EXPLICADA, actor, "pedir_devolucion", f"Devolución {dev.codigo} en trámite")
    db.commit()
    salida = detalle_conciliacion(db, codigo, actor)
    salida["mensaje"] = f"Pedimos la devolución {dev.codigo}. La aprueban dos personas en «Devoluciones»."
    return salida


def anular_boleto(
    db: Session, actor: Usuario, codigo: str, partida: str, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    rifa = ciclo.obtener(db, codigo)
    p = _partida_de(db, rifa, partida)
    if p.tipo != TipoPartida.BOLETO_SIN_PAGO:
        raise Conflicto("ACCION_NO_APLICA", "Solo se anula el boleto de una partida «boleto sin pago».")
    comun.validar_motivo(db, "anular_boleto", motivo_codigo, detalle)
    from app.modulos.boletos import servicio as boletos

    anular = getattr(boletos, "anular_boleto", None)
    if anular is None:
        raise ErrorClover(
            "MODULO_NO_DISPONIBLE", "Anular boletos todavía no está disponible: falta integrarlo en Boletos.", 503
        )
    for b in db.scalars(select(Boleto).where(Boleto.pago_id == p.pago_id, Boleto.estado != EstadoBoleto.ANULADO)):
        anular(db, b.id, f"Partida {p.codigo}", actor)
    _cambiar_partida(db, p, P.RESUELTA, actor, "anular_boleto", "Boleto anulado")
    db.commit()
    return detalle_conciliacion(db, codigo, actor)


def abrir_caso(
    db: Session, actor: Usuario, codigo: str, partida: str, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    rifa = ciclo.obtener(db, codigo)
    p = _partida_de(db, rifa, partida)
    codigo_m, texto = comun.validar_motivo(db, "abrir_caso", motivo_codigo, detalle)
    escuchas = eventos.publicar(
        db,
        "dinero.caso_pedido",
        {"rifa_codigo": rifa.codigo, "partida": p.codigo, "tipo": p.tipo, "motivo_codigo": codigo_m, "detalle": texto},
    )
    _cambiar_partida(
        db,
        p,
        P.EXPLICADA,
        actor,
        "abrir_caso",
        "Caso abierto en Reclamos" if escuchas else "Caso pedido a Reclamos (módulo aún no integrado)",
    )
    db.commit()
    return detalle_conciliacion(db, codigo, actor)


def costo_de(db: Session, rifa: Rifa) -> tuple[int, bool]:
    """Lo que cobra la pasarela por los movimientos de la rifa, y si algo de eso es estimado."""
    signo = case((LineaCorte.tipo == TipoLineaCorte.COBRO, 1), (LineaCorte.tipo == TipoLineaCorte.CONTRACARGO, -1))
    real, sin_costo, faltan = db.execute(
        select(
            func.coalesce(func.sum(LineaCorte.costo), 0),
            func.coalesce(func.sum(signo * LineaCorte.monto).filter(LineaCorte.costo.is_(None)), 0),
            func.count().filter(LineaCorte.costo.is_(None), LineaCorte.tipo == TipoLineaCorte.COBRO),
        ).where(LineaCorte.rifa_codigo == rifa.codigo, _vigente())
    ).one()
    estimado = porcentaje(max(int(sin_costo), 0), catalogo.parametros(db).pasarela_pb)
    return int(real) + estimado, faltan > 0


def _llego_el_real(conc: Conciliacion, costo: int, estimado: bool) -> bool:
    """La rifa se concilió con un costo y la pasarela reportó otro. Un estimado nuevo no cambia lo ya asentado."""
    return conc.costo_pasarela is not None and not estimado and conc.costo_pasarela != costo


def _asentar_liquidacion(db: Session, rifa: Rifa, corte: CortePasarela, conc: Conciliacion, costo: int) -> None:
    bruto = conc.pasarela_valor - conc.contracargos_valor
    clave, texto = f"conciliacion:{rifa.codigo}", f"La pasarela liquida lo cobrado de {rifa.codigo}"
    if conc.liquidado_banco is not None:
        if conc.costo_pasarela is None or conc.costo_pasarela == costo:
            return
        # Ya se había conciliado con otro costo: se asienta solo la diferencia.
        clave += f":costo:{corte.fecha.isoformat()}:{costo}"
        texto = f"La pasarela reportó el costo real de {rifa.codigo}"
        bruto, costo = 0, costo - conc.costo_pasarela
    neto = bruto - costo
    if bruto <= 0 and costo == 0:
        return
    libro.asentar_una_vez(
        db,
        clave,
        f"{texto} (corte {corte.fecha.isoformat()})",
        [
            (libro.BANCO, max(neto, 0), max(-neto, 0)),
            (libro.PASARELA_COSTOS, max(costo, 0), max(-costo, 0)),
            (libro.PASARELA_POR_COBRAR, 0, bruto),
        ],
        rifa_id=rifa.id,
    )


def conciliar(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    if rifa.estado not in RIFAS_CONCILIABLES:
        raise Conflicto("VENTAS_ABIERTAS", "Se concilia una rifa con las ventas cerradas.")
    corte = ultimo_corte(db)
    if corte is None:
        raise Conflicto("SIN_CORTE", "Todavía no hay corte de la pasarela. Léelo primero.")
    conc = calcular(db, rifa, corte)
    abiertas = _abiertas(db, rifa.id)
    if abiertas:
        raise Conflicto(
            "PARTIDAS_ABIERTAS",
            f"Falta{'n' if abiertas > 1 else ''} {abiertas} partida{'s' if abiertas > 1 else ''} por resolver.",
            detalles={"partidas": abiertas},
        )
    bruto = conc.pasarela_valor - conc.contracargos_valor
    comision, estimado = costo_de(db, rifa)
    if conc.costo_pasarela is not None and not _llego_el_real(conc, comision, estimado):
        comision = conc.costo_pasarela
    _asentar_liquidacion(db, rifa, corte, conc, comision)
    conc.estado, conc.conciliada_en, conc.conciliada_por, conc.liquidado_banco = (
        EstadoConciliacion.CONCILIADO,
        reloj.ahora(),
        actor.id,
        bruto - comision,
    )
    conc.costo_pasarela = comision
    auditoria.registrar(
        db,
        "conciliacion.conciliada",
        "rifa",
        rifa.codigo,
        actor,
        {"bruto": bruto, "comision_pasarela": comision, "estimada": estimado, "corte": corte.fecha.isoformat()},
    )
    db.commit()
    salida = detalle_conciliacion(db, codigo, actor)
    salida["mensaje"] = (
        f"Rifa conciliada. La pasarela liquida {formato_pesos(bruto - comision, rifa.moneda)} al banco. "
        "Queda en la bitácora."
    )
    return salida


# ---- Vistas -----------------------------------------------------------------------------------------


def _partida_dict(db: Session, p: Partida) -> dict[str, Any]:
    acciones = []
    if p.estado == P.ABIERTA:
        acciones = ["marcar_explicada", "abrir_caso"]
        if p.tipo in (TipoPartida.PAGO_SIN_BOLETO, TipoPartida.COBRO_DUPLICADO):
            acciones.insert(0, "pedir_devolucion")
        if p.tipo == TipoPartida.BOLETO_SIN_PAGO:
            acciones.insert(0, "anular_boleto")
    return {
        "id": p.codigo,
        "usuario": comun.usuario_breve(db, p.usuario_id),
        "tipo": p.tipo,
        "boleto": p.boleto_numero,
        "detalle": p.detalle,
        "valor": p.valor,
        "estado": p.estado,
        "nota": p.nota,
        "caso": p.caso,
        "acciones": acciones,
    }


def fila(db: Session, rifa: Rifa, conc: Conciliacion) -> dict[str, Any]:
    from app.modulos.dinero_entrega.entregas import _rifa_breve

    partidas = db.scalars(select(Partida).where(Partida.rifa_id == rifa.id)).all()
    return {
        "rifa": _rifa_breve(db, rifa),
        "estado": conc.estado,
        "diferencia": conc.diferencia,
        "boletos": conc.clover_boletos,
        "pagos": conc.pasarela_pagos,
        "partidas": len(partidas),
        "partidas_abiertas": sum(1 for p in partidas if p.estado == P.ABIERTA),
    }


def detalle_conciliacion(db: Session, codigo: str, lector: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo)
    corte = ultimo_corte(db)
    conc = calcular(db, rifa, corte)
    partidas = db.scalars(select(Partida).where(Partida.rifa_id == rifa.id).order_by(Partida.creada_en)).all()
    abiertas = sum(1 for p in partidas if p.estado == P.ABIERTA)
    costo, estimado = costo_de(db, rifa)
    if permisos.es_solo_lectura(lector):
        conciliar_ok: Any = comun.bloqueo("solo_lectura")
    elif not permisos.puede(db, lector, "finanzas.aprobar"):
        conciliar_ok = comun.bloqueo("sin_permiso")
    elif conc.estado == EstadoConciliacion.CONCILIADO and not _llego_el_real(conc, costo, estimado):
        conciliar_ok = comun.bloqueo("estado")
    elif abiertas:
        conciliar_ok = comun.bloqueo("partidas_abiertas", cantidad=abiertas)
    else:
        conciliar_ok = True
    salida = {
        **fila(db, rifa, conc),
        "costo_pasarela": {"valor": costo, "estimado": estimado},
        "corte": iso(corte.corte_en) if corte else None,
        "clover": {"boletos": conc.clover_boletos, "valor": conc.clover_valor},
        "pasarela": {
            "pagos": conc.pasarela_pagos,
            "valor": conc.pasarela_valor,
            "contracargos": {"cantidad": conc.contracargos_cantidad, "valor": conc.contracargos_valor},
            "neto": conc.pasarela_valor - conc.contracargos_valor,
        },
        "lista": [_partida_dict(db, p) for p in partidas],
        "conciliada_en": iso(conc.conciliada_en),
        "liquidado_banco": conc.liquidado_banco,
        "acciones": {"conciliar": conciliar_ok},
    }
    db.commit()
    return salida


def listar(
    db: Session,
    pag: Paginacion,
    estado: str | None = None,
    q: str | None = None,
    loteria: str | None = None,
    rifador: str | None = None,
) -> dict[str, Any]:
    from app.modulos.dinero_entrega.entregas import rifas_breves

    corte = ultimo_corte(db)
    sincronizar_todas(db, corte)
    total_p, abiertas_p = func.count(Partida.id), func.count(Partida.id).filter(Partida.estado == P.ABIERTA)
    por_rifa = select(Partida.rifa_id, total_p.label("partidas"), abiertas_p.label("abiertas"))
    sub = por_rifa.group_by(Partida.rifa_id).subquery()
    abiertas = func.coalesce(sub.c.abiertas, 0)
    condiciones = [Rifa.estado.in_(A_LA_VISTA), *comun.filtros_rifa(db, q, loteria, rifador)]
    if estado:
        condiciones.append(Conciliacion.estado == estado)
    base = (
        select(Rifa, Conciliacion, func.coalesce(sub.c.partidas, 0), abiertas)
        .join(Conciliacion, Conciliacion.rifa_id == Rifa.id)
        .outerjoin(sub, sub.c.rifa_id == Rifa.id)
        .where(*condiciones)
    )
    total = db.scalar(select(func.count()).select_from(base.with_only_columns(Rifa.id).subquery())) or 0
    conciliada = case((Conciliacion.estado == EstadoConciliacion.CONCILIADO, 1), else_=0)
    pagina = db.execute(
        base.order_by(conciliada, abiertas.desc(), Rifa.codigo).offset(pag.desde).limit(pag.por_pagina)
    ).all()
    breves = rifas_breves(db, [r for r, *_ in pagina])
    filas = [
        {
            "rifa": breves[r.id],
            "estado": c.estado,
            "diferencia": c.diferencia,
            "boletos": c.clover_boletos,
            "pagos": c.pasarela_pagos,
            "partidas": n,
            "partidas_abiertas": a,
        }
        for r, c, n, a in pagina
    ]
    db.commit()
    return {"corte": iso(corte.corte_en) if corte else None, "filas": filas, "total": total}
