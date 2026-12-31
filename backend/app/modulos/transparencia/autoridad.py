"""Avisos a la autoridad competente (norma §2 p. 22: detectar fallas y reportarlas por correo).

- Solo en rifas autorizadas: una «Verificada por Clover» no tiene autoridad a quién avisar.
- El correo es el parámetro `correo_autoridad`, vacío hasta que se configure en el panel. Sin correo, o si el envío
  falla, el aviso queda guardado como pendiente: se ve en el panel y sale solo cuando haya a dónde mandarlo.
"""

import uuid
from datetime import datetime
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.notificador import notificador
from app.modulos.rifas import garantias
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import comun
from app.modulos.transparencia.modelos import AvisoAutoridad

log = structlog.get_logger("clover.transparencia")

POR_TANDA = 50
MAXIMO_LISTA = 200


def aplica(rifa: Rifa) -> bool:
    """Si esta rifa responde ante una autoridad (acto para reprogramar y avisos)."""
    return not garantias.es_verificada(rifa)


def correo(db: Session) -> str | None:
    return str(comun.parametro(db, "correo_autoridad") or "").strip() or None


def avisar(db: Session, rifa: Rifa | None, asunto: str, texto: str) -> AvisoAutoridad | None:
    """Guarda el aviso y lo envía si se puede. `rifa=None`: no es de una sola rifa (un lote de sellos). Sin commit."""
    if rifa is not None and not aplica(rifa):
        return None
    aviso = AvisoAutoridad(
        rifa_id=rifa.id if rifa else None, asunto=asunto[:200], texto=texto, creado_en=reloj.ahora(), intentos=0
    )
    db.add(aviso)
    db.flush()
    _enviar(db, aviso, correo(db))
    return aviso


def _enviar(db: Session, aviso: AvisoAutoridad, destino: str | None) -> bool:
    if destino is None:
        return False
    aviso.intentos += 1
    try:
        with db.begin_nested():
            notificador().enviar(db, "correo", destino, aviso.asunto, aviso.texto)
    except Exception:  # el sorteo no se detiene porque el correo falle: el aviso sigue pendiente
        log.exception("aviso_autoridad_sin_enviar", aviso=str(aviso.id), intento=aviso.intentos)
        return False
    aviso.enviado_en = reloj.ahora()
    aviso.destino = destino
    return True


def _enviar_guardados(db: Session) -> int:
    destino = correo(db)
    if destino is None:
        return 0
    avisos = list(
        db.scalars(
            select(AvisoAutoridad)
            .where(AvisoAutoridad.enviado_en.is_(None))
            .order_by(AvisoAutoridad.intentos, AvisoAutoridad.creado_en)
            .limit(POR_TANDA)
            .with_for_update(skip_locked=True)
        )
    )
    return sum(_enviar(db, a, destino) for a in avisos)


def enviar_pendientes(db: Session) -> int:
    """Trabajo en segundo plano: lo que quedó sin enviar, del más viejo al más nuevo. Hace su commit."""
    enviados = _enviar_guardados(db)
    db.commit()
    return enviados


def al_cambiar_configuracion(db: Session, datos: dict[str, Any]) -> None:
    """Al quedar escrito el correo salen los avisos guardados. Los que pasen de una tanda los manda el trabajo."""
    if datos.get("seccion") == "parametro" and datos.get("objeto") == "correo_autoridad":
        _enviar_guardados(db)


def al_cambiar_la_fecha(db: Session, datos: dict[str, Any]) -> None:
    """Una rifa con lotería pasó a otro día (con número aleatorio avisa `sorteo.aprobar_reprogramacion`)."""
    if not datos.get("cambio_id"):
        return
    rifa = db.get(Rifa, uuid.UUID(str(datos["rifa_id"])))
    if rifa is None:
        return
    antes, nueva = (comun.fecha_hora(datetime.fromisoformat(datos[k])) for k in ("antes", "nueva_fecha"))
    acto = f" Lo autoriza: {datos['acto']}." if datos.get("acto") else ""
    avisar(
        db,
        rifa,
        f"Cambio de fecha del sorteo de {rifa.codigo}",
        f"El sorteo de la rifa {rifa.codigo} ({rifa.nombre_premio}) pasó del {antes} al {nueva}. "
        f"Motivo: {datos['motivo']}.{acto} Los boletos vendidos siguen valiendo con el mismo número.",
    )


class Autoridad:
    """Proveedor «autoridad» (app/core/proveedores.py), para la configuración del panel."""

    def correo(self, db: Session) -> str | None:
        return correo(db)

    def avisos_guardados(self, db: Session) -> int:
        q = select(func.count()).select_from(AvisoAutoridad).where(AvisoAutoridad.enviado_en.is_(None))
        return db.scalar(q) or 0


def _vista(a: AvisoAutoridad, codigo: str | None) -> dict[str, Any]:
    return {
        "id": str(a.id),
        "rifa": codigo,
        "asunto": a.asunto,
        "texto": a.texto,
        "creado_en": comun.iso(a.creado_en),
        "estado": "enviado" if a.enviado_en else "pendiente",
        "enviado_en": comun.iso(a.enviado_en),
        "destino": a.destino,
        "intentos": a.intentos,
    }


def resumen(db: Session, rifa_id: uuid.UUID | None = None, solo_pendientes: bool = False) -> dict[str, Any]:
    """Para el panel: los avisos (de una rifa o de todas), cuántos esperan y por qué."""
    q = select(AvisoAutoridad, Rifa.codigo).outerjoin(Rifa, Rifa.id == AvisoAutoridad.rifa_id)
    cuenta = select(func.count()).select_from(AvisoAutoridad).where(AvisoAutoridad.enviado_en.is_(None))
    if rifa_id is not None:
        q = q.where(AvisoAutoridad.rifa_id == rifa_id)
        cuenta = cuenta.where(AvisoAutoridad.rifa_id == rifa_id)
    if solo_pendientes:
        q = q.where(AvisoAutoridad.enviado_en.is_(None))
    pendientes = db.scalar(cuenta) or 0
    configurado = correo(db) is not None
    mensaje = None
    if pendientes and not configurado:
        mensaje = "Falta el correo de la autoridad: los avisos esperan aquí y salen solos cuando lo configures."
    elif pendientes:
        mensaje = "Hay avisos que no han salido. Se reintentan solos."
    return {
        "correo_configurado": configurado,
        "pendientes": pendientes,
        "mensaje": mensaje,
        "avisos": [
            _vista(a, codigo)
            for a, codigo in db.execute(q.order_by(AvisoAutoridad.creado_en.desc()).limit(MAXIMO_LISTA))
        ],
    }
