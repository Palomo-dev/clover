"""Por dónde salen los avisos al teléfono: notificación (push) y SMS. Todavía no hay proveedor de ninguno.

    registrar_push(proveedor) / registrar_sms(proveedor)   # al elegirlos, en `Modulo.al_iniciar` de quien los traiga
    push() / sms()                                          # el registrado; si no hay, el simulado; en producción, None

El simulado deja el mensaje en `buzon_simulado` (canales «push» y «sms»), como el correo. Sin proveedor en producción,
el envío queda «omitido» con motivo `sin_proveedor`: el aviso igual está en la app.
"""

from typing import Any, Protocol

from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.modulos.acceso.modelos import MensajeSimulado


class ErrorCanal(Exception):
    """No salió. `destino_invalido`: el teléfono ya no existe para el proveedor (se borra). Sin datos personales."""

    def __init__(self, motivo: str, reintentable: bool = True, destino_invalido: bool = False) -> None:
        super().__init__(motivo)
        self.motivo = motivo
        self.reintentable = reintentable and not destino_invalido
        self.destino_invalido = destino_invalido


class ProveedorPush(Protocol):
    def enviar(
        self, db: Session, token: str, plataforma: str, titulo: str, cuerpo: str, datos: dict[str, Any], clave: str
    ) -> str:
        """Devuelve el id del proveedor. `clave` identifica el envío: repetirla no debe avisar dos veces."""


class ProveedorSms(Protocol):
    def enviar(self, db: Session, celular: str, texto: str, clave: str) -> str: ...


class PushSimulado:
    def enviar(
        self, db: Session, token: str, plataforma: str, titulo: str, cuerpo: str, datos: dict[str, Any], clave: str
    ) -> str:
        db.add(MensajeSimulado(canal="push", destino=token[:254], asunto=titulo[:160], cuerpo=cuerpo))
        return f"simulado-{clave}"


class SmsSimulado:
    def enviar(self, db: Session, celular: str, texto: str, clave: str) -> str:
        db.add(MensajeSimulado(canal="sms", destino=celular, asunto="", cuerpo=texto))
        return f"simulado-{clave}"


_push: list[ProveedorPush] = []
_sms: list[ProveedorSms] = []


def registrar_push(proveedor: ProveedorPush | None) -> None:
    _push[:] = [proveedor] if proveedor is not None else []


def registrar_sms(proveedor: ProveedorSms | None) -> None:
    _sms[:] = [proveedor] if proveedor is not None else []


def push() -> ProveedorPush | None:
    if _push:
        return _push[0]
    return PushSimulado() if obtener_settings().permite_herramientas_de_ensayo else None


def sms() -> ProveedorSms | None:
    if _sms:
        return _sms[0]
    return SmsSimulado() if obtener_settings().permite_herramientas_de_ensayo else None
