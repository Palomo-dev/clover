"""Adaptador de notificaciones (correo y SMS).

Solo existe el simulado: escribe en la tabla `buzon_simulado` y no envía nada. En producción no hay
proveedor configurado todavía, así que enviar falla con un error claro (nunca en silencio).
"""

from typing import Protocol

from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import MensajeSimulado


class Notificador(Protocol):
    def enviar(self, db: Session, canal: str, destino: str, asunto: str, cuerpo: str) -> None: ...


class NotificadorSimulado:
    def enviar(self, db: Session, canal: str, destino: str, asunto: str, cuerpo: str) -> None:
        db.add(MensajeSimulado(canal=canal, destino=destino, asunto=asunto, cuerpo=cuerpo))


class NotificadorSinProveedor:
    def enviar(self, db: Session, canal: str, destino: str, asunto: str, cuerpo: str) -> None:
        raise ErrorClover(
            "NOTIFICADOR_NO_CONFIGURADO",
            "Todavía no hay proveedor de correo ni de SMS para producción.",
            503,
        )


def notificador() -> Notificador:
    if obtener_settings().permite_herramientas_de_ensayo:
        return NotificadorSimulado()
    return NotificadorSinProveedor()
