"""Contrato público de `soporte_control` para el núcleo y los demás módulos.

Nadie importa este archivo desde otro módulo de extensión (docs/backend-modulos.md §7): se habla por eventos o
por el proveedor `bloqueos_cuenta` (interfaz del núcleo en `app/core/proveedores.py`; el núcleo lo consulta en
`acceso.servicio` al ingresar y en cada sesión). El núcleo sí puede llamarlo.

    BloqueosCuenta().cuenta_bloqueada(db, usuario_id) -> bool       # proveedor «bloqueos_cuenta»
    exigir_cuenta_activa(db, usuario_id)                             # 403 CUENTA_BLOQUEADA_POR_REVISION
    exportar_bitacora_pdf(db, filtros, actor) -> (bytes, filas)      # para POST /admin/bitacora/exportaciones (pdf)

Eventos que escucha:  pago.estado_cambiado (regla de pagos rechazados), mensaje.contacto_bloqueado (social_mensajes).
Eventos que publica:  reclamo.abierto, cuenta.bloqueada, cuenta.desbloqueada, alerta.decidida.
"""

import uuid

from sqlalchemy.orm import Session

from app.modulos.acceso import servicio as acceso
from app.modulos.soporte_control import alertas
from app.modulos.soporte_control.exportar import exportar_bitacora_pdf

__all__ = ["BloqueosCuenta", "exigir_cuenta_activa", "exportar_bitacora_pdf"]


class BloqueosCuenta:
    """Implementación del proveedor «bloqueos_cuenta» (sustituto del núcleo: nadie bloqueado)."""

    def cuenta_bloqueada(self, db: Session, usuario_id: uuid.UUID) -> bool:
        return alertas.cuenta_bloqueada(db, usuario_id)


def exigir_cuenta_activa(db: Session, usuario_id: uuid.UUID) -> None:
    """Mismo error que da el núcleo (`acceso.servicio.error_cuenta_bloqueada`)."""
    if alertas.cuenta_bloqueada(db, usuario_id):
        raise acceso.error_cuenta_bloqueada()
