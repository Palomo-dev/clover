"""Por dónde salen los avisos al teléfono: notificación (push) y SMS. Todavía no hay proveedor de ninguno.

    push() / sms()                                          # el de `CLOVER_PUSH` y `CLOVER_SMS`; en producción, los
                                                            # simulados no valen: None
    registrar_push(proveedor) / registrar_sms(proveedor)   # pone uno ya armado por encima de la configuración

El simulado deja el mensaje en `buzon_simulado` (canales «push» y «sms»), como el correo. Sin proveedor en producción,
el envío queda «omitido» con motivo `sin_proveedor`: el aviso igual está en la app.
"""

from collections.abc import Callable
from typing import Any, Protocol

from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.externos import elegir
from app.modulos.acceso.modelos import MensajeSimulado


class ErrorCanal(Exception):
    """No salió. `destino_invalido`: el teléfono ya no existe para el proveedor (se borra). Sin datos personales."""

    def __init__(self, motivo: str, reintentable: bool = True, destino_invalido: bool = False) -> None:
        super().__init__(motivo)
        self.motivo = motivo
        self.reintentable = reintentable and not destino_invalido
        self.destino_invalido = destino_invalido


class ProveedorPush(Protocol):
    """Lanza `ErrorCanal`; cualquier otra falla cuenta como que no contestó y se reintenta."""

    nombre: str
    real: bool  # False: no le llega a nadie

    def enviar(
        self, db: Session, token: str, plataforma: str, titulo: str, cuerpo: str, datos: dict[str, Any], clave: str
    ) -> str:
        """Devuelve el id del proveedor. `clave` identifica el envío: repetirla no debe avisar dos veces."""


class ProveedorSms(Protocol):
    nombre: str
    real: bool

    def enviar(self, db: Session, celular: str, texto: str, clave: str) -> str: ...


class PushSimulado:
    nombre = "simulado"
    real = False

    def enviar(
        self, db: Session, token: str, plataforma: str, titulo: str, cuerpo: str, datos: dict[str, Any], clave: str
    ) -> str:
        db.add(MensajeSimulado(canal="push", destino=token[:254], asunto=titulo[:160], cuerpo=cuerpo))
        return f"simulado-{clave}"


class SmsSimulado:
    nombre = "simulado"
    real = False

    def enviar(self, db: Session, celular: str, texto: str, clave: str) -> str:
        db.add(MensajeSimulado(canal="sms", destino=celular, asunto="", cuerpo=texto))
        return f"simulado-{clave}"


# Agregar uno: su clase aquí. Las pruebas de `tests/proveedores/test_canales.py` dicen qué debe cumplir.
PUSH: dict[str, Callable[[], ProveedorPush]] = {"simulado": PushSimulado}
SMS: dict[str, Callable[[], ProveedorSms]] = {"simulado": SmsSimulado}

_push: list[ProveedorPush] = []
_sms: list[ProveedorSms] = []


def registrar_push(proveedor: ProveedorPush | None) -> None:
    _push[:] = [proveedor] if proveedor is not None else []


def registrar_sms(proveedor: ProveedorSms | None) -> None:
    _sms[:] = [proveedor] if proveedor is not None else []


def push() -> ProveedorPush | None:
    if _push:
        return _push[0]
    return elegir(obtener_settings().push, PUSH, lambda: None)


def sms() -> ProveedorSms | None:
    if _sms:
        return _sms[0]
    return elegir(obtener_settings().sms, SMS, lambda: None)
