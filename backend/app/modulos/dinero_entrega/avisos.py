"""Avisos firmados del banco y de la pasarela (servidor a servidor). Idempotentes.

procesar(db, origen, cuerpo, firma) -> dict      lo que llega por la red: comprueba la firma y lo traduce el proveedor
aplicar(db, origen, aviso, quien) -> dict        el efecto, llegue por un aviso o porque se le preguntó

origen «banco»: transferencia. Origen «pasarela»: devolucion, contracargo, contracargo_resuelto. Los datos de cada uno
están en `Banco.leer_aviso` (proveedores.py) y `Pasarela.leer_aviso` (pagos/pasarela.py). El mismo `evento_id` solo
produce efectos una vez; además cada efecto se protege por estado y por la clave única del asiento.
"""

from collections.abc import Mapping
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover
from app.core.externos import IGNORADO, Aviso, AvisoIlegible, FirmaInvalida
from app.modulos.auditoria import servicio as auditoria
from app.modulos.dinero_entrega import contracargos, desembolsos, devoluciones
from app.modulos.dinero_entrega.modelos import AvisoExterno, DestinatarioDevolucion
from app.modulos.dinero_entrega.proveedores import banco
from app.modulos.pagos import pasarela
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import Pago

TIPOS = {
    "banco": {"transferencia"},
    "pasarela": {"devolucion", "contracargo", "contracargo_resuelto"},
}


def procesar(db: Session, origen: str, cuerpo: bytes, firma: str | Mapping[str, str] | None) -> dict[str, Any]:
    """`firma`: la del simulado, o las cabeceras del aviso: cada proveedor firma a su manera."""
    cabeceras = {"x-firma": firma or ""} if firma is None or isinstance(firma, str) else firma
    try:
        if origen == "pasarela":
            que_pasarela, aviso = pasarela.leer_aviso(cuerpo, cabeceras)
            quien = que_pasarela.nombre
        else:
            quien, aviso = None, banco().leer_aviso(cuerpo, cabeceras)
    except FirmaInvalida as e:
        raise ErrorClover("FIRMA_INVALIDA", "El aviso no viene firmado por el banco o la pasarela.", 401) from e
    except AvisoIlegible as e:
        raise ErrorClover("AVISO_INVALIDO", "El aviso está incompleto.", 400) from e
    if aviso.tipo == IGNORADO:
        return {"evento_id": aviso.evento_id, "duplicado": False, "efecto": IGNORADO}
    return aplicar(db, origen, aviso, quien)


def aplicar(db: Session, origen: str, recibido: Aviso, quien: str | None = None) -> dict[str, Any]:
    """Un aviso que ya se comprobó y se tradujo. `quien`: la pasarela que lo firmó. Hace commit."""
    evento_id, tipo, aviso = recibido.evento_id, recibido.tipo, recibido.datos
    if tipo not in TIPOS.get(origen, set()):
        raise ErrorClover(
            "AVISO_INVALIDO", "Tipo de aviso desconocido.", 400, detalles={"tipos": sorted(TIPOS.get(origen, set()))}
        )
    previo = db.scalar(select(AvisoExterno).where(AvisoExterno.origen == origen, AvisoExterno.evento_id == evento_id))
    if previo is not None:
        return {"evento_id": evento_id, "duplicado": True, "efecto": previo.efecto}
    if quien is not None:
        aviso = {**aviso, "pasarela": quien}
        pago = _pago_del_aviso(db, tipo, aviso)
        if pago is not None:
            pagos.exigir_su_pasarela(db, pago, quien, evento_id)
    referencia = str(aviso.get("referencia") or aviso.get("referencia_contracargo") or "")[:64]
    registro = AvisoExterno(origen=origen, evento_id=evento_id[:64], tipo=tipo, referencia=referencia, cuerpo=aviso)
    db.add(registro)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()  # otra copia del mismo aviso entró al tiempo y ganó
        previo = db.scalar(
            select(AvisoExterno).where(AvisoExterno.origen == origen, AvisoExterno.evento_id == evento_id)
        )
        return {"evento_id": evento_id, "duplicado": True, "efecto": previo.efecto if previo else None}
    if tipo == "transferencia":
        efecto = desembolsos.aplicar_aviso_banco(db, aviso)
    elif tipo == "devolucion":
        efecto = devoluciones.aplicar_aviso(db, aviso)
    elif tipo == "contracargo":
        efecto = contracargos.recibir(db, aviso)
    else:
        efecto = contracargos.resolver(db, aviso)
    registro.efecto = efecto
    auditoria.registrar(
        db, f"aviso.{origen}", "aviso", evento_id, None, {"tipo": tipo, "referencia": referencia, "efecto": efecto}
    )
    db.commit()
    return {"evento_id": evento_id, "duplicado": False, "efecto": efecto}


def _pago_del_aviso(db: Session, tipo: str, aviso: dict[str, Any]) -> Pago | None:
    """El pago del que habla. Un contracargo resuelto se busca con su pasarela (ver `contracargos.resolver`)."""
    if tipo == "devolucion":
        suyo = select(DestinatarioDevolucion.pago_id).where(
            DestinatarioDevolucion.referencia_pasarela == str(aviso.get("referencia") or "")
        )
        return db.scalar(select(Pago).where(Pago.id.in_(suyo)))
    if tipo == "contracargo":
        return db.scalar(select(Pago).where(Pago.referencia == str(aviso.get("pago_referencia") or "")))
    return None
