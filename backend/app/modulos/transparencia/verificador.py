"""Verificador público (§7.2) y registro de boletos en cadena de bloques (§7.1.7, §15.2.11).

Tres formas, la misma respuesta: los datos del boleto (§6.1, del verificador del núcleo C15), su huella recalculada
ahora, la huella sellada, la prueba de Merkle hasta la raíz del lote y dónde quedó sellado. Si algo no coincide, dice
qué dato cambió (TC2c). El PDF subido se lee en memoria y no se guarda.
"""

import hashlib
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import servicio as boletos_servicio
from app.modulos.boletos.modelos import Boleto
from app.modulos.boletos.numeros import PREFIJO_ENSAYO, codigo_publico
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import comun, pdf, sellado
from app.modulos.transparencia.modelos import Huella, Lote, OrigenHuella, ReporteArchivo

CAMPOS_TEXTO = {
    "numero": "Número",
    "titular": "Titular",
    "rifa": "Rifa",
    "valor": "Valor",
    "venta": "Vendido",
    "codigo": "Código",
    "sorteo": "Sorteo",
    "autorizacion": "Autorización",
    "tipo_sorteo": "Tipo de sorteo",
    "pago": "Pago",
}


def boleto_por_codigo(db: Session, codigo: str) -> Boleto:
    codigo = (codigo or "").strip().upper()
    candidatos = [codigo]
    if not codigo.startswith(PREFIJO_ENSAYO) and not obtener_settings().es_produccion:
        candidatos.append(PREFIJO_ENSAYO + codigo)
    boleto = db.scalar(select(Boleto).where(Boleto.codigo_verificacion.in_(candidatos)).limit(1))
    if boleto is None:
        raise NoEncontrado("No encontramos ese código.", "CODIGO_NO_ENCONTRADO")
    return boleto


def huella_de_boleto(db: Session, boleto: Boleto) -> Huella:
    h = db.scalar(select(Huella).where(Huella.boleto_id == boleto.id))
    if h is None:  # el evento no llegó y el barrido aún no pasó: se guarda ya (idempotente)
        h = sellado.registrar_huella_boleto(db, boleto)
        db.commit()
    return h


def _huella_ahora(db: Session, boleto: Boleto, h: Huella) -> tuple[str, dict[str, Any] | None]:
    """La huella recalculada AHORA con los datos que hoy tiene el boleto."""
    if h.origen == OrigenHuella.NUCLEO:
        return str(getattr(boleto, "hash_boleto", "") or "").lower(), None
    rifa = db.get(Rifa, boleto.rifa_id)
    assert rifa is not None
    contenido = sellado.contenido_sustituto(db, boleto, rifa, h.version)
    return comun.huella_de(contenido), contenido


def _diferencias(antes: dict[str, Any], despues: dict[str, Any]) -> list[dict[str, Any]]:
    salida = []
    for clave in sorted(set(antes) | set(despues)):
        if clave in ("v",):
            continue
        a, b = antes.get(clave), despues.get(clave)
        if a != b:
            salida.append({"dato": CAMPOS_TEXTO.get(clave, clave), "clave": clave, "en_archivo": b, "sellado": a})
    return salida


def _bloque_sello(db: Session, h: Huella) -> dict[str, Any]:
    estado = sellado.estado_sello(db, h)
    estado["prueba_merkle_valida"] = sellado.prueba_valida(db, h) if h.lote_id else None
    return estado


def _respuesta(
    db: Session,
    boleto: Boleto,
    h: Huella,
    huella_calculada: str,
    diferencias: list[dict[str, Any]],
    comprobado_con: str,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    nucleo = boletos_servicio.verificar(db, boleto.codigo_verificacion)
    sello = _bloque_sello(db, h)
    coinciden = huella_calculada == h.huella and not diferencias
    if not coinciden:
        resultado, titulo = "no_coincide", "Este boleto no coincide"
    elif sello["estado"] == "sellado":
        resultado, titulo = "valido_sellado", "Boleto válido y sellado"
    else:
        resultado, titulo = "valido_sellando", "Boleto válido · sello en camino"
    ahora = reloj.ahora()
    salida = {
        "resultado": resultado,
        "titulo": titulo,
        "comprobado_con": comprobado_con,
        "codigo": codigo_publico(boleto.codigo_verificacion),
        "consultado_en": comun.iso(ahora),
        "consultado_texto": comun.fecha_hora(ahora),
        "huellas": {
            "calculada_ahora": huella_calculada,
            "calculada_corta": comun.corta(huella_calculada),
            "sellada": h.huella,
            "sellada_corta": comun.corta(h.huella),
            "coinciden": coinciden,
            "explicacion": "Calculamos la huella con los datos del boleto y la comparamos con la que quedó sellada. "
            + (
                "Son iguales: el boleto no se alteró."
                if coinciden
                else "No son iguales: algo cambió después de emitido."
            ),
        },
        "diferencias": diferencias,
        "boleto": nucleo,
        "sello_publico": sello,
        "privacidad": "Mostramos el titular con iniciales. En el registro público solo queda la huella, no los datos.",
        "comprobarlo_sin_clover": [
            "Descarga los datos del boleto y su prueba.",
            "Calcula el SHA-256 de los datos: debe dar la huella. Con la prueba de Merkle llegas a la raíz del lote.",
            "Con OpenTimestamps, abre el .ots en un verificador independiente: busca la raíz en el bloque de Bitcoin.",
        ],
    }
    if extra:
        salida.update(extra)
    return salida


def verificar_codigo(db: Session, codigo: str, huella_qr: str | None = None) -> dict[str, Any]:
    """Por código (TC2a/b) o por QR (el QR trae el código y la huella)."""
    boleto = boleto_por_codigo(db, codigo)
    boletos_servicio.verificar(db, boleto.codigo_verificacion)  # mismos errores públicos que C15
    h = huella_de_boleto(db, boleto)
    calculada, contenido_ahora = _huella_ahora(db, boleto, h)
    diferencias = _diferencias(h.contenido, contenido_ahora) if contenido_ahora is not None else []
    if huella_qr is not None:
        qr = huella_qr.strip().lower().removeprefix("0x")
        if qr != h.huella:
            cambio = {"dato": "Huella del QR", "clave": "huella_qr", "en_archivo": qr, "sellado": h.huella}
            diferencias = [*diferencias, cambio]
        return _respuesta(db, boleto, h, calculada, diferencias, "qr", {"huella_qr": qr})
    return _respuesta(db, boleto, h, calculada, diferencias, "codigo")


def verificar_pdf(db: Session, datos: bytes, nombre: str | None) -> dict[str, Any]:
    """Por PDF (TC2c/d): recalcula la huella con los datos del archivo y la compara con la sellada."""
    leido = pdf.leer(datos)
    if leido is None:
        raise ErrorClover(
            "ARCHIVO_NO_ES_BOLETO",
            "Este archivo no es un boleto de Clover o le faltan los datos de verificación.",
            422,
        )
    codigo = str(leido["contenido"].get("codigo") or leido["visible"].get("codigo") or "")
    boleto = boleto_por_codigo(db, codigo)
    boletos_servicio.verificar(db, boleto.codigo_verificacion)
    h = huella_de_boleto(db, boleto)
    rifa = db.get(Rifa, boleto.rifa_id)
    assert rifa is not None
    huella_archivo = comun.huella_de(leido["contenido"])
    hash_archivo = hashlib.sha256(datos).hexdigest()
    diferencias = _diferencias(h.contenido, leido["contenido"])
    visible_sellado = sellado._visible(db, boleto, rifa)
    visible = dict(leido["visible"])
    if visible.get("codigo"):  # los PDF viejos traen el código con la marca interna
        visible["codigo"] = codigo_publico(str(visible["codigo"]))
    for d in _diferencias(visible_sellado, visible):
        if d["clave"] not in {x["clave"] for x in diferencias}:
            diferencias.append(d)
    if huella_archivo == h.huella and not diferencias and not sellado.es_pdf_emitido(h, hash_archivo):
        diferencias.append(
            {"dato": "Archivo", "clave": "archivo", "en_archivo": hash_archivo, "sellado": h.hash_pdf or "sin emitir"}
        )
    extra = {
        "archivo": {
            "nombre": nombre,
            "tamano_bytes": len(datos),
            "hash": hash_archivo,
            "hash_emitido": h.hash_pdf,
            "guardado": False,
        },
        "huella_archivo": huella_archivo,
        "aviso": None
        if not diferencias
        else (
            "No uses este archivo como prueba. Si te lo vendieron o te lo pasaron como boleto ganador, no pagues nada "
            "y repórtalo."
        ),
    }
    salida = _respuesta(db, boleto, h, huella_archivo, diferencias, "pdf", extra)
    if diferencias:
        salida["boleto_real"] = {
            "numero": visible_sellado["numero"],
            "titular": visible_sellado["titular"],
        }
    return salida


def reportar_archivo(
    db: Session,
    codigo: str,
    hash_archivo: str,
    diferencias: list[dict[str, Any]],
    nota: str | None,
    usuario: Usuario | None,
) -> dict[str, Any]:
    boleto = boleto_por_codigo(db, codigo)
    r = ReporteArchivo(
        codigo_boleto=boleto.codigo_verificacion,
        hash_archivo=hash_archivo[:64],
        diferencias=[{"dato": d.get("dato"), "clave": d.get("clave")} for d in diferencias][:20],
        nota=(nota or "").strip()[:500] or None,
        reportado_por=getattr(usuario, "id", None),
        reportado_en=reloj.ahora(),
    )
    db.add(r)
    db.flush()
    auditoria.registrar(
        db,
        "transparencia.archivo_reportado",
        "boleto",
        boleto.codigo_verificacion,
        usuario,
        {"reporte": str(r.id), "hash_archivo": r.hash_archivo, "datos": [d["clave"] for d in r.diferencias]},
    )
    db.commit()
    return {
        "reporte": str(r.id),
        "mensaje": "Gracias. El reporte va al equipo de Clover y queda en la bitácora que revisa la autoridad.",
    }


def datos_publicos(db: Session, codigo: str) -> tuple[bytes, str]:
    """Los datos exactos con que se calculó la huella (sin datos personales: el titular va en clave)."""
    boleto = boleto_por_codigo(db, codigo)
    boletos_servicio.verificar(db, boleto.codigo_verificacion)
    h = huella_de_boleto(db, boleto)
    return comun.canonico(h.contenido), f"boleto-{codigo_publico(boleto.codigo_verificacion)}.json"


def ots_publico(db: Session, codigo: str) -> tuple[bytes, str]:
    boleto = boleto_por_codigo(db, codigo)
    boletos_servicio.verificar(db, boleto.codigo_verificacion)
    h = huella_de_boleto(db, boleto)
    ots = sellado.ots_de(db, h)
    if ots is None:
        raise ErrorClover(
            "OTS_NO_DISPONIBLE",
            "Este boleto no tiene prueba .ots: solo existe cuando el lote se sella con OpenTimestamps.",
            404,
        )
    return ots, f"boleto-{codigo_publico(boleto.codigo_verificacion)}.json.ots"


# ============================================================== §15.2.11 y comprobación (autoridad)


def fila_15_2_11(db: Session, h: Huella) -> dict[str, Any]:
    lote = db.get(Lote, h.lote_id) if h.lote_id else None
    ancla = sellado.ancla_de(db, h.lote_id)
    firma = comun.huella_de({"huella": h.huella, "prueba": h.prueba, "raiz": lote.raiz if lote else None})
    return {
        "id": str(h.id),
        "id_blockchain": ancla.cadena if ancla else None,
        "fecha_firma_blockchain": comun.iso(ancla.confirmado_en) if ancla else None,
        "registro_anchor": lote.codigo if lote else None,
        "id_anchor": ancla.id_anchor if ancla else None,
        "estado_anchor": ancla.estado if ancla else (lote.estado if lote else "pendiente"),
        "ruta_pdf": f"/boletos/{h.boleto_id}/comprobante.pdf" if h.boleto_id else None,
        "hash_pdf": h.hash_pdf,
        "altura_block": ancla.altura_block if ancla else None,
        "ruta_ots": f"/verificador/{codigo_publico(h.referencia)}/prueba.ots" if ancla and ancla.ots else None,
        "hash_ots": ancla.hash_ots if ancla else None,
        "firma": firma,
        "created_at": comun.iso(h.calculada_en),
        "updated_at": comun.iso((ancla.confirmado_en or ancla.enviado_en) if ancla else h.calculada_en),
        # columnas de §15.2.9 que viven aquí mientras el núcleo no las tenga (A-09)
        "codigo_hash": h.huella,
        "hash_boleto": h.huella,
        "id_blockchain_boleto": str(h.id),
    }


def comprobar_boleto(db: Session, codigo: str) -> dict[str, Any]:
    """Comprobación en el momento para la autoridad (TA4b): huella recalculada, Merkle y ancla."""
    boleto = boleto_por_codigo(db, codigo)
    h = huella_de_boleto(db, boleto)
    calculada, contenido_ahora = _huella_ahora(db, boleto, h)
    lote = db.get(Lote, h.lote_id) if h.lote_id else None
    rifa = db.get(Rifa, boleto.rifa_id)
    return {
        "boleto": {
            "codigo": codigo_publico(boleto.codigo_verificacion),
            "numero": boleto.numero,
            "titular": boleto.titular_nombre_publico,
            "rifa": rifa.nombre_premio if rifa else None,
            "rifa_codigo": rifa.codigo if rifa else None,
        },
        "huella_coincide": calculada == h.huella,
        "huella_calculada": calculada,
        "huella_sellada": h.huella,
        "diferencias": _diferencias(h.contenido, contenido_ahora) if contenido_ahora else [],
        "prueba_merkle_valida": sellado.prueba_valida(db, h) if lote else None,
        "raiz": lote.raiz if lote else None,
        "sello": sellado.estado_sello(db, h),
        "registro": fila_15_2_11(db, h),
        "comprobado_en": comun.iso(reloj.ahora()),
    }


def boleto_del_usuario(db: Session, boleto_id: uuid.UUID, usuario: Usuario) -> Boleto:
    boleto = db.get(Boleto, boleto_id)
    if boleto is None or boleto.titular_id != usuario.id:
        raise NoEncontrado("No encontramos ese boleto.", "BOLETO_NO_ENCONTRADO")
    return boleto
