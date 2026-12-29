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


CUFE = "a3f5" * 24


def factura(
    comprador: str = "MOTOS DEL VALLE S.A.S.",
    documento: str = "NIT: 900123456-8",
    vendedor: str = "DISTRIBUIDORA DE EJEMPLO S.A.S.",
    nit_vendedor: str = "800.111.222-3",
    producto: str = "MOTOCICLETA YAMAHA MT-03 MODELO 2027",
    serial: str | None = "9FKRH0710T2000123",
    total: int = 32_000_000,
    fecha: date = date(2026, 11, 3),
    rotulo_total: str = "TOTAL A PAGAR",
) -> bytes:
    base = round(total / 1.19)

    def pesos(n: int) -> str:
        return f"{n:,}".replace(",", ".")

    return pdf(
        [
            [
                vendedor,
                f"NIT: {nit_vendedor}",
                "FACTURA ELECTRÓNICA DE VENTA No. FE-1234",
                f"Fecha de emisión: {fecha:%d/%m/%Y}",
                f"Fecha de vencimiento: {fecha:%d/%m}/2027",
                "",
                f"Cliente: {comprador}",
                documento,
                "Dirección: Calle 5 No. 38-25, Cali",
                "",
                "Descripción | | Cant. | Valor",
                f"{producto} | | | {pesos(base)}",
                *([f"Chasis: {serial}"] if serial else []),
                f"Subtotal | {pesos(base)}",
                f"IVA 19 % | {pesos(total - base)}",
                f"{rotulo_total} | $ {pesos(total)},00",
                f"CUFE: {CUFE[:60]}",
                CUFE[60:],
            ]
        ]
    )


def pantalla(renglones: list[str], borrosa: float = 0) -> bytes:
    """Un pantallazo del celular: letra grande sobre fondo claro."""
    from PIL import ImageDraw, ImageFont

    img = Image.new("RGB", (1080, 180 + 92 * len(renglones)), (250, 249, 252))
    d = ImageDraw.Draw(img)
    letra = ImageFont.load_default(44)
    for i, r in enumerate(renglones):
        d.text((90, 110 + 92 * i), r, font=letra, fill=(32, 16, 56))
    if borrosa:
        img = img.filter(ImageFilter.GaussianBlur(borrosa))
    salida = io.BytesIO()
    img.save(salida, "PNG")
    return salida.getvalue()


def billetera(
    valor: str = "$ 100.000,00", numero: str = "300 123 4567", cuando: str = "29 de diciembre de 2026 a las 08:12 a. m."
) -> list[str]:
    return [
        "¡Envío realizado!",
        "Para",
        "Laura Restrepo",
        "¿Cuánto?",
        valor,
        "Número",
        numero,
        "Fecha",
        cuando,
        "Referencia",
        "M12345678",
        "¿De dónde salió la plata?",
        "Disponible",
    ]


def transferencia(estado: str = "¡Transferencia exitosa!", cuenta: str = "Ahorros *8901") -> list[str]:
    return [
        estado,
        "Comprobante No. 0000098765",
        "28 Dic 2026 - 08:12 p. m.",
        "Valor de la transferencia",
        "$ 100.000,00",
        "Costo de la transferencia",
        "$ 7.300,00",
        "Producto destino",
        cuenta,
        "Producto origen",
        "Ahorros *1234",
        "Saldo disponible $ 523.410,00",
    ]


def guia(ciudad: str = "MEDELLIN", fecha: str = "29/12/2026") -> list[str]:
    return [
        "TRANSPORTADORA DE EJEMPLO S.A.S.",
        "Guía No. 2200456789",
        f"Fecha de envío: {fecha}",
        "Remitente: MOTOS DEL VALLE",
        "Destinatario: LAURA RESTREPO",
        f"Ciudad destino: {ciudad}",
        "Contenido: CASCO INTEGRAL",
        "Valor declarado $ 250.000",
    ]
