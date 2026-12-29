"""Lo que dicen los papeles del rifador frente a lo que escribió: certificación bancaria y certificado de Cámara.

    leer_certificacion(db, usuario, perfil, ref) -> dict        # apenas la sube; lo leído, para llenar el formulario
    revisar_certificacion(db, usuario, perfil, ref, banco, tipo, numero) -> list[dict] | None
    revisar_camara(db, usuario, ref, razon_social, nit, representante, cedula) -> list[dict] | None

Responden 422 junto al campo que no cuadra. Un papel que no sirve (otro documento, vencido, ilegible) se borra. Lo que
no se alcanzó a leer pasa y queda anotado para la persona que revisa. Con el lector simulado (pruebas) dan None.
"""

from typing import Any, NoReturn

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.identidad import certificados as lector
from app.modulos.identidad.certificados import Estado, Revision
from app.modulos.rifadores.modelos import PerfilRifador, TipoPersona


def lee_de_verdad() -> bool:
    return obtener_settings().lector_documento == "propio"


def _contenido(db: Session, usuario: Usuario, referencia: str, proposito: str, campo: str) -> bytes:
    if archivos.validar_referencia(db, referencia, usuario.id, {proposito}) is None:
        raise ErrorClover("ARCHIVO_INVALIDO", "Sube el documento antes de seguir.", 422, {"campo": campo})
    _, flujo = archivos.abrir_contenido(db, usuario, referencia)
    with flujo:
        contenido = flujo.read()
    db.commit()  # leer una página escaneada toma unos segundos: no se deja una transacción abierta
    return contenido


def _no_sirvio(db: Session, usuario: Usuario, referencia: str, campo: str, e: ErrorClover) -> NoReturn:
    """En la bitácora va el motivo, nunca lo que decía el papel."""
    e.detalles = {**(e.detalles or {}), "campo": campo}
    if e.codigo == "CERTIFICADO_NO_SIRVE":
        datos = {"documento": campo, "motivo": e.detalles.get("motivo")}
        auditoria.registrar(db, "rifador.certificado_no_sirvio", "rifador", usuario.id, usuario, datos)
        db.commit()
        if not archivos.en_uso(db, referencia):
            archivos.eliminar(db, usuario, referencia)
    raise e


def _error(codigo: str, titulo: str, cuerpo: str, campo: str, boton: str | None = None) -> NoReturn:
    detalles = {"campo": campo, "titulo": titulo, "cuerpo": cuerpo, **({"boton": boton} if boton else {})}
    raise ErrorClover(codigo, f"{titulo} {cuerpo}", 422, detalles)


def _estados(revisiones: list[Revision]) -> dict[str, Revision]:
    return {r.clave: r for r in revisiones if r.estado == Estado.NO_COINCIDE}


# ---- Certificación bancaria ----------------------------------------------------------------------------------------


def _leer(db: Session, usuario: Usuario, perfil: PerfilRifador, referencia: str) -> lector.DatosBanco:
    from app.modulos.rifadores.servicio import bancos

    campo, lista = "certificacion_ref", bancos(db)
    empresa, titular = perfil.tipo_persona == TipoPersona.JURIDICA, perfil.nombre_titular
    documento = perfil.nit if empresa else perfil.documento_numero
    contenido = _contenido(db, usuario, referencia, PropositoArchivo.CERTIFICACION_BANCARIA, campo)
    try:
        datos = lector.leer_banco(contenido, lista, reloj.hoy_bogota())
    except ErrorClover as e:
        _no_sirvio(db, usuario, referencia, campo, e)
    if lector.titular_del_banco(datos, titular, documento, empresa) == Estado.NO_COINCIDE:
        de_quien = f"a nombre de {titular}" if empresa else "a tu nombre"
        _error(
            "TITULAR_NO_COINCIDE",
            f"La cuenta no está {de_quien.removesuffix('.')}.",
            "Por seguridad solo te pagamos en una cuenta tuya. Sube la certificación de esa cuenta."
            if not empresa
            else "Por seguridad solo pagamos en una cuenta de la empresa. Sube la certificación de esa cuenta.",
            campo,
            "Subir otra certificación",
        )
    return datos


def leer_certificacion(db: Session, usuario: Usuario, perfil: PerfilRifador, referencia: str) -> dict[str, Any]:
    vacia = {"leida": False, "banco": None, "tipo": None, "numero": None, "expedida": None}
    if not lee_de_verdad():
        archivos.validar_referencia(db, referencia, usuario.id, {PropositoArchivo.CERTIFICACION_BANCARIA})
        return vacia
    d = _leer(db, usuario, perfil, referencia)
    return {"leida": True, "banco": d.banco, "tipo": d.tipo, "numero": d.numero, "expedida": d.expedida}


def revisar_certificacion(
    db: Session, usuario: Usuario, perfil: PerfilRifador, referencia: str, banco: str, tipo: str, numero: str
) -> list[dict[str, Any]] | None:
    if not lee_de_verdad():
        return None
    empresa = perfil.tipo_persona == TipoPersona.JURIDICA
    titular, documento = perfil.nombre_titular, perfil.nit if empresa else perfil.documento_numero
    datos = _leer(db, usuario, perfil, referencia)
    revisiones = lector.comparar_banco(datos, titular, documento, empresa, banco, tipo, numero)
    malas = _estados(revisiones)
    if "numero" in malas:
        dice = malas["numero"].dice
        _error(
            "NUMERO_NO_COINCIDE_CERTIFICACION",
            "El número no es el de la certificación.",
            f"En la certificación {dice} y el que escribiste termina en {numero[-4:]}."
            if dice
            else "Escríbelo como sale en la certificación.",
            "numero",
        )
    if "banco" in malas:
        _error("BANCO_NO_COINCIDE", "Ese no es el banco.", f"La certificación es de {malas['banco'].dice}.", "banco")
    if "tipo" in malas:
        dice = "de ahorros" if malas["tipo"].dice == "ahorros" else "corriente"
        _error("TIPO_NO_COINCIDE", "Ese no es el tipo de cuenta.", f"La certificación dice que es {dice}.", "tipo")
    return [r.salida() for r in revisiones]


# ---- Certificado de Cámara de Comercio ---------------------------------------------------------------------------


def revisar_camara(
    db: Session,
    usuario: Usuario,
    referencia: str,
    razon_social: str,
    nit: str,
    representante: str | None,
    cedula: str,
    campo: str = "certificado_camara_ref",
) -> list[dict[str, Any]] | None:
    if not lee_de_verdad():
        return None
    contenido = _contenido(db, usuario, referencia, PropositoArchivo.CERTIFICADO_CAMARA, campo)
    try:
        datos = lector.leer_camara(contenido, reloj.hoy_bogota())
    except ErrorClover as e:
        _no_sirvio(db, usuario, referencia, campo, e)
    revisiones = lector.comparar_camara(datos, razon_social, nit, representante, cedula)
    malas = _estados(revisiones)
    if "nit" in malas:
        _error(
            "NIT_NO_COINCIDE",
            "El certificado es de otro NIT.",
            f"Dice {malas['nit'].dice} y escribiste {nit}. Revisa los dos.",
            "nit",
        )
    if "razon_social" in malas:
        _error(
            "RAZON_SOCIAL_NO_COINCIDE",
            "La razón social no es la del certificado.",
            f"Escríbela como sale ahí: {malas['razon_social'].dice}.",
            "razon_social",
        )
    if "representante" in malas:
        _error(
            "REPRESENTANTE_NO_COINCIDE",
            "La cédula del representante legal no sale en el certificado.",
            "Revisa el número y que el certificado tenga todas sus páginas.",
            "representante_cedula",
        )
    return [r.salida() for r in revisiones]
