"""Lo que dice la factura de un premio frente a lo que escribió quien rifa.

    leer(db, usuario, rifa, premio, ref) -> dict | None        # apenas la sube: qué dice y qué no cuadra
    leer_serial(db, rifa, clase, ref, factura) -> dict | None  # la foto del serial, frente a la factura
    revisar(db, rifa, premio, ref, serial) -> dict | None      # al guardarla; 422 si es de otra persona
    al_dia(db, rifa, premio, factura, serial) -> bool          # se vuelve a comparar si cambió el premio o el serial
    estados(ev) -> dict[clave, revisión]                       # lo leído, para los chequeos

None: no se leyó (lector simulado de las pruebas, o un archivo de muestra). Entonces nadie dice que «coincide»: la
confirma una persona. El texto de la factura no se guarda; solo los datos y el resultado de compararlos.
"""

from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.identidad import factura as lector
from app.modulos.identidad import papel
from app.modulos.identidad import serial as lector_serial
from app.modulos.identidad.certificados import Estado
from app.modulos.rifadores import requisitos
from app.modulos.rifadores.lecturas import lee_de_verdad, no_sirvio
from app.modulos.rifadores.modelos import TipoPersona
from app.modulos.rifas.modelos import EvidenciaRifa, PremioRifa, Rifa

_VACIA: dict[str, Any] = dict.fromkeys(
    ("numero", "fecha", "vendedor", "vendedor_nit", "total", "serial", "motor", "enlace_dian")
)


def _con(rifa: Rifa, premio: PremioRifa, serial: str, titular: str) -> dict[str, Any]:
    """Con qué se comparó. Si algo de esto cambia, lo guardado ya no dice la verdad."""
    return {"premio": premio.nombre, "valor": premio.valor, "serial": serial, "titular": titular}


def _comparada(db: Session, rifa: Rifa, premio: PremioRifa, contenido: bytes, serial: str) -> dict[str, Any]:
    perfil = requisitos.perfil(db, rifa.rifador_id)
    if perfil is None:
        raise ErrorClover("FALTA_PERFIL", "Completa tus datos antes de subir la factura.", 422)
    empresa = perfil.tipo_persona == TipoPersona.JURIDICA
    d = lector.leer(contenido, reloj.hoy_bogota())
    revisiones = lector.comparar(
        d,
        perfil.nombre_titular,
        perfil.nit if empresa else perfil.documento_numero,
        empresa,
        premio.nombre,
        premio.valor if rifa.moneda == "COP" else None,
        serial or None,
    )
    return {
        "numero": d.numero,
        "fecha": d.fecha.isoformat() if d.fecha else None,
        "vendedor": d.vendedor,
        "vendedor_nit": d.vendedor_nit,
        "total": d.total if rifa.moneda == "COP" else None,
        "serial": d.serial,
        "motor": d.motor,
        "enlace_dian": d.enlace_dian,
        "revisiones": [r.salida() for r in revisiones],
        "con": _con(rifa, premio, serial, perfil.nombre_titular),
    }


def de_otro(titular: str) -> str:
    punto = "" if titular.endswith(".") else "."
    return (
        "La factura está a nombre de otra persona o empresa. "
        f"El premio debe estar facturado a nombre de {titular}{punto}"
    )


def revisar(db: Session, rifa: Rifa, premio: PremioRifa, referencia: str, serial: str) -> dict[str, Any] | None:
    if not lee_de_verdad():
        return None
    contenido = archivos.contenido_propio(db, referencia, rifa.rifador_id, {PropositoArchivo.EVIDENCIA})
    if contenido is None:
        return None
    lectura = _comparada(db, rifa, premio, contenido, serial)
    if _por_clave(lectura)["comprador"]["estado"] == Estado.NO_COINCIDE:
        raise ErrorClover("FACTURA_A_NOMBRE_DE_OTRO", de_otro(lectura["con"]["titular"]), 422)
    return lectura


def leer(
    db: Session, usuario: Usuario, rifa: Rifa, premio: PremioRifa, referencia: str, serial: str
) -> dict[str, Any] | None:
    """Antes de guardar, y sin la rifa bloqueada: una factura en foto toma unos segundos. Al guardar ya está leída."""
    try:
        return revisar(db, rifa, premio, referencia, serial)
    except ErrorClover as e:
        if e.codigo == "CERTIFICADO_NO_SIRVE":
            no_sirvio(db, usuario, referencia, "factura", e)
        raise


def leer_serial(
    db: Session, rifa: Rifa, clase: lector_serial.Clase, referencia: str, factura: str | None
) -> dict[str, Any] | None:
    """El número que sale en la foto, y si es el de la factura. No guarda nada. Si no se alcanza a leer no es un error:
    lo escribe la persona."""
    if not lee_de_verdad():
        return None
    contenido = archivos.contenido_propio(db, referencia, rifa.rifador_id, {PropositoArchivo.EVIDENCIA})
    if contenido is None:
        return None
    de_factura = factura and archivos.contenido_propio(db, factura, rifa.rifador_id, {PropositoArchivo.EVIDENCIA})
    try:
        d = lector_serial.leer(contenido, clase)
    except ErrorClover:
        d = lector_serial.DatosSerial()
    serial, estado = d.serial, None
    if serial and de_factura:
        try:
            p = papel.abrir(de_factura)
            estado = lector.comparar_serial(p, serial)
            # La factura de un celular de dos líneas puede traer cualquiera de los dos IMEI.
            if d.otro and estado != Estado.COINCIDE and lector.comparar_serial(p, d.otro) == Estado.COINCIDE:
                serial, estado = d.otro, Estado.COINCIDE
        except ErrorClover:
            estado = None
    return {"serial": serial, "motor": d.motor, "en_factura": estado}


def al_dia(db: Session, rifa: Rifa, premio: PremioRifa, factura: EvidenciaRifa, serial: str) -> bool:
    """Vuelve a comparar si hace falta. No hace commit ni frena a nadie: lo que no se pueda leer queda por confirmar."""
    perfil = requisitos.perfil(db, rifa.rifador_id)
    if not lee_de_verdad() or perfil is None:
        return False
    con = _con(rifa, premio, serial, perfil.nombre_titular)
    if factura.lectura is not None and factura.lectura.get("con") == con:
        return False
    try:
        contenido = archivos.contenido_propio(db, factura.archivo_ref, rifa.rifador_id, {PropositoArchivo.EVIDENCIA})
        if contenido is None:
            return False
        factura.lectura = _comparada(db, rifa, premio, contenido, serial)
    except ErrorClover as e:
        motivo = str((e.detalles or {}).get("motivo") or "no_abre")
        factura.lectura = {**_VACIA, "revisiones": [], "motivo": motivo, "con": con}
    return True


def _por_clave(lectura: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    return {r["clave"]: r for r in (lectura or {}).get("revisiones", [])}


def estados(ev: EvidenciaRifa) -> dict[str, dict[str, Any]]:
    return _por_clave(ev.lectura)


def salida(lectura: dict[str, Any] | None) -> dict[str, Any] | None:
    """Lo que ven quien rifa y el equipo."""
    return None if lectura is None else {k: v for k, v in lectura.items() if k != "con"}
