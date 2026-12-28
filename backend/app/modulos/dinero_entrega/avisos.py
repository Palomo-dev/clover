"""Avisos firmados del banco y de la pasarela (servidor a servidor). Idempotentes.

procesar(db, origen, cuerpo, firma) -> dict
    origen «banco»:    {evento_id, tipo: "transferencia", referencia: "TR-…", resultado: "pagada"|"devuelta", motivo?}
    origen «pasarela»: {evento_id, tipo: "devolucion", referencia: "DV-…", resultado: "hecha"|"fallida", motivo?}
                       {evento_id, tipo: "contracargo", referencia_contracargo, pago_referencia, monto, motivo, numero?}
                       {evento_id, tipo: "contracargo_resuelto", referencia_contracargo, resultado: "ganado"|"perdido"}
Firma HMAC-SHA256 del cuerpo (cabecera X-Firma). El mismo `evento_id` solo produce efectos una vez; además cada
efecto se protege por estado y por la clave única del asiento.
"""

from collections.abc import Mapping
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.externos import IGNORADO, Aviso, AvisoIlegible, FirmaInvalida, leer_firmado
from app.modulos.auditoria import servicio as auditoria
from app.modulos.dinero_entrega import contracargos, desembolsos, devoluciones
from app.modulos.dinero_entrega.modelos import AvisoExterno
from app.modulos.pagos.pasarela import pasarela

TIPOS = {
    "banco": {"transferencia"},
    "pasarela": {"devolucion", "contracargo", "contracargo_resuelto"},
}


def _secreto(origen: str) -> str:
    """En ensayo el banco simulado firma con el mismo secreto de la pasarela (ver INTEGRAR.md: secreto propio)."""
    s = obtener_settings()
    return str(getattr(s, "banco_secreto", None) or s.pasarela_secreto) if origen == "banco" else s.pasarela_secreto


def _del_banco(cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
    datos = leer_firmado(cuerpo, cabeceras.get("x-firma"), _secreto("banco"))
    return Aviso(datos["evento_id"], str(datos.get("tipo") or ""), datos)


def procesar(db: Session, origen: str, cuerpo: bytes, firma: str | Mapping[str, str] | None) -> dict[str, Any]:
    """`firma`: la del simulado, o las cabeceras del aviso: cada proveedor firma a su manera."""
    cabeceras = {"x-firma": firma or ""} if firma is None or isinstance(firma, str) else firma
    try:
        aviso = pasarela().leer_aviso(cuerpo, cabeceras) if origen == "pasarela" else _del_banco(cuerpo, cabeceras)
    except FirmaInvalida as e:
        raise ErrorClover("FIRMA_INVALIDA", "El aviso no viene firmado por el banco o la pasarela.", 401) from e
    except AvisoIlegible as e:
        raise ErrorClover("AVISO_INVALIDO", "El aviso está incompleto.", 400) from e
    if aviso.tipo == IGNORADO:
        return {"evento_id": aviso.evento_id, "duplicado": False, "efecto": IGNORADO}
    return aplicar(db, origen, aviso)


def aplicar(db: Session, origen: str, recibido: Aviso) -> dict[str, Any]:
    """Un aviso que ya se comprobó y se tradujo. Hace commit."""
    evento_id, tipo, aviso = recibido.evento_id, recibido.tipo, recibido.datos
    if tipo not in TIPOS.get(origen, set()):
        raise ErrorClover(
            "AVISO_INVALIDO", "Tipo de aviso desconocido.", 400, detalles={"tipos": sorted(TIPOS.get(origen, set()))}
        )
    previo = db.scalar(select(AvisoExterno).where(AvisoExterno.origen == origen, AvisoExterno.evento_id == evento_id))
    if previo is not None:
        return {"evento_id": evento_id, "duplicado": True, "efecto": previo.efecto}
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
