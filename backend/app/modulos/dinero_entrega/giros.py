"""Giro de los derechos de explotación al operador (A7). Clover no mueve ese dinero desde aquí: lo registra.

pedir(db, actor, codigo, valor, fecha, referencia, soporte_ref, nota) -> Aprobacion   # hace commit
de_rifas(db, rifa_ids) -> {rifa_id: GiroDerechos}
pendientes(db, codigos) -> {codigo: Aprobacion}        # esperan a la segunda persona

Una persona lo pide con el soporte del banco; otra lo aprueba en `/admin/aprobaciones`. Al aprobar se guarda el giro y
se asienta: baja lo que se le debe al operador y baja el banco. Una vez por rifa y por todo el saldo. Las «Verificada
por Clover» no pagan derechos: no tienen giro.
"""

import uuid
from datetime import date
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import en_su_moneda, formato_pesos
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.dinero_entrega import libro
from app.modulos.dinero_entrega.modelos import GiroDerechos
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.rifas import ciclo, garantias
from app.modulos.rifas.modelos import Rifa
from app.modulos.sorteos.modelos import Liquidacion

ACCION = "derechos.registrar_giro"
CUENTA = "derechos_por_pagar_operador"
PROPOSITO = "soporte_giro"
MOTIVO = "giro_hecho"


def saldo(db: Session, rifa_id: uuid.UUID) -> int:
    """Lo que falta girarle al operador por esta rifa, según el libro."""
    total = db.scalar(
        select(func.sum(MovimientoContable.credito - MovimientoContable.debito)).where(
            MovimientoContable.rifa_id == rifa_id, MovimientoContable.cuenta == CUENTA
        )
    )
    return int(total or 0)


@en_su_moneda
def _exigir_por_girar(db: Session, rifa: Rifa, valor: int, referencia: str) -> None:
    if garantias.es_verificada(rifa):
        raise Conflicto("RIFA_SIN_DERECHOS", "Esta rifa es «Verificada por Clover»: no paga derechos.")
    if db.scalar(select(GiroDerechos.id).where(GiroDerechos.rifa_id == rifa.id)) is not None:
        raise Conflicto("GIRO_YA_REGISTRADO", "El giro de los derechos de esta rifa ya está registrado.")
    if db.scalar(select(Liquidacion.id).where(Liquidacion.rifa_id == rifa.id)) is None:
        raise Conflicto("RIFA_SIN_LIQUIDAR", "Primero liquida la rifa: ahí se sabe cuánto se le gira al operador.")
    falta = saldo(db, rifa.id)
    if falta <= 0:
        raise Conflicto("SIN_SALDO_POR_GIRAR", "Esta rifa no tiene derechos por girar.")
    if valor != falta:
        raise ErrorClover(
            "VALOR_NO_COINCIDE",
            f"El giro es por {formato_pesos(falta)}. Revisa el valor del soporte.",
            422,
            detalles={"campo": "valor", "por_girar": falta},
        )
    if db.scalar(select(GiroDerechos.id).where(GiroDerechos.referencia == referencia)) is not None:
        raise Conflicto("REFERENCIA_REPETIDA", "Esa referencia del banco ya está en el giro de otra rifa.")


def validar_pedido(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, objeto_id)
    referencia = " ".join(str(datos.get("referencia") or "").split()).upper()
    if not 4 <= len(referencia) <= 64:
        raise ErrorClover(
            "REFERENCIA_REQUERIDA", "Escribe la referencia que dio el banco.", 422, detalles={"campo": "referencia"}
        )
    valor = datos.get("valor")
    if isinstance(valor, bool) or not isinstance(valor, int) or valor <= 0:
        raise ErrorClover("MONTO_INVALIDO", "El valor va en pesos enteros.", 422, detalles={"campo": "valor"})
    try:
        fecha = date.fromisoformat(str(datos.get("fecha")))
    except ValueError as e:
        raise ErrorClover("FECHA_INVALIDA", "Escribe la fecha del giro.", 422, detalles={"campo": "fecha"}) from e
    enviada = rifa.enviada_en.astimezone(reloj.ZONA_NEGOCIO).date() if rifa.enviada_en else None
    if fecha > reloj.hoy_bogota() or (enviada and fecha < enviada):
        raise ErrorClover(
            "FECHA_INVALIDA",
            "La fecha del giro no puede ser futura ni anterior a la rifa.",
            422,
            detalles={"campo": "fecha"},
        )
    _exigir_por_girar(db, rifa, valor, referencia)
    soporte = archivos.validar_referencia(db, datos.get("soporte_ref"), actor.id, {PROPOSITO})
    if soporte is None:
        raise ErrorClover("SOPORTE_REQUERIDO", "Adjunta el soporte del banco.", 422, detalles={"campo": "soporte_ref"})
    return {
        "rifa_codigo": rifa.codigo,
        "valor": valor,
        "fecha": fecha.isoformat(),
        "referencia": referencia,
        "soporte_ref": soporte.referencia,
    }


def pedir(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any], nota: str | None) -> Aprobacion:
    codigo = codigo.strip().upper()
    ciclo.obtener(db, codigo, bloquear=True)  # dos pedidos a la vez: el segundo ve el primero
    return aprobaciones.pedir(db, actor, ACCION, codigo, MOTIVO, nota, datos)


def al_aprobar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, ap.objeto_id, bloquear=True)
    d = ap.datos
    _exigir_por_girar(db, rifa, d["valor"], d["referencia"])  # pudo cambiar desde que se pidió
    transaccion, _ = libro.asentar_una_vez(
        db,
        f"giro_derechos:{rifa.codigo}",
        f"Giro de derechos de {rifa.codigo} al operador ({d['referencia']})",
        [(CUENTA, d["valor"], 0), (libro.BANCO, 0, d["valor"])],
        rifa_id=rifa.id,
    )
    db.add(
        GiroDerechos(
            rifa_id=rifa.id,
            valor=d["valor"],
            girado_en=date.fromisoformat(d["fecha"]),
            referencia=d["referencia"],
            soporte_ref=d["soporte_ref"],
            transaccion_id=transaccion,
            aprobacion_id=ap.id,
            pedido_por=ap.pedida_por,
            aprobado_por=actor.id,
            registrado_en=reloj.ahora(),
        )
    )
    db.flush()
    auditoria.registrar(
        db,
        "derechos.giro_registrado",
        "rifa",
        rifa.codigo,
        actor,
        {k: d[k] for k in ("valor", "fecha", "referencia", "soporte_ref")} | {"aprobacion": ap.codigo},
    )
    return {"rifa": rifa.codigo, "valor": d["valor"], "girado_en": d["fecha"]}


def de_rifas(db: Session, rifa_ids: list[uuid.UUID]) -> dict[uuid.UUID, GiroDerechos]:
    if not rifa_ids:
        return {}
    return {g.rifa_id: g for g in db.scalars(select(GiroDerechos).where(GiroDerechos.rifa_id.in_(rifa_ids)))}


def pendientes(db: Session, codigos: list[str]) -> dict[str, Aprobacion]:
    filas = db.scalars(
        select(Aprobacion).where(
            Aprobacion.accion == ACCION,
            Aprobacion.objeto_id.in_(codigos),
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )
    return {a.objeto_id: a for a in filas}


def breve(g: GiroDerechos) -> dict[str, Any]:
    """Lo que ven el panel, la autoridad y el comprobante de derechos."""
    return {
        "valor": g.valor,
        "girado_en": g.girado_en,
        "referencia": g.referencia,
        "soporte_ref": g.soporte_ref,
        "soporte": f"/archivos/{g.soporte_ref}/contenido",
    }


def rifa_del_soporte(db: Session, soporte_ref: str) -> uuid.UUID | None:
    return db.scalar(select(GiroDerechos.rifa_id).where(GiroDerechos.soporte_ref == soporte_ref))


def archivo_en_uso(db: Session, referencia: str) -> bool:
    """Un soporte aprobado, o que espera la segunda aprobación, no se borra."""
    if rifa_del_soporte(db, referencia) is not None:
        return True
    return (
        db.scalar(
            select(Aprobacion.id).where(
                Aprobacion.accion == ACCION,
                Aprobacion.estado == EstadoAprobacion.PENDIENTE,
                Aprobacion.datos["soporte_ref"].astext == referencia,
            )
        )
        is not None
    )
