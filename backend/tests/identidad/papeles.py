"""Certificados inventados, con el mismo orden y las mismas frases de los reales. Ninguna persona ni empresa existe."""

import io
from datetime import date

import numpy as np
from PIL import Image, ImageFilter
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

HOY = date(2026, 12, 20)
_MESES = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
]


def larga(f: date) -> str:
    return f"{f.day} de {_MESES[f.month - 1]} de {f.year}"


def pdf(paginas: list[list[str]], clave: str | None = None) -> bytes:
    salida = io.BytesIO()
    c = canvas.Canvas(salida, pagesize=letter, encrypt=clave)
    for renglones in paginas:
        c.setFont("Helvetica", 11)
        for i, r in enumerate(renglones):
            for j, trozo in enumerate(r.split("|")):  # «|» separa columnas de una tabla
                c.drawString(60 + j * 130, 730 - i * 20, trozo.strip())
        c.showPage()
    c.save()
    return salida.getvalue()


def foto(documento: bytes, giro: float = 0, borrosa: float = 0) -> bytes:
    """La primera página, como quedaría en una foto del celular."""
    import pypdfium2 as pdfium

    hoja = pdfium.PdfDocument(documento)[0].render(scale=2.6).to_pil().convert("RGB")
    mesa = Image.new("RGB", (hoja.width + 260, hoja.height + 260), (120, 96, 74))
    mesa.paste(hoja, (130, 130))
    mesa = mesa.rotate(giro, fillcolor=(120, 96, 74), resample=Image.Resampling.BICUBIC)
    if borrosa:
        mesa = mesa.filter(ImageFilter.GaussianBlur(borrosa))
    ruido = np.random.default_rng(7).normal(0, 4, (mesa.height, mesa.width, 3))
    mesa = Image.fromarray(np.clip(np.asarray(mesa) + ruido, 0, 255).astype(np.uint8))
    salida = io.BytesIO()
    mesa.save(salida, "JPEG", quality=85)
    return salida.getvalue()


def banco(
    titular: str = "LAURA MARIA RESTREPO GOMEZ",
    documento: str = "Cédula de Ciudadanía No. 1.000.004.821",
    nombre: str = "Banco Ejemplo",
    tipo: str = "Cuenta de Ahorros",
    numero: str = "123-456789-01",
    fecha: date = HOY,
) -> bytes:
    return pdf(
        [
            [
                nombre,
                "NIT 890.000.111-2",
                f"Medellín, {larga(fecha)}",
                "",
                "A QUIEN PUEDA INTERESAR",
                "",
                f"{nombre} S.A. certifica que {titular},",
                f"identificado(a) con {documento}, tiene con nosotros",
                "el siguiente producto:",
                "",
                "Nombre producto | Número producto | Fecha apertura | Estado",
                f"{tipo} | {numero} | 2015/03/02 | ACTIVA",
                "",
                "Esta certificación se expide por solicitud del titular.",
            ]
        ]
    )


def camara(
    razon: str = "MOTOS DEL VALLE S.A.S.",
    nit: str = "900123456-8",
    representante: str = "LAURA MARIA RESTREPO GOMEZ",
    cedula: str = "1.000.004.821",
    fecha: date = HOY,
    completo: bool = True,
) -> bytes:
    primera = [
        "CÁMARA DE COMERCIO DE EJEMPLO",
        "CERTIFICADO DE EXISTENCIA Y REPRESENTACIÓN LEGAL",
        f"Fecha Expedición: {fecha:%d/%m/%Y} - 10:33:02",
        "Recibo No. S000123456, Valor 7200",
        "CÓDIGO DE VERIFICACIÓN aB3dE5fGh7",
        "",
        "NOMBRE, IDENTIFICACIÓN Y DOMICILIO",
        f"Razón social: {razon}",
        f"Nit: {nit}",
        "Domicilio principal: Cali",
        "MATRÍCULA",
        "Matrícula No.: 1012345-16",
        "Fecha de matrícula: 15 de Marzo de 2018",
        "Último año renovado: 2026",
        "Fecha de renovación: 28 de Marzo de 2026",
    ]
    segunda = [
        "REPRESENTACIÓN LEGAL",
        "La representación legal estará a cargo del gerente.",
        "NOMBRAMIENTOS",
        "CARGO | NOMBRE | IDENTIFICACIÓN",
        f"Gerente | {representante} | | C.C. No. {cedula}",
        "REVISORES FISCALES",
        "AUDITORES DE EJEMPLO LTDA | | N.I.T. No. 800999888-2",
    ]
    return pdf([primera, segunda] if completo else [primera])
