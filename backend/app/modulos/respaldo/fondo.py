"""El fondo de respaldo: la plata de Clover con que se completa un premio cuando lo vendido no alcanza.

    saldo(db) -> int                         # lo que hay hoy, según el libro
    bloquear(db)                             # una compra a la vez: dos no se gastan la misma plata
    aportar_de_comision(db, rifa) -> int     # 0,5 % de lo vendido, sale de la comisión de Clover. Idempotente
    resumen(db) -> dict                      # «Fondo» del panel

Cuentas (doble partida, pesos enteros):
    fondo_respaldo        pasivo: lo que Clover tiene apartado para responder. Crece con los aportes y con lo que el
                          rifador devuelve; baja con cada compra
    premios_por_comprar   compra aprobada que todavía no se ha entregado
"""

import uuid
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import eventos
from app.core.dinero import formato_pesos, porcentaje
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import numeros
from app.modulos.dinero_entrega import libro
from app.modulos.respaldo.comun import parametro
from app.modulos.respaldo.modelos import CASO_ABIERTO, VIGENTES, CasoRespaldo, EstadoCaso, Respaldo
from app.modulos.respaldo.servicio import poliza_aceptada, tope
from app.modulos.rifas import servicio as rifas
from app.modulos.rifas.modelos import Rifa
from app.modulos.sorteos.modelos import Liquidacion

FONDO = "fondo_respaldo"
PREMIOS_POR_COMPRAR = "premios_por_comprar"
ACCION_APORTE = "respaldo.fondo_aportar"
_CANDADO = 7_419_020  # número propio de este fondo para pg_advisory_xact_lock


def bloquear(db: Session) -> None:
    db.execute(text("SELECT pg_advisory_xact_lock(:n)"), {"n": _CANDADO})


def saldo(db: Session) -> int:
    return -libro.saldos(db).get(FONDO, 0)


# ---- Aportes -------------------------------------------------------------------------------------------------


def aportar_de_comision(db: Session, rifa: Rifa) -> int:
    """Al liquidar una rifa con respaldo. No hace commit. Devuelve lo aportado (0 si ya se había hecho)."""
    r = db.scalar(select(Respaldo).where(Respaldo.rifa_id == rifa.id))
    liq = db.scalar(select(Liquidacion).where(Liquidacion.rifa_id == rifa.id))
    if r is None or r.activado_en is None or liq is None or poliza_aceptada(r, rifa.valor_premio or 0):
        return 0
    comision = liq.comision_descontada or liq.comision_causada
    valor = min(porcentaje(liq.ventas, int(parametro(db, "respaldo_fondo_pb"))), comision)
    cuenta = "comision_ganada" if liq.comision_descontada else "comision_cobrada_anticipada"
    _, nuevo = libro.asentar_una_vez(
        db,
        f"respaldo:{r.codigo}:aporte",
        f"Aporte al fondo de respaldo por la rifa {rifa.codigo}",
        [(cuenta, valor, 0), (FONDO, 0, valor)],
        rifa_id=rifa.id,
    )
    if not nuevo:
        return 0
    auditoria.registrar(
        db, "respaldo.fondo_aportado", "respaldo", r.codigo, None, {"rifa_codigo": rifa.codigo, "valor": valor}
    )
    return valor


def al_liquidar(db: Session, datos: dict[str, Any]) -> None:
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == datos.get("rifa_codigo")))
    if rifa is not None:
        aportar_de_comision(db, rifa)


def aportes_pendientes(db: Session) -> int:
    """Red de seguridad del trabajo diario: rifas liquidadas cuyo aporte no quedó asentado."""
    hechos = 0
    q = (
        select(Rifa)
        .join(Respaldo, Respaldo.rifa_id == Rifa.id)
        .join(Liquidacion, Liquidacion.rifa_id == Rifa.id)
        .where(Respaldo.activado_en.is_not(None))
    )
    for rifa in db.scalars(q).all():
        hechos += aportar_de_comision(db, rifa) > 0
    db.commit()
    return hechos


def validar_aporte(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    valor, referencia = datos.get("valor"), str(datos.get("referencia") or "").strip()[:40]
    if not isinstance(valor, int) or valor <= 0:
        raise ErrorClover("VALOR_INVALIDO", "Escribe cuánto entra al fondo, en pesos enteros.", 422)
    if len(referencia) < 4:
        raise ErrorClover("REFERENCIA_REQUERIDA", "Escribe la referencia de la transferencia.", 422)
    return {"valor": valor, "referencia": referencia}


def al_aprobar_aporte(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    valor, referencia = int(ap.datos["valor"]), str(ap.datos["referencia"])
    bloquear(db)
    _, nuevo = libro.asentar_una_vez(
        db,
        f"respaldo:fondo:{referencia}",
        f"Aporte de Clover al fondo de respaldo ({referencia})",
        [(libro.BANCO, valor, 0), (FONDO, 0, valor)],
    )
    if not nuevo:
        raise ErrorClover("REFERENCIA_REPETIDA", "Esa transferencia ya está en el fondo.", 409)
    quedo = saldo(db)
    eventos.publicar(db, "respaldo.fondo_aportado", {"valor": valor, "referencia": referencia, "saldo": quedo})
    return {"valor": valor, "saldo": quedo}


# ---- Cuentas de una rifa y del fondo entero --------------------------------------------------------------------


def cuentas_de(db: Session, rifa: Rifa, vendido: int) -> dict[str, int]:
    """Lo vendido menos la comisión y la pasarela: con eso responde primero la rifa. Es una cuenta para mostrar; la
    compra usa el desembolso ya liquidado."""
    params = rifas.params_rifa(db, rifa)
    comision = porcentaje(vendido, params.comision_plataforma_pb) if params.comision_al_liquidar else 0
    pasarela = porcentaje(vendido, params.pasarela_pb)
    return {
        "vendido": vendido,
        "comision": comision,
        "pasarela": pasarela,
        "guardado": max(0, vendido - comision - pasarela),
    }


def resumen(db: Session) -> dict[str, Any]:
    filas = db.execute(
        select(Respaldo, Rifa)
        .join(Rifa, Rifa.id == Respaldo.rifa_id)
        .where(Respaldo.estado.in_([str(e) for e in VIGENTES]))
    ).all()
    ventas = numeros.ventas(db, [rifa.id for _, rifa in filas])
    compradas: dict[uuid.UUID, int] = {}
    for rifa_id, valor in db.execute(
        select(CasoRespaldo.rifa_id, func.sum(CasoRespaldo.valor_compra))
        .where(CasoRespaldo.estado.in_([EstadoCaso.COMPRA_APROBADA, EstadoCaso.ENTREGADO]))
        .group_by(CasoRespaldo.rifa_id)
    ):
        compradas[rifa_id] = int(valor or 0)
    cubiertos = guardado = tendria = 0
    for r, rifa in filas:
        falta = max(0, r.cubre_hasta - compradas.get(rifa.id, 0))
        suyo = cuentas_de(db, rifa, ventas.get(rifa.id, (0, 0))[1])["guardado"]
        cubiertos += falta
        guardado += suyo
        tendria += max(0, falta - suyo)
    por_cobrar = db.scalar(
        select(func.coalesce(func.sum(CasoRespaldo.de_fondo - CasoRespaldo.cobrado), 0)).where(
            CasoRespaldo.estado != EstadoCaso.CANCELADO
        )
    )
    hay, minimo = saldo(db), int(parametro(db, "respaldo_fondo_minimo"))
    return {
        "saldo": hay,
        "saldo_texto": formato_pesos(hay),
        "minimo": minimo,
        "bajo_el_minimo": hay < minimo,
        "activos": len(filas),
        "casos_abiertos": db.scalar(
            select(func.count())
            .select_from(CasoRespaldo)
            .where(CasoRespaldo.estado.in_([str(e) for e in CASO_ABIERTO]))
        ),
        "premios_cubiertos": cubiertos,
        "ventas_guardadas": guardado,
        "tendria_que_poner_hoy": tendria,
        "alcanza": hay >= tendria,
        "por_cobrar_a_rifadores": int(por_cobrar or 0),
        "tope": tope(db),
        "porcentaje_pb": int(parametro(db, "respaldo_fondo_pb")),
        "nota": "Se alimenta con una parte de la comisión de Clover: al rifador no se le cobra aparte.",
        "movimientos": movimientos(db),
    }


def movimientos(db: Session, limite: int = 50) -> list[dict[str, Any]]:
    from app.core import reloj
    from app.modulos.pagos.modelos import MovimientoContable as M

    codigos = {r.id: r.codigo for r in db.scalars(select(Rifa).join(Respaldo, Respaldo.rifa_id == Rifa.id))}
    filas = db.scalars(select(M).where(M.cuenta == FONDO).order_by(M.creado_en.desc(), M.id.desc()).limit(limite))
    return [
        {
            "cuando": reloj.en_zona(m.creado_en),
            "que": m.descripcion,
            "rifa_codigo": codigos.get(m.rifa_id) if m.rifa_id else None,
            "valor": int(m.credito) - int(m.debito),
        }
        for m in filas
    ]


def exigir_respaldo(db: Session, codigo: str) -> Respaldo:
    r = db.scalar(select(Respaldo).where(Respaldo.codigo == codigo.upper()))
    if r is None:
        raise NoEncontrado("No encontramos ese respaldo.", "RESPALDO_NO_ENCONTRADO")
    return r
