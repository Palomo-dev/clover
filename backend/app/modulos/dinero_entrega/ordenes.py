"""Órdenes de dinero que salen de Clover: transferencias al rifador y devoluciones a quien compró.

    ordenar_transferencia(db, d, cuenta) -> str     deja la orden guardada; devuelve su referencia
    ordenar_devolucion(db, dest) -> str             igual, para un destinatario
    devolver_transferencia(db, id, valor) -> str    igual, para plata que llegó a la llave Bre-B sin ser de un pago
    cerrar_por_transferir(db, referencia, bien, motivo)   la persona que la hizo en el banco dice cómo terminó
    resultado(db, referencia, bien)                 el proveedor confirmó cómo terminó
    enviar(db) -> int                               trabajo: manda las que falten
    preguntar(db) -> int                            trabajo: averigua cómo terminaron las que nadie avisó

La orden se guarda en la misma transacción que la aprobación y sale DESPUÉS, desde un trabajo. Si algo se corta en
cualquier punto, se repite con la MISMA referencia y el proveedor no paga dos veces. Una referencia nueva solo nace
cuando el proveedor confirmó que la anterior falló y una persona vuelve a pedir el pago: no saber no es fallar.

Lo que se pagó con la llave Bre-B no lo puede devolver ninguna pasarela: su orden nace «por transferir» y no sale de
aquí. La hace una persona desde el banco, y quien registre ese pago la cierra con `cerrar_por_transferir`.
"""

import uuid
from datetime import datetime, timedelta
from functools import partial
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.externos import Aviso, OrdenRechazada
from app.modulos.auditoria import servicio as auditoria
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    MAQUINA_ORDEN,
    Desembolso,
    DestinatarioDevolucion,
    EstadoOrden,
    OrdenDinero,
    TipoOrden,
)
from app.modulos.dinero_entrega.proveedores import OrdenTransferencia, banco
from app.modulos.pagos import pasarela
from app.modulos.pagos.modelos import Pago
from app.modulos.rifadores import boveda
from app.modulos.rifadores.modelos import CuentaBancaria

INTENTOS_PARA_AVISAR = 5
_ESPERA_MAXIMA = timedelta(hours=1)
ESPERA_DEL_AVISO = timedelta(hours=1)  # si el banco no avisa cómo terminó, se le pregunta, y así cada hora
_POR_VUELTA = 50

log = structlog.get_logger("clover.dinero")


# ---- Dejarla lista (dentro de la transacción de quien aprueba) --------------------------------------------------


def ordenar_transferencia(db: Session, d: Desembolso, cuenta: CuentaBancaria) -> str:
    d.intentos_transferencia += 1
    referencia = f"TR-{d.codigo.removeprefix('MV-')}-{d.intentos_transferencia}"
    _crear(db, TipoOrden.TRANSFERENCIA, referencia, d.valor, desembolso_id=d.id, cuenta_id=cuenta.id)
    return referencia


def ordenar_devolucion(db: Session, dest: DestinatarioDevolucion) -> str:
    previas = select(func.count()).select_from(OrdenDinero).where(OrdenDinero.destinatario_id == dest.id)
    referencia = f"DV-{dest.id.hex[:16].upper()}-{(db.scalar(previas) or 0) + 1}"
    pago = db.get(Pago, dest.pago_id) if dest.pago_id else None
    a_mano = pago is not None and pago.pasarela in pasarela.DIRECTAS
    _crear(db, TipoOrden.DEVOLUCION, referencia, dest.valor, a_mano, destinatario_id=dest.id)
    return referencia


def devolver_transferencia(db: Session, transferencia_id: uuid.UUID, valor: int) -> str:
    previas = select(func.count()).select_from(OrdenDinero).where(OrdenDinero.transferencia_id == transferencia_id)
    referencia = f"DB-{transferencia_id.hex[:16].upper()}-{(db.scalar(previas) or 0) + 1}"
    _crear(db, TipoOrden.DEVOLUCION, referencia, valor, True, transferencia_id=transferencia_id)
    return referencia


def _crear(db: Session, tipo: TipoOrden, referencia: str, valor: int, a_mano: bool = False, **de: Any) -> None:
    estado = EstadoOrden.POR_TRANSFERIR if a_mano else EstadoOrden.POR_ENVIAR
    db.add(OrdenDinero(tipo=tipo, referencia=referencia, valor=valor, estado=estado, creada_en=reloj.ahora(), **de))
    db.flush()


# ---- Mandarla ---------------------------------------------------------------------------------------------------


def enviar(db: Session) -> int:
    """Hace su propio commit: la orden queda anotada antes de hablarle al proveedor, y sin transacción abierta."""
    ahora = reloj.ahora()
    ids = db.scalars(
        select(OrdenDinero.id)
        .where(
            OrdenDinero.estado == EstadoOrden.POR_ENVIAR,
            (OrdenDinero.proximo_intento_en.is_(None)) | (OrdenDinero.proximo_intento_en <= ahora),
        )
        .order_by(OrdenDinero.creada_en)
        .limit(_POR_VUELTA)
    ).all()
    db.commit()
    hechas = 0
    for id_ in ids:
        try:
            hechas += _enviar_una(db, id_)
        except Exception:
            db.rollback()
            log.exception("orden_dinero_fallida", orden=str(id_))
    return hechas


def _bloquear(db: Session, id_: uuid.UUID) -> OrdenDinero | None:
    """La orden, si todavía falta mandarla."""
    orden = db.scalar(
        select(OrdenDinero)
        .where(OrdenDinero.id == id_)
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    return orden if orden is not None and orden.estado == EstadoOrden.POR_ENVIAR else None


def _enviar_una(db: Session, id_: uuid.UUID) -> bool:
    orden = _bloquear(db, id_)
    if orden is None:
        db.commit()
        return False
    referencia, tipo = orden.referencia, orden.tipo
    mandar = _preparar(db, orden)
    # Primero se anota el intento: si el proceso se muere hablando con el proveedor, no lo repite sin parar.
    orden.intentos += 1
    orden.proximo_intento_en = reloj.ahora() + min(timedelta(minutes=2 ** min(orden.intentos, 10)), _ESPERA_MAXIMA)
    db.commit()
    try:
        externa = mandar()
    except OrdenRechazada as rechazo:
        _rechazada(db, tipo, referencia, rechazo.motivo)
        db.commit()
        return True
    except Exception as error:  # no contestó o contestó raro: no se sabe si pagó, así que se repite la misma
        _sin_respuesta(db, id_, error)
        db.commit()
        return False
    orden = _bloquear(db, id_)
    if orden is not None:  # si no, el aviso llegó antes que la respuesta
        orden.referencia_externa, orden.enviada_en, orden.ultimo_error = externa[:64], reloj.ahora(), None
        orden.proximo_intento_en = reloj.ahora() + ESPERA_DEL_AVISO  # desde aquí: cuándo preguntar
        _cambiar(db, orden, EstadoOrden.ENVIADA)
    db.commit()
    return True


def _preparar(db: Session, orden: OrdenDinero) -> Any:
    if orden.tipo == TipoOrden.TRANSFERENCIA:
        # La cuenta es la que se aprobó, aunque después el rifador la haya cambiado.
        cuenta = db.get(CuentaBancaria, orden.cuenta_id)
        assert cuenta is not None
        quien_paga = banco()
        numero = None
        if quien_paga.real:  # el simulado no necesita el número: ni se abre
            try:
                boveda.exigir_numero(cuenta)
                numero = boveda.abrir(db, cuenta, orden.referencia)
            except Conflicto as sin_numero:  # seguro que no se pagó: vuelve como si el banco la hubiera devuelto
                return partial(_lanzar, OrdenRechazada(sin_numero.mensaje))
            except ErrorClover as no_abre:  # cuenta como un intento, y se ve si se repite
                return partial(_lanzar, no_abre)
        transferencia = OrdenTransferencia(
            orden.referencia,
            orden.valor,
            cuenta.titular,
            cuenta.ultimos4,
            cuenta.boveda_ref,
            cuenta.banco,
            cuenta.tipo,
            numero,
        )
        return lambda: quien_paga.transferir(transferencia)
    dest = db.get(DestinatarioDevolucion, orden.destinatario_id)
    # Como está ahora: el número con que la pasarela lo conoce pudo llegar en otra sesión.
    pago = db.get(Pago, dest.pago_id, populate_existing=True) if dest is not None and dest.pago_id else None
    # Solo puede devolverla la pasarela que la cobró, aunque Clover ya use otra.
    quien = pasarela.de(pago.pasarela) if pago else pasarela.exigir_alguna()[0]
    devolucion = _devolucion(orden, pago)
    return lambda: quien.devolver(devolucion)


def _devolucion(orden: OrdenDinero, pago: Pago | None) -> pasarela.OrdenDevolucion:
    return pasarela.OrdenDevolucion(
        orden.referencia, pago.referencia if pago else None, orden.valor, pago.referencia_pasarela if pago else None
    )


def _lanzar(error: Exception) -> str:
    raise error


def _rechazada(db: Session, tipo: str, referencia: str, motivo: str) -> None:
    """El proveedor dijo que no de una: es lo mismo que si lo avisara después."""
    from app.modulos.dinero_entrega import desembolsos, devoluciones

    if tipo == TipoOrden.TRANSFERENCIA:
        desembolsos.aplicar_aviso_banco(db, {"referencia": referencia, "resultado": "devuelta", "motivo": motivo})
    else:
        devoluciones.aplicar_aviso(db, {"referencia": referencia, "resultado": "fallida", "motivo": motivo})


def _sin_respuesta(db: Session, id_: uuid.UUID, error: Exception) -> None:
    orden = _bloquear(db, id_)
    if orden is None:
        return
    # Solo el tipo de error: el texto del proveedor podría traer datos de la cuenta.
    orden.ultimo_error = str(getattr(error, "codigo", None) or type(error).__name__)[:80]
    datos = {"referencia": orden.referencia, "intentos": orden.intentos, "error": orden.ultimo_error}
    log.warning("orden_dinero_sin_respuesta", **datos)
    if orden.intentos == INTENTOS_PARA_AVISAR:
        auditoria.registrar(db, "orden_dinero.sin_salir", "orden_dinero", orden.referencia, None, datos)


# ---- Preguntar cómo terminó -------------------------------------------------------------------------------------


def preguntar(db: Session) -> int:
    """Transferencias que el banco recibió y de las que no ha avisado. La respuesta entra por el mismo camino que el
    aviso, así que da igual cuál llegue primero. Hace su propio commit, uno por orden."""
    from app.modulos.dinero_entrega import avisos

    ahora = reloj.ahora()
    esperando = db.scalars(
        select(OrdenDinero)
        .join(Desembolso, Desembolso.id == OrdenDinero.desembolso_id)
        .where(
            OrdenDinero.tipo == TipoOrden.TRANSFERENCIA,
            OrdenDinero.estado == EstadoOrden.ENVIADA,
            (OrdenDinero.proximo_intento_en.is_(None)) | (OrdenDinero.proximo_intento_en <= ahora),
            Desembolso.banco_dijo_valor.is_(None),  # esas ya las mira una persona
        )
        .order_by(OrdenDinero.enviada_en)
        .limit(_POR_VUELTA)
    ).all()
    ordenes = [(o.referencia, o.referencia_externa) for o in esperando]
    for o in esperando:
        o.proximo_intento_en = ahora + ESPERA_DEL_AVISO
    db.commit()  # no se le habla a nadie por red con una transacción abierta
    hechas = 0
    for referencia, externa in ordenes:
        try:
            dice = banco().consultar_transferencia(referencia, externa)
            if dice.resultado not in ("pagada", "devuelta"):
                continue
            datos = {
                "referencia": referencia,
                "resultado": dice.resultado,
                "valor": dice.valor,
                "motivo": dice.motivo,
                "origen": "consulta",
            }
            aviso = Aviso(f"CONSULTA-{referencia}-{dice.resultado}", "transferencia", datos)
            hechas += not avisos.aplicar(db, "banco", aviso)["duplicado"]
        except Exception as error:
            db.rollback()
            log.warning("consulta_de_transferencia_fallida", referencia=referencia, error=type(error).__name__)
    return hechas + _preguntar_devoluciones(db, ahora)


def _preguntar_devoluciones(db: Session, ahora: datetime) -> int:
    """Las que recibió una pasarela que no avisa cómo terminan."""
    from app.modulos.dinero_entrega import avisos

    mudas = [n for n in pasarela.PROVEEDORES if hasattr(pasarela.de(n), "consultar_devolucion")]
    esperando = db.execute(
        select(OrdenDinero, Pago)
        .join(DestinatarioDevolucion, DestinatarioDevolucion.id == OrdenDinero.destinatario_id)
        .join(Pago, Pago.id == DestinatarioDevolucion.pago_id)
        .where(
            OrdenDinero.tipo == TipoOrden.DEVOLUCION,
            OrdenDinero.estado == EstadoOrden.ENVIADA,
            OrdenDinero.proximo_intento_en <= ahora,
            Pago.pasarela.in_(mudas),
        )
        .order_by(OrdenDinero.enviada_en)
        .limit(_POR_VUELTA)
    ).all()
    ordenes = [(p.pasarela, o.referencia_externa or "", _devolucion(o, p)) for o, p in esperando]
    for o, _ in esperando:
        o.proximo_intento_en = ahora + ESPERA_DEL_AVISO
    db.commit()
    hechas = 0
    for quien, suya, orden in ordenes:
        try:
            dice = pasarela.de(quien).consultar_devolucion(orden, suya)
            if dice not in ("hecha", "fallida"):
                continue
            datos = {"referencia": orden.referencia, "resultado": dice, "origen": "consulta"}
            aviso = Aviso(f"CONSULTA-{orden.referencia}-{dice}", "devolucion", datos)
            hechas += not avisos.aplicar(db, "pasarela", aviso)["duplicado"]
        except Exception as error:
            db.rollback()
            log.warning("consulta_de_devolucion_fallida", referencia=orden.referencia, error=type(error).__name__)
    return hechas


# ---- Cómo terminó -----------------------------------------------------------------------------------------------


def cerrar_por_transferir(db: Session, referencia: str, bien: bool, motivo: str | None = None) -> None:
    """La transferencia que hizo una persona desde el banco salió, o no se pudo hacer. Único camino para cerrar una
    orden «por transferir». No hace commit: quien la llama guarda en la misma transacción su comprobante."""
    from app.core import proveedores
    from app.modulos.dinero_entrega import devoluciones

    # Solo se mira: los candados los toma `aplicar_aviso` en su orden, y repetir el aviso no hace nada.
    orden = db.scalar(select(OrdenDinero).where(OrdenDinero.referencia == referencia))
    if orden is None:
        raise NoEncontrado("No encontramos esa orden.", "ORDEN_NO_ENCONTRADA")
    if orden.estado != EstadoOrden.POR_TRANSFERIR:
        raise Conflicto("ORDEN_YA_CERRADA", "Esta orden ya se cerró.", detalles={"estado": orden.estado})
    if orden.transferencia_id is None:
        aviso = {"referencia": referencia, "resultado": "hecha" if bien else "fallida", "motivo": motivo}
        devoluciones.aplicar_aviso(db, aviso)
        return
    proveedores.obtener("transferencias").devuelta(db, orden.transferencia_id, bien)
    resultado(db, referencia, bien)


def resultado(db: Session, referencia: str | None, bien: bool) -> None:
    orden = db.scalar(
        select(OrdenDinero)
        .where(OrdenDinero.referencia == referencia)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if orden is not None and orden.estado not in (EstadoOrden.CONFIRMADA, EstadoOrden.FALLIDA):
        _cambiar(db, orden, EstadoOrden.CONFIRMADA if bien else EstadoOrden.FALLIDA)


def _cambiar(db: Session, orden: OrdenDinero, hacia: EstadoOrden) -> None:
    desde = orden.estado
    MAQUINA_ORDEN.validar(desde, hacia)
    orden.estado = hacia
    datos = {"desde": desde, "hacia": str(hacia), "valor": orden.valor, "tipo": orden.tipo}
    auditoria.registrar(db, f"orden_dinero.{hacia}", "orden_dinero", orden.referencia, None, datos)
    db.flush()


# ---- Lo que ve Finanzas -----------------------------------------------------------------------------------------


def sin_salir(db: Session) -> int:
    """Las que llevan varios intentos sin que el proveedor conteste."""
    q = select(func.count()).select_from(OrdenDinero)
    return (
        db.scalar(q.where(OrdenDinero.estado == EstadoOrden.POR_ENVIAR, OrdenDinero.intentos >= INTENTOS_PARA_AVISAR))
        or 0
    )


def bloque(db: Session, referencia: str | None) -> dict[str, Any] | None:
    orden = db.scalar(select(OrdenDinero).where(OrdenDinero.referencia == referencia)) if referencia else None
    if orden is None:
        return None
    return {
        "referencia": orden.referencia,
        "estado": orden.estado,
        "intentos": orden.intentos,
        "enviada_en": iso(orden.enviada_en),
        "sin_salir": orden.estado == EstadoOrden.POR_ENVIAR and orden.intentos >= INTENTOS_PARA_AVISAR,
    }
