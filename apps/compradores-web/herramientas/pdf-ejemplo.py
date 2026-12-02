"""Genera los PDF de ejemplo de public/ejemplo/ (documentos marcados como de ejemplo, sin datos reales).

Uso: python herramientas/pdf-ejemplo.py
"""
import pathlib

DOCS = {
    'acta-entrega': 'Acta de entrega del premio',
    'acta-sorteo': 'Acta del sorteo',
    'autorizaciones': 'Autorizaciones de tratamiento de datos',
    'declaracion-jurada': 'Formato de declaración jurada',
    'derechos': 'Comprobante de pago de derechos',
    'factura': 'Factura del premio',
    'poliza': 'Póliza de cumplimiento',
    'resolucion': 'Resolución de autorización',
    'terminos': 'Términos y condiciones',
    'tratamiento-de-datos': 'Política de tratamiento de datos',
    # Verificador (TC2): el boleto 0427 de las mesas y una copia alterada (0472) para «el PDF no coincide».
    'boleto-0427': 'Boleto 0427 · Moto Yamaha MT-03 2027 · CLV-0427-7KQ2',
    'boleto-0472': 'Boleto 0472 · Moto Yamaha MT-03 2027 · CLV-0427-7KQ2',
}


def esc(texto: str) -> bytes:
    b = texto.encode('cp1252')
    return b.replace(b'\x5c', b'\x5c\x5c').replace(b'(', b'\x5c(').replace(b')', b'\x5c)')


def pdf(titulo: str) -> bytes:
    lineas = [
        (titulo, 18, 750),
        ('Documento de ejemplo de Clover.', 12, 720),
        ('No es un documento real: sirve para probar la web en el entorno de ensayo.', 12, 702),
    ]
    cont = b''.join(b'BT /F1 %d Tf 72 %d Td (%s) Tj ET\n' % (t, y, esc(x)) for x, t, y in lineas)
    objs = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
        b'<< /Length %d >>\nstream\n' % len(cont) + cont + b'endstream',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ]
    out = b'%PDF-1.4\n'
    offs = []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        out += b'%d 0 obj\n' % i + o + b'\nendobj\n'
    xref = len(out)
    out += b'xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1)
    out += b''.join(b'%010d 00000 n \n' % o for o in offs)
    out += b'trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, xref)
    return out


if __name__ == '__main__':
    destino = pathlib.Path(__file__).resolve().parents[1] / 'public' / 'ejemplo'
    destino.mkdir(parents=True, exist_ok=True)
    for nombre, titulo in DOCS.items():
        (destino / f'{nombre}.pdf').write_bytes(pdf(titulo))
    print(f'{len(DOCS)} PDF en {destino}')
