"""Un lado de la cédula recién fotografiado: sirve, o se borra y se dice por qué."""

from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria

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
    return {"archivo": referencia, "lado": lado, "sirve": True}
