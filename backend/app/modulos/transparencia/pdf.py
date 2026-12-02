"""PDF del boleto (§7.2: verificar «cargando o arrastrando el boleto en formato PDF»).

El núcleo todavía no genera un PDF del boleto. Este módulo genera uno mínimo, sin dependencias y **determinista**
(mismos datos → mismos bytes), para que `hash_pdf` (§15.2.11) sea estable. Lleva:
- el texto visible del comprobante (§6.1 en lo que el núcleo ya tiene) y el enlace del verificador (lo que va en el QR);
- en el diccionario de información del PDF, el contenido canónico con que se calculó la huella (`/CloverContenido`) y
  los datos visibles (`/CloverVisible`), en base64. Así el verificador recalcula la huella desde el archivo y, si no
  coincide, muestra qué dato cambió (TC2c).

No dibuja el QR (no hay biblioteca de QR en el backend): escribe su contenido; las apps lo dibujan.
"""

import base64
import json
import re
from typing import Any

from app.modulos.transparencia.comun import canonico

_RE_META = re.compile(rb"/(CloverContenido|CloverVisible|CloverVersion) \(([A-Za-z0-9+/=._-]*)\)")


def _texto_pdf(s: str) -> bytes:
    limpio = s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return limpio.encode("cp1252", errors="replace")


def generar(lineas: list[str], contenido: dict[str, Any], visible: dict[str, Any], version: str) -> bytes:
    flujo = [b"BT", b"/F1 16 Tf", b"56 790 Td", b"20 TL"]
    primera = True
    for linea in lineas:
        if not primera:
            flujo.append(b"T*")
        flujo.append(b"(" + _texto_pdf(linea) + b") Tj")
        if primera:
            flujo.append(b"/F1 11 Tf")
            primera = False
    flujo.append(b"ET")
    cuerpo = b"\n".join(flujo)
    meta_contenido = base64.b64encode(canonico(contenido)).decode()
    meta_visible = base64.b64encode(canonico(visible)).decode()
    objetos = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> "
        b"/Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Length " + str(len(cuerpo)).encode() + b" >>\nstream\n" + cuerpo + b"\nendstream",
        (
            b"<< /Title (Boleto Clover) /Producer (Clover transparencia) /CloverVersion ("
            + version.encode()
            + b") /CloverContenido ("
            + meta_contenido.encode()
            + b") /CloverVisible ("
            + meta_visible.encode()
            + b") >>"
        ),
    ]
    salida = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    posiciones = []
    for i, obj in enumerate(objetos, start=1):
        posiciones.append(len(salida))
        salida += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    inicio_xref = len(salida)
    salida += f"xref\n0 {len(objetos) + 1}\n".encode() + b"0000000000 65535 f \n"
    for p in posiciones:
        salida += f"{p:010d} 00000 n \n".encode()
    salida += (
        f"trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n{inicio_xref}\n%%EOF\n".encode()
    )
    return bytes(salida)


def leer(datos: bytes) -> dict[str, Any] | None:
    """Datos de verificación de un PDF de boleto de Clover, o None si no los tiene."""
    if not datos.startswith(b"%PDF"):
        return None
    encontrados: dict[str, bytes] = {}
    for clave, valor in _RE_META.findall(datos):
        encontrados[clave.decode()] = valor
    if "CloverContenido" not in encontrados:
        return None
    try:
        contenido = json.loads(base64.b64decode(encontrados["CloverContenido"], validate=True))
        visible = (
            json.loads(base64.b64decode(encontrados["CloverVisible"], validate=True))
            if "CloverVisible" in encontrados
            else {}
        )
    except (ValueError, json.JSONDecodeError):
        return None
    if not isinstance(contenido, dict):
        return None
    return {
        "contenido": contenido,
        "visible": visible if isinstance(visible, dict) else {},
        "version": encontrados.get("CloverVersion", b"").decode(errors="replace"),
    }
