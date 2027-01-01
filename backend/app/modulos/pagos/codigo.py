"""Medios que se aprueban con un código: la pasarela lo manda por mensaje de texto y la persona lo escribe en Clover.

    espera(pago) -> bool                 falta ese código
    revisar(db, pago, codigo)            se lo entrega a la pasarela; lanza si no sirve
    pedir_otro(db, pago)                 la pasarela manda otro
    dejar(db, pago) -> bool              cerró la pantalla sin escribirlo: ese pago se da por terminado

Sin el código nadie puede cobrar, así que un pago que lo espera se puede dejar y empezar otro con cualquier medio. No
si ya se entregó y no se supo qué pasó: ahí se espera la respuesta. El código no se guarda ni se escribe en los
registros, y la llave con que la pasarela lo recibe nunca sale del servidor.
"""

import base64
from typing import Any

import structlog
from sqlalchemy.orm import Session

from app.core.cifrado import Cifrado, NoAbre, cifrar, descifrar, leer_llavero
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover
from app.modulos.pagos import servicio
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.pagos.pasarela import CON_CODIGO

log = structlog.get_logger("clover.pagos")

_ENTREGADO = "codigo_entregado"  # en_duda: no se supo si la pasarela lo recibió | recibido
_LLAVE = "codigo_llave"


def _sin_resolver(pago: Pago | None) -> bool:
    return (
        pago is not None
        and pago.estado == EstadoPago.PENDIENTE
        and pago.medio in CON_CODIGO
        and servicio.es_adentro(pago)
    )


def espera(pago: Pago | None) -> bool:
    return _sin_resolver(pago) and (pago.detalle or {}).get(_ENTREGADO) != "recibido"  # type: ignore[union-attr]


def _anotar(db: Session, referencia: str, **cambios: Any) -> None:
    """Con None se borra el dato. Si el pago ya se resolvió no hay nada que anotar."""
    fila = servicio.bloquear(db, referencia)
    if fila is not None and fila.estado == EstadoPago.PENDIENTE:
        fila.detalle = {k: v for k, v in {**(fila.detalle or {}), **cambios}.items() if v is not None}
    db.commit()


def _llavero() -> dict[str, bytes]:
    return leer_llavero(obtener_settings().boveda_claves.get_secret_value())


def _guardada(llave: str, referencia: str) -> list[str]:
    c = cifrar(_llavero(), llave, referencia)
    return [c.clave_id, base64.b64encode(c.nonce).decode(), base64.b64encode(c.datos).decode()]


def _llave_de(pago: Pago) -> str | None:
    """La que dio la pasarela al mandar el último código. None: sirve la del cobro."""
    partes = (pago.detalle or {}).get(_LLAVE)
    if not partes:
        return None
    try:
        sellado = Cifrado(partes[0], base64.b64decode(partes[1]), base64.b64decode(partes[2]))
        return descifrar(_llavero(), sellado, pago.referencia)
    except NoAbre:
        return None


def _exigir(pago: Pago | None) -> Pago:
    if not espera(pago):
        raise Conflicto("PAGO_SIN_CODIGO", "Ese pago ya no espera un código.")
    assert pago is not None
    return pago


def _no_responde(referencia: str, e: Exception) -> ErrorClover:
    # Solo el tipo de error: el texto del proveedor podría traer datos de la persona.
    log.warning("codigo_sin_respuesta", referencia=referencia, error=type(e).__name__)
    return ErrorClover("PASARELA_NO_RESPONDE", "La pasarela no responde. Intenta de nuevo en un momento.", 503)


def revisar(db: Session, pago: Pago | None, codigo: str) -> None:
    """Si vuelve sin lanzar, la pasarela lo recibió: cómo quedó el pago lo dice ella (`servicio.preguntar_ya`)."""
    pago = _exigir(pago)
    referencia, suya, quien, llave = pago.referencia, pago.referencia_pasarela, pago.pasarela, _llave_de(pago)
    _anotar(db, referencia, **{_ENTREGADO: "en_duda"})
    try:
        dice = servicio.de(quien).revisar_codigo(referencia, suya, codigo, llave)
    except Exception as e:
        raise _no_responde(referencia, e) from e
    _anotar(db, referencia, **{_ENTREGADO: "recibido" if dice.recibido else None})
    if dice.recibido:
        servicio.olvidar_consulta(referencia)
        return
    if dice.agotado or dice.quedan == 0:
        raise Conflicto("CODIGO_AGOTADO", "Ese código ya no sirve. Pide otro.")
    if dice.quedan is None:
        mensaje = "Ese no es. Míralo otra vez en el mensaje."
    elif dice.quedan == 1:
        mensaje = "Ese no es. Te queda 1 intento."
    else:
        mensaje = f"Ese no es. Te quedan {dice.quedan} intentos."
    raise ErrorClover("CODIGO_DEL_PAGO", mensaje, 422, detalles={"quedan": dice.quedan})


def pedir_otro(db: Session, pago: Pago | None) -> None:
    pago = _exigir(pago)
    referencia, suya, quien, llave = pago.referencia, pago.referencia_pasarela, pago.pasarela, _llave_de(pago)
    db.commit()  # no se le habla a nadie por red con una transacción abierta
    try:
        nueva = servicio.de(quien).otro_codigo(referencia, suya, llave)
    except Exception as e:
        raise _no_responde(referencia, e) from e
    if nueva is None:
        raise Conflicto(
            "SIN_MAS_CODIGOS", "Ya no podemos enviarte más códigos para este pago. Cierra y elige otra vez cómo pagar."
        )
    _anotar(db, referencia, **{_LLAVE: _guardada(nueva, referencia)})


def dejar(db: Session, pago: Pago | None) -> bool:
    if not _sin_resolver(pago):
        return False
    assert pago is not None
    fila = servicio.bloquear(db, pago.referencia)
    if not _sin_resolver(fila) or (fila.detalle or {}).get(_ENTREGADO):  # type: ignore[union-attr]
        db.commit()
        return False
    assert fila is not None
    fila.detalle = {k: v for k, v in {**(fila.detalle or {}), "dejado": True}.items() if k != _LLAVE}
    db.flush()
    servicio.aplicar_resultado(
        db,
        {
            "evento_id": f"DEJADO-{fila.referencia}",
            "referencia": fila.referencia,
            "resultado": "rechazado",
            "motivo": "No escribió el código.",
            "origen": "persona",
        },
    )
    return True
