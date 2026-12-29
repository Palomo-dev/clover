"""La marca 2026 llevada al papel: colores, fuentes, logo y la Esquina Ganadora.

Todo documento que genera Clover sale de aquí. Si cambia un color o el logo, cambia en todos.
Los valores son los mismos de `packages/tokens`; las fuentes van incrustadas en cada PDF.
"""

import re
from functools import lru_cache
from pathlib import Path

from reportlab.lib.colors import Color, HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

CARPETA = Path(__file__).parent

TREBOL = HexColor("#00B86B")  # protagonista: siempre con texto negro
PINO = HexColor("#063D27")  # autoridad: texto blanco o menta
MENTA = HexColor("#B8F5D4")  # sellos y estados verificados
MENTA_SUAVE = HexColor("#E6FBF0")
NEGRO = HexColor("#000000")
BLANCO = HexColor("#FFFFFF")
TERCIARIO = HexColor("#5D6A64")
SUPERFICIE = HexColor("#F3F6F4")
LINEA = HexColor("#DDE5E1")
ALERTA = HexColor("#E11D48")  # solo fallos y pérdidas
AMARILLO = HexColor("#FFB800")

TEXTO, MEDIO, FUERTE = "CloverTexto", "CloverTexto-Medium", "CloverTexto-Fuerte"
AIRE_PALABRA = 0.085
CIFRAS, TITULO, MONUMENTAL = "CloverCifras", "CloverTitulo", "CloverMonumental"

_ARCHIVOS = {
    TEXTO: "CloverTexto-Regular.ttf",
    MEDIO: "CloverTexto-Medium.ttf",
    FUERTE: "CloverTexto-SemiBold.ttf",
    CIFRAS: "CloverCifras-Bold.ttf",
    TITULO: "CloverTitulo-Bold.ttf",
    MONUMENTAL: "CloverTitulo-ExtraBold.ttf",
}


@lru_cache(maxsize=1)
def registrar_fuentes() -> None:
    for nombre, archivo in _ARCHIVOS.items():
        pdfmetrics.registerFont(TTFont(nombre, str(CARPETA / "fuentes" / archivo)))
    pdfmetrics.registerFontFamily(TEXTO, normal=TEXTO, bold=FUERTE, italic=TEXTO, boldItalic=FUERTE)


def ancho(texto: str, fuente: str, cuerpo: float, tracking: float = 0) -> float:
    """Con letras apretadas, el espacio entre palabras se ensancha un poco para que no se peguen."""
    aire = texto.count(" ") + texto.count("\u00a0") if tracking < 0 else 0
    return (
        pdfmetrics.stringWidth(texto, fuente, cuerpo)
        + tracking * cuerpo * max(0, len(texto) - 1)
        + aire * AIRE_PALABRA * cuerpo
    )


@lru_cache(maxsize=4)
def _logo(cual: str) -> tuple[float, float, list[tuple[str, list[tuple[str, list[float]]]]]]:
    svg = (CARPETA / "logos" / f"{cual}.svg").read_text(encoding="utf-8")
    caja = [float(x) for x in re.search(r'viewBox="([^"]+)"', svg)[1].split()]  # type: ignore[index]
    trazos = []
    for color, d in re.findall(r'<path[^>]*fill="([^"]+)"[^>]*d="([^"]+)"', svg):
        ordenes = [
            (letra, [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", numeros)])
            for letra, numeros in re.findall(r"([MLQZ])([^MLQZ]*)", d)
        ]
        trazos.append((color, ordenes))
    return caja[2], caja[3], trazos


def logo(c: Canvas, x: float, y: float, alto: float, cual: str = "horizontal", claro: bool = False) -> float:
    """Dibuja el logo con la esquina superior izquierda en (x, y). `claro`: sobre Pino. Devuelve su ancho."""
    _, _, trazos = _logo(cual)
    # El lienzo del logo trae aire alrededor: se recorta para alinear con el texto.
    xs = [n for _, os in trazos for _, ns in os for n in ns[0::2]]
    ys = [n for _, os in trazos for _, ns in os for n in ns[1::2]]
    x0, y0, escala = min(xs), min(ys), alto / (max(ys) - min(ys))
    for color, ordenes in trazos:
        p = c.beginPath()
        ax = ay = 0.0
        for letra, n in ordenes:
            if letra == "Z":
                p.close()
                continue
            for i in range(0, len(n), 4 if letra == "Q" else 2):
                pts = [
                    (x + (n[i + k] - x0) * escala, y - (n[i + k + 1] - y0) * escala)
                    for k in range(0, 4 if letra == "Q" else 2, 2)
                ]
                if letra == "M" and i == 0:
                    p.moveTo(*pts[0])
                elif letra == "Q":  # cuadrática a cúbica
                    (qx, qy), (bx, by) = pts
                    p.curveTo(
                        ax + 2 / 3 * (qx - ax),
                        ay + 2 / 3 * (qy - ay),
                        bx + 2 / 3 * (qx - bx),
                        by + 2 / 3 * (qy - by),
                        bx,
                        by,
                    )
                else:
                    p.lineTo(*pts[0])
                ax, ay = pts[-1]
        relleno = HexColor(color)
        c.setFillColor(BLANCO if claro and color == "#000000" else relleno)
        c.drawPath(p, stroke=0, fill=1, fillMode=0)
    return (max(xs) - x0) * escala


def esquina_ganadora(
    c: Canvas,
    x: float,
    y: float,
    w: float,
    h: float,
    radio: float = 12,
    fondo: Color | None = None,
    borde: Color | None = None,
    grosor: float = 0.7,
) -> None:
    """La forma de la marca: tres esquinas redondas y la superior derecha recta. (x, y) es la esquina de arriba."""
    r = min(radio, w / 2, h / 2)
    k = r * 0.4477
    p = c.beginPath()
    p.moveTo(x + r, y)
    p.lineTo(x + w, y)
    p.lineTo(x + w, y - h + r)
    p.curveTo(x + w, y - h + k, x + w - k, y - h, x + w - r, y - h)
    p.lineTo(x + r, y - h)
    p.curveTo(x + k, y - h, x, y - h + k, x, y - h + r)
    p.lineTo(x, y - r)
    p.curveTo(x, y - k, x + k, y, x + r, y)
    p.close()
    if fondo is not None:
        c.setFillColor(fondo)
    if borde is not None:
        c.setStrokeColor(borde)
        c.setLineWidth(grosor)
    c.drawPath(p, stroke=int(borde is not None), fill=int(fondo is not None))
