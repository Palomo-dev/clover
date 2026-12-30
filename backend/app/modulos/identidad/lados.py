"""Un lado de la cédula recién fotografiado: sirve, o se borra y se dice por qué. Los que sirven se recuerdan, para que
quien cierra la app antes de enviar siga donde iba."""

from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import Archivo, PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.identidad import fotos, vida

PROPOSITOS = {PropositoArchivo.DOCUMENTO_REGISTRO, PropositoArchivo.IDENTIDAD}


def anotar_rechazo(db: Session, usuario: Usuario, error: ErrorClover) -> None:
    """En la bitácora va el motivo, nunca lo que se alcanzó a leer. No hace commit."""
    if error.codigo != "DOCUMENTO_NO_SIRVE":
        return
    d = error.detalles or {}
    auditoria.registrar(
        db,
        "identidad.documento_no_sirvio",
        "usuario",
        usuario.id,
        usuario,
        {"motivo": d.get("motivo"), "lado": d.get("lado")},
    )


def revisar(db: Session, usuario: Usuario, referencia: str, lado: str) -> dict[str, Any]:
    from app.modulos.jugadores.lector import lector_actual

    if archivos.validar_referencia(db, referencia, usuario.id, PROPOSITOS) is None:
        raise ErrorClover("ARCHIVO_INVALIDO", "Sube la foto antes de revisarla.", 422)
    _, contenido = archivos.abrir_contenido(db, usuario, referencia)
    with contenido:
        imagen = contenido.read()
    db.commit()  # leer la foto toma unos segundos: no se deja una transacción abierta
    try:
        lector_actual().revisar(imagen, lado, reloj.hoy_bogota())
    except ErrorClover as e:
        anotar_rechazo(db, usuario, e)
        db.commit()
        archivos.eliminar(db, usuario, referencia)
        raise
    db.execute(update(Archivo).where(Archivo.referencia == referencia).values(lado_cedula=lado))
    db.commit()
    return {"archivo": referencia, "lado": lado, "sirve": True}


def avance(db: Session, usuario: Usuario) -> dict[str, str | None]:
    """Las fotos que ya sirvieron y todavía no se han enviado. Las de antes del último envío no cuentan: después de un
    rechazo se toman de nuevo. La selfie, solo mientras se pueda usar."""
    from app.modulos.rifadores.modelos import VerificacionIdentidad

    enviada = db.scalar(
        select(func.max(VerificacionIdentidad.enviada_en)).where(VerificacionIdentidad.rifador_id == usuario.id)
    )
    q = (
        select(Archivo.lado_cedula, Archivo.referencia)
        .where(
            Archivo.propietario_id == usuario.id,
            Archivo.proposito == PropositoArchivo.IDENTIDAD,
            Archivo.lado_cedula.is_not(None),
            Archivo.eliminado_en.is_(None),
        )
        .order_by(Archivo.creado_en)
    )
    if enviada is not None:
        q = q.where(Archivo.creado_en > enviada)
    ultimas = {lado: ref for lado, ref in db.execute(q).tuples() if not fotos.en_uso(db, ref)}
    return {
        "frente": ultimas.get("frente"),
        "respaldo": ultimas.get("respaldo"),
        "selfie": vida.selfie_por_enviar(db, usuario, enviada),
    }
