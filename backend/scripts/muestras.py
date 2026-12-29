"""Documentos de muestra para la siembra: un PDF de verdad que se abre, no solo un nombre de archivo.

La factura, la prueba de propiedad y la resolución son de terceros; aquí hay una hoja que dice que es una muestra.
"""

import io
import tempfile
from datetime import datetime

from reportlab.lib.pagesizes import LETTER
from reportlab.pdfgen.canvas import Canvas
from sqlalchemy.orm import Session

from app.documentos import marca
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.operador.modelos import EstadoTramite, TipoTramite, TramiteOperador
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifas.modelos import Rifa
from app.modulos.rifas.reglas import PagoPrevio

NOMBRES = {
    "factura": "Factura del premio",
    "propiedad": "Prueba de propiedad del premio",
    "resolucion": "Resolución de autorización",
    "poliza": "Póliza del premio",
}


def _pdf(titulo: str, lineas: list[str]) -> bytes:
    marca.registrar_fuentes()
    salida = io.BytesIO()
    c = Canvas(salida, pagesize=LETTER)
    c.setTitle(titulo)
    c.setFont(marca.FUERTE, 20)
    c.drawString(72, 700, titulo)
    c.setFont(marca.TEXTO, 12)
    for i, linea in enumerate(["Documento de muestra. No tiene validez.", *lineas]):
        c.drawString(72, 668 - 20 * i, linea)
    c.save()
    return salida.getvalue()


def documento(db: Session, dueno: Usuario, tipo: str, r: Rifa, *lineas: str) -> str:
    """Sube la hoja de muestra y devuelve su referencia ARC-…"""
    contenido = _pdf(NOMBRES[tipo], [f"Rifa {r.codigo}", *lineas])
    proposito = PropositoArchivo.POLIZA if tipo == "poliza" else PropositoArchivo.EVIDENCIA
    with tempfile.TemporaryFile() as tmp:
        tmp.write(contenido)
        nombre = f"{tipo}-{r.codigo.lower()}.pdf"
        return archivos.subir(db, dueno, proposito, nombre, tmp, len(contenido)).referencia


def pago_previo(db: Session, r: Rifa, previo: PagoPrevio, cuando: datetime, comprobante: str) -> None:
    """El pago previo de una rifa autorizada: el pago aprobado, lo que queda en la rifa y su asiento. Nunca en una
    «Verificada por Clover», que no paga derechos ni póliza."""
    referencia = f"PG-MUESTRA-{r.codigo[-5:]}"
    pago = Pago(
        referencia=referencia,
        tipo=TipoPago.PAGO_PREVIO_RIFA,
        estado=EstadoPago.APROBADO,
        monto=previo.total,
        medio="pse",
        pagador_id=r.rifador_id,
        rifa_id=r.id,
        pasarela="simulada",
        referencia_pasarela=f"SIM-{referencia}",
        detalle={"derechos": previo.derechos, "comision": previo.comision, "poliza": previo.poliza},
        creado_en=cuando,
        resuelto_en=cuando,
    )
    db.add(pago)
    r.derechos_pagados, r.comision_pagada, r.poliza_pagada = previo.derechos, previo.comision, previo.poliza
    r.comprobante_derechos = comprobante
    r.pago_previo_referencia = referencia
    db.flush()
    pagos.asentar(
        db,
        f"Pago previo de {r.codigo}",
        [
            ("pasarela_por_cobrar", previo.total, 0),
            ("derechos_por_pagar_operador", 0, previo.derechos),
            ("comision_cobrada_anticipada", 0, previo.comision),
            ("poliza_por_pagar_aseguradora", 0, previo.poliza),
        ],
        rifa_id=r.id,
        pago_id=pago.id,
    )


def resolucion(db: Session, r: Rifa, quien: Usuario) -> None:
    """El trámite respondido de una rifa autorizada, con la resolución adjunta como la sube el equipo en A5."""
    ref = documento(db, quien, "resolucion", r, f"Número: {r.numero_autorizacion}")
    fecha = r.autorizada_en.date().isoformat() if r.autorizada_en else None
    db.add(
        TramiteOperador(
            modo=r.modo_operador,
            tipo=TipoTramite.RADICAR_RIFA,
            rifa_id=r.id,
            rifador_id=r.rifador_id,
            estado=EstadoTramite.APROBADO,
            radicado=r.radicado,
            numero_autorizacion=r.numero_autorizacion,
            respuesta={"tipo": "autorizada", "fecha_resolucion": fecha, "documento_ref": ref},
            mensaje="Autorizada",
            respondido_en=r.autorizada_en,
        )
    )
    db.flush()
