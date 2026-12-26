"""Contrato público de `soporte_control` para el núcleo y los demás módulos.

Nadie importa este archivo desde otro módulo de extensión (docs/backend-modulos.md §7): se habla por eventos o
por el proveedor `bloqueos_cuenta` (interfaz del núcleo en `app/core/proveedores.py`; el núcleo lo consulta en
`acceso.servicio` al ingresar y en cada sesión). El núcleo sí puede llamarlo.

    BloqueosCuenta().cuenta_bloqueada(db, usuario_id) -> bool       # proveedor «bloqueos_cuenta»
    exigir_cuenta_activa(db, usuario_id)                             # 403 CUENTA_BLOQUEADA_POR_REVISION
    exportar_bitacora(formato)(db, filtros, actor) -> (bytes, filas)  # para POST /admin/bitacora/exportaciones

    AsuntosAbiertos().de_rifa(db, rifa_id, rifador_id) -> dict       # proveedor «asuntos_abiertos» (pagos solos)
    AsuntosAbiertos().abrir_por_entrega(db, actor, …) -> "CS-…"      # incumplimiento de una entrega (A8)

Eventos que escucha:  pago.estado_cambiado (regla de pagos rechazados), mensaje.contacto_bloqueado (social_mensajes).
Eventos que publica:  reclamo.abierto, cuenta.bloqueada, cuenta.desbloqueada, alerta.decidida.
"""

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Usuario
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control import alertas, casos
from app.modulos.soporte_control.exportar import exportar_bitacora, exportar_bitacora_pdf
from app.modulos.soporte_control.modelos import EstadoAlerta, EstadoCaso, PerfilCaso, SopAlerta, SopCaso, TipoCaso

__all__ = ["AsuntosAbiertos", "BloqueosCuenta", "exigir_cuenta_activa", "exportar_bitacora", "exportar_bitacora_pdf"]


class BloqueosCuenta:
    """Implementación del proveedor «bloqueos_cuenta» (sustituto del núcleo: nadie bloqueado)."""

    def cuenta_bloqueada(self, db: Session, usuario_id: uuid.UUID) -> bool:
        return alertas.cuenta_bloqueada(db, usuario_id)


class AsuntosAbiertos:
    """Proveedor «asuntos_abiertos»: reclamos y alertas sin resolver de una rifa o de su rifador."""

    def de_rifa(self, db: Session, rifa_id: uuid.UUID, rifador_id: uuid.UUID) -> dict[str, int]:
        cerrados = [EstadoCaso.RESUELTO, EstadoCaso.CERRADO_SIN_ACCION, EstadoCaso.RETIRADO]
        reclamos = select(func.count()).where(SopCaso.rifa_id == rifa_id, SopCaso.estado.not_in(cerrados))
        alertas_ = select(func.count()).where(
            SopAlerta.estado.in_([EstadoAlerta.ABIERTA, EstadoAlerta.EN_REVISION, EstadoAlerta.ESCALADA]),
            or_(SopAlerta.rifa_id == rifa_id, SopAlerta.usuarios.contains([str(rifador_id)])),
        )
        return {"reclamos": db.scalar(reclamos) or 0, "alertas": db.scalar(alertas_) or 0}

    def abrir_por_entrega(
        self,
        db: Session,
        actor: Usuario,
        *,
        rifa_id: uuid.UUID,
        rifador_id: uuid.UUID,
        entrega: str,
        asunto: str,
        descripcion: str,
        motivo_codigo: str,
    ) -> str:
        """El caso de incumplimiento de una entrega. Quien llama tiene la entrega bloqueada: no se abren dos."""
        existente = db.scalar(
            select(SopCaso.codigo)
            .where(
                SopCaso.referencia == entrega,
                SopCaso.perfil == PerfilCaso.PANEL,
                SopCaso.tipo == TipoCaso.ENTREGA,
                SopCaso.motivo_codigo.is_not(None),
            )
            .order_by(SopCaso.recibido_en)
            .limit(1)
        )
        if existente is not None:
            return existente
        caso = casos.abrir_caso_sistema(
            db, rifador_id, TipoCaso.ENTREGA, asunto, descripcion, rifa_id=rifa_id, referencia=entrega, actor=actor
        )
        caso.motivo_codigo, caso.motivo_detalle = motivo_codigo, descripcion
        db.flush()
        return caso.codigo

    def reclamos_resueltos(self, db: Session, rifador_id: uuid.UUID) -> dict[str, int]:
        """Solo los que dependen de quien rifa (la rifa, el sorteo y la entrega): un pago que falla no es culpa suya."""
        con_respuesta = SopCaso.estado.in_([EstadoCaso.RESUELTO, EstadoCaso.CERRADO_SIN_ACCION])
        total, resueltos = db.execute(
            select(func.count(), func.count().filter(con_respuesta))
            .select_from(SopCaso)
            .join(Rifa, Rifa.id == SopCaso.rifa_id)
            .where(
                Rifa.rifador_id == rifador_id,
                SopCaso.perfil == PerfilCaso.COMPRADOR,
                SopCaso.tipo.in_([TipoCaso.RIFA, TipoCaso.SORTEO, TipoCaso.ENTREGA]),
                SopCaso.estado != EstadoCaso.RETIRADO,
            )
        ).one()
        return {"resueltos": resueltos, "total": total}


def exigir_cuenta_activa(db: Session, usuario_id: uuid.UUID) -> None:
    """Mismo error que da el núcleo (`acceso.servicio.error_cuenta_bloqueada`)."""
    if alertas.cuenta_bloqueada(db, usuario_id):
        raise acceso.error_cuenta_bloqueada()
