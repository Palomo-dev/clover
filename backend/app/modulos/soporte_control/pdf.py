"""PDF mínimo, sin dependencias nuevas (docs/backend-modulos.md §9 pide no instalar nada a mano).

Genera documentos de texto y tablas en A4 horizontal con las fuentes estándar Helvetica y Helvetica-Bold
(codificación WinAnsi: tildes, eñes, «», $ y … salen bien). Cada página lleva la marca de agua y el pie.
Suficiente para reportes de fiscalización, el acta del resultado y la bitácora; no pretende maquetar.

    doc = DocumentoPdf(titulo="Fiscalización · Rifas", marca_agua="fiscal.01 · 04/12/2026 10:42", pie="Huella …")
    doc.parrafo("Datos al 04/12/2026 10:42")
    doc.tabla([("Id", 70, "i"), ("Valor", 90, "d")], [["RF-00142", "$ 80.000.000"]])
    contenido: bytes = doc.bytes()
"""

ANCHO, ALTO = 842.0, 595.0  # A4 horizontal, en puntos
MARGEN = 36.0
# Anchos aproximados de Helvetica por carácter (en milésimas del tamaño): suficientes para cortar celdas.
_ANGOSTOS = set("iIjlrtf.,:;'|!()[]{} ")
_ANCHOS = set("mwMW@%")


def _ancho(texto: str, tamano: float) -> float:
    total = 0.0
    for c in texto:
        if c in _ANGOSTOS:
            total += 0.30
        elif c in _ANCHOS:
            total += 0.85
        elif c.isupper() or c.isdigit():
            total += 0.62
        else:
            total += 0.52
    return total * tamano


def _cortar(texto: str, ancho: float, tamano: float) -> str:
    if _ancho(texto, tamano) <= ancho:
        return texto
    while texto and _ancho(texto + "…", tamano) > ancho:
        texto = texto[:-1]
    return texto + "…"


def _partir(texto: str, ancho: float, tamano: float) -> list[str]:
    lineas: list[str] = []
    for parrafo in texto.split("\n"):
        actual = ""
        for palabra in parrafo.split(" "):
            prueba = f"{actual} {palabra}".strip()
            if _ancho(prueba, tamano) <= ancho or not actual:
                actual = prueba
            else:
                lineas.append(actual)
                actual = palabra
        lineas.append(actual)
    return lineas


def _cadena(texto: str) -> str:
    crudo = texto.encode("cp1252", errors="replace").decode("latin-1")
    return "(" + crudo.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)") + ")"


class DocumentoPdf:
    def __init__(self, titulo: str, marca_agua: str, pie: str = "") -> None:
        self.titulo_documento = titulo
        self.marca_agua = marca_agua
        self.pie = pie
        self._paginas: list[list[str]] = []
        self._y = 0.0
        self._nueva_pagina()

    # ---- primitivas ---------------------------------------------------------------------------------------

    def _nueva_pagina(self) -> None:
        self._paginas.append([])
        self._y = ALTO - MARGEN
        self._texto(MARGEN, self._y, self.titulo_documento, 14, negrita=True)
        self._y -= 24

    def _texto(self, x: float, y: float, texto: str, tamano: float, negrita: bool = False, gris: float = 0) -> None:
        fuente = "F2" if negrita else "F1"
        self._paginas[-1].append(
            f"BT {gris:.2f} g /{fuente} {tamano:.1f} Tf 1 0 0 1 {x:.1f} {y:.1f} Tm {_cadena(texto)} Tj ET"
        )

    def _linea(self, x1: float, y1: float, x2: float, y2: float, grosor: float = 0.5) -> None:
        self._paginas[-1].append(f"{grosor:.2f} w 0 G {x1:.1f} {y1:.1f} m {x2:.1f} {y2:.1f} l S")

    def _espacio(self, alto: float) -> None:
        if self._y - alto < MARGEN + 24:
            self._nueva_pagina()

    # ---- contenido ----------------------------------------------------------------------------------------

    def subtitulo(self, texto: str) -> None:
        self._espacio(22)
        self._y -= 6
        self._texto(MARGEN, self._y, texto, 11, negrita=True)
        self._y -= 16

    def parrafo(self, texto: str, tamano: float = 9, gris: float = 0) -> None:
        for linea in _partir(texto, ANCHO - 2 * MARGEN, tamano):
            self._espacio(tamano + 4)
            self._texto(MARGEN, self._y, linea, tamano, gris=gris)
            self._y -= tamano + 4

    def datos(self, pares: list[tuple[str, str]], tamano: float = 9) -> None:
        """Lista de «rótulo: valor» en dos columnas de texto."""
        for rotulo, valor in pares:
            lineas = _partir(str(valor), ANCHO - 2 * MARGEN - 200, tamano)
            self._espacio((tamano + 4) * len(lineas))
            self._texto(MARGEN, self._y, _cortar(rotulo, 190, tamano), tamano, negrita=True)
            for i, linea in enumerate(lineas):
                self._texto(MARGEN + 200, self._y, linea, tamano)
                if i < len(lineas) - 1:
                    self._y -= tamano + 4
            self._y -= tamano + 4

    def tabla(self, columnas: list[tuple[str, float, str]], filas: list[list[str]], tamano: float = 7.5) -> None:
        """`columnas`: (título, ancho en puntos, «i» izquierda | «d» derecha). Las celdas largas se cortan con «…»."""
        total = sum(c[1] for c in columnas)
        escala = min(1.0, (ANCHO - 2 * MARGEN) / total) if total else 1.0
        anchos = [c[1] * escala for c in columnas]
        alto_fila = tamano + 5

        def encabezado() -> None:
            self._espacio(alto_fila * 2)
            x = MARGEN
            for (titulo, _, alin), ancho in zip(columnas, anchos, strict=True):
                t = _cortar(titulo, ancho - 4, tamano)
                tx = x + ancho - 2 - _ancho(t, tamano) if alin == "d" else x + 2
                self._texto(tx, self._y, t, tamano, negrita=True)
                x += ancho
            self._linea(MARGEN, self._y - 3, MARGEN + sum(anchos), self._y - 3, 0.8)
            self._y -= alto_fila

        encabezado()
        for fila in filas:
            if self._y - alto_fila < MARGEN + 24:
                self._nueva_pagina()
                encabezado()
            x = MARGEN
            for (_, _, alin), ancho, celda in zip(columnas, anchos, fila, strict=False):
                t = _cortar(str(celda if celda is not None else ""), ancho - 4, tamano)
                tx = x + ancho - 2 - _ancho(t, tamano) if alin == "d" else x + 2
                self._texto(tx, self._y, t, tamano)
                x += ancho
            self._y -= alto_fila
        self._y -= 4

    # ---- salida -------------------------------------------------------------------------------------------

    def bytes(self) -> bytes:
        total = len(self._paginas)
        objetos: list[bytes] = []
        # 1 catálogo, 2 páginas, 3 Helvetica, 4 Helvetica-Bold, luego (página, contenido) por cada hoja.
        ids_paginas = [5 + 2 * i for i in range(total)]
        objetos.append(b"<< /Type /Catalog /Pages 2 0 R >>")
        kids = " ".join(f"{i} 0 R" for i in ids_paginas)
        objetos.append(f"<< /Type /Pages /Kids [{kids}] /Count {total} >>".encode())
        for base in ("Helvetica", "Helvetica-Bold"):
            objetos.append(f"<< /Type /Font /Subtype /Type1 /BaseFont /{base} /Encoding /WinAnsiEncoding >>".encode())
        for n, comandos in enumerate(self._paginas, start=1):
            marca = f"q 0.88 g BT /F2 30 Tf 0.866 0.5 -0.5 0.866 150 90 Tm {_cadena(self.marca_agua)} Tj ET Q"
            pie = (
                f"BT 0.35 g /F1 7 Tf 1 0 0 1 {MARGEN:.1f} 18 Tm "
                f"{_cadena(_cortar(f'Página {n} de {total} · {self.pie}', ANCHO - 2 * MARGEN, 7))} Tj ET"
            )
            flujo = "\n".join([marca, *comandos, pie]).encode("latin-1")
            id_contenido = ids_paginas[n - 1] + 1
            objetos.append(
                (
                    f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {ANCHO:.0f} {ALTO:.0f}] "
                    f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {id_contenido} 0 R >>"
                ).encode()
            )
            objetos.append(b"<< /Length %d >>\nstream\n" % len(flujo) + flujo + b"\nendstream")
        salida = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        posiciones = []
        for i, obj in enumerate(objetos, start=1):
            posiciones.append(len(salida))
            salida += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
        inicio_xref = len(salida)
        salida += f"xref\n0 {len(objetos) + 1}\n0000000000 65535 f \n".encode()
        for p in posiciones:
            salida += f"{p:010d} 00000 n \n".encode()
        salida += f"trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R >>\nstartxref\n{inicio_xref}\n%%EOF\n".encode()
        return bytes(salida)
