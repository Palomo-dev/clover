"""Por dónde salen los avisos al teléfono: notificación (push) y SMS. Los que mandan de verdad, en `proveedores.py`.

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
from app.modulos.avisos import navegador
from app.modulos.avisos.errores import ErrorCanal as ErrorCanal
from app.modulos.avisos.proveedores import PushExpo, SmsInfobip, SmsTwilio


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

    # Opcional, `confirmar(clave)`: para los códigos. Lanza `ErrorCanal` si lo rechazaron después de recibirlo.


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
PUSH: dict[str, Callable[[], ProveedorPush]] = {"simulado": PushSimulado, "expo": PushExpo}
SMS: dict[str, Callable[[], ProveedorSms]] = {
    "simulado": SmsSimulado,
    "twilio": SmsTwilio,
    "infobip": SmsInfobip,
}

_push: list[ProveedorPush] = []
_sms: list[ProveedorSms] = []


def registrar_push(proveedor: ProveedorPush | None) -> None:
    _push[:] = [proveedor] if proveedor is not None else []


def registrar_sms(proveedor: ProveedorSms | None) -> None:
    _sms[:] = [proveedor] if proveedor is not None else []


def push(plataforma: str = "") -> ProveedorPush | None:
    if _push:
        return _push[0]
    if plataforma == "web" and navegador.llave_publica():
        return navegador.PushNavegador()
    return elegir(obtener_settings().push, PUSH, lambda: None)


def sms() -> ProveedorSms | None:
    if _sms:
        return _sms[0]
    return elegir(obtener_settings().sms, SMS, lambda: None)
