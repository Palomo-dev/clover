"""Los archivos que no son PDF: nombres, CSV, Excel, JSON y paquetes ZIP.

Nombre de todo archivo: `clover-<qué es>-<código>[-<fecha>].<ext>`, en minúsculas, sin tildes ni espacios.
Así se ordenan solos en una carpeta y se sabe qué son sin abrirlos.

- CSV: para cargar en otro sistema. Primera fila, los nombres de columna; una fila por registro; coma; UTF-8.
  Fechas ISO con zona, plata en pesos enteros sin puntos.
- Excel: para leer y filtrar. Con la marca, encabezado fijo, filtros y una hoja «Acerca de».
- JSON: para comprobar. Orden fijo de claves, para que la huella siempre dé lo mismo.
- ZIP: para entregar varios archivos juntos, con un índice en PDF y las huellas de todos.
"""

import csv
import hashlib
import io
import json
import re
import unicodedata
import zipfile
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from openpyxl import Workbook
from openpyxl.drawing.image import Image
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.properties import PageSetupProperties

from app.documentos.marca import CARPETA
from app.documentos.plantilla import web

PDF, CSV, JSON, ZIP = "application/pdf", "text/csv; charset=utf-8", "application/json", "application/zip"
EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def nombre(que: str, *partes: str | date | None, ext: str) -> str:
    trozos = ["clover", que, *(p.isoformat()[:10] if isinstance(p, date) else p for p in partes if p)]
    t = unicodedata.normalize("NFKD", "-".join(trozos)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-") + "." + ext


@dataclass(frozen=True)
class Campo:
    """Una columna: `clave` para el CSV, `titulo` para Excel y PDF, `tipo` texto | pesos | numero | fecha | hora."""

    clave: str
    titulo: str
    tipo: str = "texto"
    ancho: float = 18


def _crudo(v: Any) -> Any:
    if v is None:
        return ""
    if isinstance(v, bool):
        return "si" if v else "no"
    if isinstance(v, date | datetime):
        return v.isoformat()
    if isinstance(v, int | float):
        return v
    t = str(v)
    # Que una hoja de cálculo no lo tome como fórmula.
    return "'" + t if t[:1] in ("=", "+", "-", "@", "\t", "\r") else t


def a_csv(campos: Sequence[Campo], filas: Sequence[dict[str, Any]]) -> bytes:
    b = io.StringIO()
    w = csv.writer(b, lineterminator="\r\n")
    w.writerow([k.clave for k in campos])
    for f in filas:
        w.writerow([_crudo(f.get(k.clave)) for k in campos])
    return ("\ufeff" + b.getvalue()).encode("utf-8")


def huella_datos(campos: Sequence[Campo], filas: Sequence[dict[str, Any]]) -> str:
    """La misma para el PDF, el Excel y el CSV de un reporte: prueba que los tres traen los mismos datos."""
    h = hashlib.sha256()
    for f in filas:
        h.update(json.dumps([_crudo(f.get(k.clave)) for k in campos], ensure_ascii=False).encode())
    return h.hexdigest()


def a_json(datos: Any) -> bytes:
    return (json.dumps(datos, ensure_ascii=False, sort_keys=True, indent=2, default=str) + "\n").encode("utf-8")


_FORMATO = {"pesos": '"$" #,##0;[Red]"-$" #,##0', "numero": "#,##0", "fecha": "dd/mm/yyyy", "hora": "dd/mm/yyyy hh:mm"}
_PINO, _MENTA, _SUPERFICIE, _LINEA = "063D27", "B8F5D4", "F3F6F4", "DDE5E1"


def a_excel(
    titulo: str,
    campos: Sequence[Campo],
    filas: Sequence[dict[str, Any]],
    *,
    subtitulo: str = "",
    acerca: Sequence[tuple[str, str]] = (),
    totales: Sequence[str] = (),
) -> bytes:
    libro = Workbook()
    h = libro.active
    h.title = re.sub(r"[\[\]:*?/\\]", " ", titulo)[:31]
    h.sheet_view.showGridLines = False
    h.sheet_properties.tabColor = _PINO
    n = max(len(campos), 1)
    for fila, alto in ((1, 30), (2, 24), (3, 18), (4, 8), (5, 26)):
        h.row_dimensions[fila].height = alto
    logo = Image(str(CARPETA / "logos" / "horizontal.png"))
    logo.height, logo.width = 26, round(26 * logo.width / logo.height)
    h.add_image(logo, "A1")
    h["A2"], h["A3"] = titulo, subtitulo
    h["A2"].font = Font(name="Calibri", size=16, bold=True, color="000000")
    h["A3"].font = Font(name="Calibri", size=10, color="5D6A64")
    raya = Border(bottom=Side(style="thin", color=_LINEA))
    for i, k in enumerate(campos, 1):
        c = h.cell(5, i, k.titulo)
        derecha = k.tipo in ("pesos", "numero")
        c.font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=_PINO)
        c.alignment = Alignment(
            horizontal="right" if derecha else "left", vertical="center", wrap_text=True, indent=0 if derecha else 1
        )
        h.column_dimensions[get_column_letter(i)].width = k.ancho + 2
        for j, f in enumerate(filas, 6):
            v = f.get(k.clave)
            if isinstance(v, datetime) and v.tzinfo:
                v = v.replace(tzinfo=None)  # Excel no guarda la zona; la hora ya viene en la de Colombia
            elif k.tipo == "texto" or isinstance(v, str):
                v = _crudo(v)
            x = h.cell(j, i, v)
            x.font = Font(name="Calibri", size=11)
            x.border = raya
            x.alignment = Alignment(
                horizontal="right" if derecha else "left",
                vertical="top",
                wrap_text=k.ancho >= 34,
                indent=0 if derecha else 1,
            )
            if k.tipo in _FORMATO:
                x.number_format = _FORMATO[k.tipo]
    ultima = 5 + len(filas)
    if totales and filas:
        for i, k in enumerate(campos, 1):
            c = h.cell(ultima + 1, i)
            c.fill = PatternFill("solid", fgColor=_MENTA)
            c.font = Font(name="Calibri", size=11, bold=True)
            if i == 1:
                c.value = "Total"
                c.alignment = Alignment(indent=1)
            if k.clave in totales:
                letra = get_column_letter(i)
                c.value = f"=SUBTOTAL(9,{letra}6:{letra}{ultima})"  # suma solo lo que deja ver el filtro
                c.number_format = _FORMATO[k.tipo]
                c.alignment = Alignment(horizontal="right")
    h.freeze_panes = "A6"
    h.auto_filter.ref = f"A5:{get_column_letter(n)}{max(ultima, 5)}"
    h.print_title_rows = "5:5"
    h.page_setup.orientation = "landscape"
    h.page_setup.paperSize = h.PAPERSIZE_LETTER
    h.page_setup.fitToWidth, h.page_setup.fitToHeight = 1, 0
    h.sheet_properties.pageSetUpPr.fitToPage = True
    h.oddFooter.left.text, h.oddFooter.right.text = f"Clover S.A.S. · {web()}", "Página &P de &N"
    a = libro.create_sheet("Acerca de")
    a.sheet_view.showGridLines = False
    a.column_dimensions["A"].width, a.column_dimensions["B"].width = 28, 84
    a["A1"] = "Acerca de este archivo"
    a["A1"].font = Font(name="Calibri", size=16, bold=True)
    a.page_setup.paperSize = a.PAPERSIZE_LETTER
    a.page_setup.orientation = "landscape"
    a.page_setup.fitToWidth, a.page_setup.fitToHeight = 1, 0
    a.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    datos = [
        ("Reporte", titulo),
        ("Registros", str(len(filas))),
        *acerca,
        ("Huella de los datos (SHA-256)", huella_datos(campos, filas)),
    ]
    for j, (k1, v1) in enumerate(datos, 3):
        a.cell(j, 1, k1).font = Font(name="Calibri", size=11, color="5D6A64")
        a.cell(j, 2, v1).font = Font(name="Calibri", size=11, bold=True)
        a.cell(j, 2).alignment = Alignment(wrap_text=True, vertical="top")
    libro.properties.creator, libro.properties.title = "Clover S.A.S.", titulo
    s = io.BytesIO()
    libro.save(s)
    return s.getvalue()


def a_zip(archivos: Sequence[tuple[str, bytes]], leeme: str) -> bytes:
    """Paquete con `LEEME.txt` y `huellas.txt` (formato de `sha256sum -c`, para comprobarlo todo de una vez)."""
    huellas = "".join(f"{hashlib.sha256(d).hexdigest()}  {n}\n" for n, d in archivos)
    s = io.BytesIO()
    with zipfile.ZipFile(s, "w", zipfile.ZIP_DEFLATED) as z:
        for n, d in [("LEEME.txt", leeme.encode("utf-8")), *archivos, ("huellas.txt", huellas.encode())]:
            info = zipfile.ZipInfo(n, date_time=(2026, 1, 1, 0, 0, 0))  # fecha fija: mismos datos, mismo paquete
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, d)
    return s.getvalue()
