"""Correos que rebotan o se quejan: se deja de escribirles.

- Rebote definitivo: la dirección no existe. No se le escribe más, ni siquiera códigos de ingreso (la persona ve
  `CORREO_REBOTA` y puede usar otro).
- Rebote pasajero (buzón lleno): se cuenta; a los `avisos_rebotes_maximo` seguidos se trata como definitivo.
- Queja («no deseado»): no recibe más avisos. Los códigos que ella misma pide sí le llegan.

Solo se guarda la huella de la dirección. El panel puede volver a permitirla (`avisos.rebotes`).
"""

import structlog
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import NoEncontrado
from app.core.seguridad import huella_con_secreto
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.avisos.modelos import AvisoEnvio, AvisoRebote, EstadoEnvioAviso, MotivoBloqueo
from app.modulos.catalogo import servicio as catalogo

log = structlog.get_logger("clover.avisos")


def huella_destino(destino: str) -> str:
    return huella_con_secreto(f"aviso:{(destino or '').strip().lower()}", obtener_settings().secreto_app)


def bloqueo(db: Session, correo: str) -> str | None:
    """«rebote», «queja» o None."""
    return db.scalar(
        select(AvisoRebote.motivo).where(
            AvisoRebote.destino_huella == huella_destino(correo), AvisoRebote.bloqueada_en.is_not(None)
        )
    )


def registrar(db: Session, correo: str, motivo: str, detalle: str = "", definitivo: bool = True) -> bool:
    """Anota el rebote o la queja. True si con esto la dirección queda bloqueada. Sin commit."""
    ahora, h = reloj.ahora(), huella_destino(correo)
    db.execute(
        insert(AvisoRebote)
        .values(destino_huella=h, motivo=motivo, detalle=detalle[:120], veces=0, ultimo_en=ahora, creado_en=ahora)
        .on_conflict_do_nothing(index_elements=["destino_huella"])
    )
    fila = db.scalar(select(AvisoRebote).where(AvisoRebote.destino_huella == h).with_for_update())
    assert fila is not None
    fila.veces, fila.ultimo_en = fila.veces + 1, ahora
    ya_estaba = fila.bloqueada_en is not None
    # Una queja no borra un rebote definitivo (que también frena los códigos), y al revés sí.
    if not ya_estaba or (definitivo and motivo == MotivoBloqueo.REBOTE):
        fila.motivo, fila.detalle = motivo, detalle[:120]
    if not ya_estaba and (definitivo or fila.veces >= int(catalogo.parametro(db, "avisos_rebotes_maximo", 5))):
        fila.bloqueada_en = ahora
    db.flush()
    nueva = fila.bloqueada_en is not None and not ya_estaba
    if nueva:
        log.info("correo_bloqueado", motivo=motivo, detalle=detalle[:120])
        if motivo == MotivoBloqueo.REBOTE:
            _contarle(db, correo)
    return nueva


def _contarle(db: Session, correo: str) -> None:
    from app.modulos.avisos import servicio
    from app.modulos.avisos.enlaces import enlace

    u = db.scalar(select(Usuario).where(Usuario.correo == correo.strip().lower(), Usuario.activo.is_(True)))
    if u is not None:
        servicio.avisar(
            db,
            u.id,
            "cuenta",
            "No logramos escribirte al correo",
            "Los mensajes nos devuelven. Revisa tu correo en tu cuenta para no perderte tus boletos y resultados.",
            enlace=enlace("cuenta"),
        )


def recibido(db: Session, correo: str) -> None:
    """Un correo entregado borra la cuenta de rebotes pasajeros (no levanta un bloqueo). Sin commit."""
    db.execute(
        update(AvisoRebote)
        .where(AvisoRebote.destino_huella == huella_destino(correo), AvisoRebote.bloqueada_en.is_(None))
        .values(veces=0)
    )


def liberar(db: Session, correo: str, actor: Usuario) -> None:
    fila = db.scalar(
        select(AvisoRebote)
        .where(AvisoRebote.destino_huella == huella_destino(correo), AvisoRebote.bloqueada_en.is_not(None))
        .with_for_update()
    )
    if fila is None:
        raise NoEncontrado("Ese correo no está bloqueado.", "CORREO_SIN_BLOQUEO")
    motivo = fila.motivo
    fila.bloqueada_en, fila.veces = None, 0
    auditoria.registrar(db, "avisos.correo_liberado", "correo", fila.destino_huella[:12], actor, {"motivo": motivo})
    db.commit()


def marcar_envio(db: Session, proveedor_id: str, motivo: str) -> None:
    if proveedor_id:
        db.execute(
            update(AvisoEnvio)
            .where(AvisoEnvio.proveedor_id == proveedor_id)
            .values(estado=EstadoEnvioAviso.REBOTADO, motivo=motivo[:200])
        )
