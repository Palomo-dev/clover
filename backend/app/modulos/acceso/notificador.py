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
    """`CLOVER_NOTIFICADOR=correo` → correo real (Amazon SES, con política del piloto); si no, buzón simulado fuera de
    producción y error claro en producción."""
    s = obtener_settings()
    if s.notificador == "correo":
        from app.modulos.acceso.notificador_correo import notificador_correo

        return notificador_correo()
    if s.permite_herramientas_de_ensayo:
        return NotificadorSimulado()
    return NotificadorSinProveedor()
