"""Bóveda del número completo de la cuenta bancaria. Es el único módulo que lo cifra y el único que lo abre.

    guardar(db, rifador_id, numero) -> ref          la referencia va en `cuentas_bancarias.boveda_ref`
    abrir(db, cuenta, para) -> numero               SOLO para el envío al banco; cada lectura queda en la bitácora
    tiene_numero(ref) -> bool                       las `BOV-SIM-` son de cuando el número se descartaba
    rotar(db) -> int                                vuelve a cifrar con la clave nueva (scripts/rotar_boveda.py)

Las claves vienen de `CLOVER_BOVEDA_CLAVES` (`nueva,vieja`, en base64): la primera cifra y todas abren. El número nunca
va en una respuesta, un registro, un error ni la bitácora.
"""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.cifrado import Cifrado, NoAbre, cifrar, descifrar, leer_llavero
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover
from app.core.seguridad import codigo_alfanumerico
from app.modulos.auditoria import servicio as auditoria
from app.modulos.rifadores.modelos import CuentaBancaria, CuentaEnBoveda

SIN_NUMERO = "sin_numero"  # motivo con el que quedan devueltas las `BOV-SIM-`
_DE_ANTES = "BOV-SIM-"
_POR_VUELTA = 200


def _llavero() -> dict[str, bytes]:
    return leer_llavero(obtener_settings().boveda_claves.get_secret_value())


def _ligado_a(ref: str, rifador_id: uuid.UUID) -> str:
    return f"{ref}:{rifador_id}"


def tiene_numero(ref: str) -> bool:
    return not ref.startswith(_DE_ANTES)


def cuantas_sin_numero(db: Session) -> int:
    """Cuentas de antes de la bóveda: hay que registrarlas otra vez."""
    de_antes = CuentaBancaria.boveda_ref.startswith(_DE_ANTES, autoescape=True)
    return db.scalar(select(func.count()).select_from(CuentaBancaria).where(CuentaBancaria.activa, de_antes)) or 0


def exigir_numero(cuenta: CuentaBancaria) -> None:
    if not tiene_numero(cuenta.boveda_ref):
        raise Conflicto(
            "CUENTA_SIN_NUMERO",
            "De esta cuenta no tenemos el número completo. Pídele al rifador que la registre otra vez.",
        )


def guardar(db: Session, rifador_id: uuid.UUID, numero: str) -> str:
    ref = f"BOV-{codigo_alfanumerico(24)}"
    c = cifrar(_llavero(), numero, _ligado_a(ref, rifador_id))
    db.add(
        CuentaEnBoveda(
            ref=ref,
            rifador_id=rifador_id,
            clave_id=c.clave_id,
            nonce=c.nonce,
            cifrado=c.datos,
            creada_en=reloj.ahora(),
        )
    )
    db.flush()
    return ref


def _descifrar(fila: CuentaEnBoveda) -> str:
    guardado = Cifrado(fila.clave_id, fila.nonce, fila.cifrado)
    return descifrar(_llavero(), guardado, _ligado_a(fila.ref, fila.rifador_id))


def abrir(db: Session, cuenta: CuentaBancaria, para: str) -> str:
    """El número completo. `para` dice para qué orden. Quien llama hace el commit antes de usarlo, para que la lectura
    quede anotada aunque el envío falle."""
    fila = db.get(CuentaEnBoveda, cuenta.boveda_ref)
    try:
        if fila is None or fila.rifador_id != cuenta.rifador_id:
            raise NoAbre
        numero = _descifrar(fila)
    except NoAbre:
        raise ErrorClover("BOVEDA_NO_ABRE", "No pudimos abrir la bóveda de cuentas. Avísale a soporte.", 503) from None
    auditoria.registrar(
        db, "boveda.cuenta_leida", "cuenta_bancaria", cuenta.id, None, {"para": para, "clave": fila.clave_id}
    )
    return numero


def pendientes_de_rotar(db: Session) -> int:
    actual = next(iter(_llavero()))
    return db.scalar(select(func.count()).select_from(CuentaEnBoveda).where(CuentaEnBoveda.clave_id != actual)) or 0


def rotar(db: Session) -> int:
    """Pasa a la primera clave lo que esté con otra. Va por partes, cada una con su commit: si se corta, se repite."""
    llavero = _llavero()
    actual = next(iter(llavero))
    hechas = 0
    while True:
        filas = db.scalars(
            select(CuentaEnBoveda)
            .where(CuentaEnBoveda.clave_id != actual)
            .order_by(CuentaEnBoveda.ref)
            .limit(_POR_VUELTA)
            .with_for_update()
        ).all()
        if not filas:
            db.commit()
            return hechas
        for fila in filas:
            try:
                numero = _descifrar(fila)
            except NoAbre:
                db.rollback()
                raise ErrorClover(
                    "BOVEDA_NO_ABRE", "Falta en CLOVER_BOVEDA_CLAVES una clave que todavía se usa.", 503
                ) from None
            c = cifrar(llavero, numero, _ligado_a(fila.ref, fila.rifador_id))
            fila.clave_id, fila.nonce, fila.cifrado, fila.rotada_en = c.clave_id, c.nonce, c.datos, reloj.ahora()
        auditoria.registrar(db, "boveda.clave_cambiada", "boveda", actual, None, {"cuentas": len(filas)})
        db.commit()
        hechas += len(filas)
