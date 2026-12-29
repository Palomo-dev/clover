"""Sanciones: qué rige hoy para una persona y qué puede hacer (PLAN.md §3).

Contrato del módulo:
    efecto(db, usuario_id) -> Efecto | None        # la sanción que manda ahora (o None)
    exigir_puede_escribir(db, usuario)             # 403 CUENTA_SUSPENDIDA / CUENTA_EXPULSADA (deja el intento)
    exigir_no_expulsado(db, usuario)               # 403 CUENTA_EXPULSADA
    expulsados(db, ids) -> set[uuid]               # autores cuyos mensajes se ocultan
    ProveedorSanciones                             # interfaz «sanciones» del núcleo

Reglas:
- Advertencia: no cambia nada.
- Suspensión: rige mientras `hasta` esté en el futuro (se calcula con la hora; no hace falta un trabajo).
- Expulsión `por_aprobar` con su aprobación pendiente: suspensión preventiva (no escribe, sí lee).
  Si la aprobación se rechazó o se retiró (por A15 o por `/admin/aprobaciones`), no rige nada.
- Expulsión `vigente`: no escribe, no lee el módulo, sus mensajes se ocultan para todos.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.social_mensajes.modelos import (
    Caso,
    EstadoSancion,
    Intento,
    Sancion,
    TipoIntento,
    TipoSancion,
)


@dataclass(frozen=True)
class Efecto:
    sancion: Sancion
    tipo: str  # advertencia | suspension | suspension_preventiva | expulsion
    hasta: datetime | None

    @property
    def impide_escribir(self) -> bool:
        return self.tipo in ("suspension", "suspension_preventiva", "expulsion")

    @property
    def expulsado(self) -> bool:
        return self.tipo == "expulsion"


_ORDEN = {"expulsion": 0, "suspension_preventiva": 1, "suspension": 2, "advertencia": 3}


def _aprobacion_pendiente(db: Session, aprobacion_id: uuid.UUID | None) -> bool:
    if aprobacion_id is None:
        return False
    estado = db.scalar(select(Aprobacion.estado).where(Aprobacion.id == aprobacion_id))
    return estado == EstadoAprobacion.PENDIENTE


def estado_efectivo(db: Session, s: Sancion, ahora: datetime | None = None) -> str:
    """Estado para mostrar: además de los de la tabla, `cumplida` (suspensión vencida) y `rechazada` cuando la
    aprobación de una expulsión pedida se rechazó o se retiró fuera de este módulo."""
    ahora = ahora or reloj.ahora()
    if s.estado == EstadoSancion.POR_APROBAR and not _aprobacion_pendiente(db, s.aprobacion_id):
        return EstadoSancion.RECHAZADA
    if s.estado == EstadoSancion.VIGENTE and s.tipo == TipoSancion.SUSPENSION and s.hasta and s.hasta <= ahora:
        return "cumplida"
    return s.estado


def _efecto_de(db: Session, s: Sancion, ahora: datetime) -> Efecto | None:
    if s.estado == EstadoSancion.POR_APROBAR:
        if s.tipo == TipoSancion.EXPULSION and _aprobacion_pendiente(db, s.aprobacion_id):
            # La suspensión preventiva tiene tope: si nadie da la segunda aprobación a tiempo, deja de regir
            # (una sola persona no puede dejar a alguien sin escribir indefinidamente).
            from app.modulos.social_mensajes import reglas

            tope = s.creada_en + timedelta(hours=int(reglas.parametro(db, "expulsion_preventiva_horas")))
            if ahora < tope:
                return Efecto(s, "suspension_preventiva", tope)
        return None
    if s.estado != EstadoSancion.VIGENTE:
        return None
    if s.tipo == TipoSancion.EXPULSION:
        return Efecto(s, "expulsion", None)
    if s.tipo == TipoSancion.SUSPENSION:
        return Efecto(s, "suspension", s.hasta) if s.hasta and s.hasta > ahora else None
    return Efecto(s, "advertencia", None)


def efecto(db: Session, usuario_id: uuid.UUID) -> Efecto | None:
    ahora = reloj.ahora()
    candidatas = db.scalars(
        select(Sancion).where(
            Sancion.usuario_id == usuario_id,
            Sancion.estado.in_([EstadoSancion.VIGENTE, EstadoSancion.POR_APROBAR]),
        )
    ).all()
    efectos = [e for e in (_efecto_de(db, s, ahora) for s in candidatas) if e is not None]
    if not efectos:
        return None
    return min(efectos, key=lambda e: (_ORDEN[e.tipo], -e.sancion.creada_en.timestamp()))


def expulsados(db: Session, ids: set[uuid.UUID]) -> set[uuid.UUID]:
    ids = {i for i in ids if i is not None}
    if not ids:
        return set()
    return set(
        db.scalars(
            select(Sancion.usuario_id).where(
                Sancion.usuario_id.in_(ids),
                Sancion.tipo == TipoSancion.EXPULSION,
                Sancion.estado == EstadoSancion.VIGENTE,
            )
        )
    )


def _fecha(d: datetime | None) -> str | None:
    return d.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y %H:%M") if d else None


def registrar_intento(
    db: Session,
    usuario_id: uuid.UUID,
    tipo: str,
    conversacion_id: uuid.UUID | None = None,
    mensaje_id: uuid.UUID | None = None,
) -> None:
    db.add(Intento(usuario_id=usuario_id, tipo=tipo, conversacion_id=conversacion_id, mensaje_id=mensaje_id))


def error_por_efecto(ef: Efecto) -> ErrorClover:
    if ef.expulsado:
        return ErrorClover(
            "CUENTA_EXPULSADA",
            "Tu cuenta está cerrada por una expulsión. Puedes ver la sanción y apelarla en Cuenta y soporte.",
            403,
            detalles={"sancion": ef.sancion.codigo},
        )
    if ef.tipo == "suspension_preventiva":
        return ErrorClover(
            "CUENTA_SUSPENDIDA",
            "Tu cuenta está suspendida mientras revisamos un caso. Por ahora no puedes escribir ni publicar.",
            403,
            detalles={"sancion": ef.sancion.codigo, "hasta": None, "preventiva": True},
        )
    return ErrorClover(
        "CUENTA_SUSPENDIDA",
        f"Tu cuenta está suspendida hasta el {_fecha(ef.hasta)}. Mientras tanto no puedes escribir, publicar ni "
        "entrar a grupos. Tus boletos siguen vigentes.",
        403,
        detalles={
            "sancion": ef.sancion.codigo,
            "hasta": ef.hasta.isoformat() if ef.hasta else None,
            "preventiva": False,
        },
    )


def exigir_puede_escribir(db: Session, usuario: Usuario, conversacion_id: uuid.UUID | None = None) -> None:
    """Si una sanción lo impide: deja el intento (para «Intentos de escribir bloqueados» de A15) y lanza 403."""
    ef = efecto(db, usuario.id)
    if ef is None or not ef.impide_escribir:
        return
    db.rollback()
    registrar_intento(db, usuario.id, TipoIntento.BLOQUEADO_POR_SANCION, conversacion_id)
    db.commit()
    raise error_por_efecto(ef)


def exigir_no_expulsado(db: Session, usuario: Usuario) -> None:
    ef = efecto(db, usuario.id)
    if ef is not None and ef.expulsado:
        raise error_por_efecto(ef)


def resumen(ef: Efecto | None) -> dict[str, Any] | None:
    if ef is None:
        return None
    return {
        "codigo": ef.sancion.codigo,
        "tipo": ef.tipo,
        "hasta": ef.hasta,
        "motivo": ef.sancion.motivo_codigo,
        "puede_escribir": not ef.impide_escribir,
    }


class ProveedorSanciones:
    """Interfaz `sanciones` del núcleo (`app.core.proveedores`)."""

    def aplicar(
        self,
        db: Session,
        actor: Usuario,
        usuario: uuid.UUID,
        tipo: str,
        dias: int | None,
        motivo_codigo: str,
        detalle_usuario: str,
        nota_interna: str,
    ) -> str:
        from app.modulos.social_mensajes import decisiones

        s = decisiones.aplicar(db, actor, usuario, tipo, dias, motivo_codigo, detalle_usuario, nota_interna, None)
        return s.codigo

    def reportes_de(self, db: Session, usuario: uuid.UUID) -> dict[str, int]:
        abiertos, total = db.execute(
            select(func.count().filter(Caso.resuelto_en.is_(None)), func.count()).where(Caso.reportado_id == usuario)
        ).one()
        return {"abiertos": abiertos, "total": total}

    def proponer_advertencia(
        self,
        db: Session,
        actor: Usuario,
        usuario: uuid.UUID,
        motivo_codigo: str,
        detalle_usuario: str,
        nota_interna: str,
    ) -> str:
        from app.modulos.social_mensajes import decisiones

        return decisiones.proponer_advertencia(db, actor, usuario, motivo_codigo, detalle_usuario, nota_interna).codigo

    def vigente(self, db: Session, usuario: uuid.UUID) -> dict[str, Any] | None:
        ef = efecto(db, usuario)
        if ef is None:
            return None
        tipo = "suspension" if ef.tipo == "suspension_preventiva" else ef.tipo
        return {
            "tipo": tipo,
            "hasta": ef.hasta,
            "motivo": ef.sancion.motivo_codigo,
            "codigo": ef.sancion.codigo,
            "preventiva": ef.tipo == "suspension_preventiva",
        }
