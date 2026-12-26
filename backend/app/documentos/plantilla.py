"""La hoja de Clover: encabezado, pie, numeración y paso de página.

Dos familias, una sola marca:
- `destacado`: para personas (boleto, comprobantes, pruebas). Bloque de color arriba con lo que más importa.
- `formal`: para firmar, para la autoridad y para reportes. Blanco, gasta poca tinta y deja espacio a los datos.

    doc = Documento("Respaldo de entrega", codigo="RC-00142", estilo="destacado")
    doc.poner(Filas([("Cubre hasta", "$ 32.000.000")]))
    contenido = doc.bytes()

Mismos datos, mismos bytes: el PDF no guarda la hora en que se generó, así su huella se puede comparar.
"""

import io
from collections.abc import Sequence
from contextvars import ContextVar
from typing import Any

from reportlab.lib.colors import Color
from reportlab.pdfbase.pdfdoc import PDFInfo
from reportlab.pdfgen.canvas import Canvas

from app.core.config import obtener_settings
from app.documentos import marca as m
from app.documentos.datos import WEB
from app.documentos.piezas import Pieza, Tabla, Texto, Titulo, escribir, pildora

CARTA = (612.0, 792.0)
MARGEN = 40.0
PIE = 52.0
RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones"


# Encendida solo por `ejemplos`: deja «Datos de ejemplo» al pie de cada hoja.
MUESTRA: ContextVar[bool] = ContextVar("muestra", default=False)


def web() -> str:
    """La dirección que va en los QR: la pública de este entorno (en ensayo nunca apunta a un dominio de verdad)."""
    return WEB if MUESTRA.get() else obtener_settings().url_publica.split("://")[-1].rstrip("/")


class _Hojas(Canvas):
    """Guarda las páginas para poder escribir «Página 1 de 3» al final."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self.hojas: list[dict[str, Any]] = []

    def showPage(self) -> None:
        self.hojas.append(dict(self.__dict__))
        self._startPage()

    def cerrar(self, pie: Any) -> None:
        for i, estado in enumerate(self.hojas, start=1):
            self.__dict__.update(estado)
            pie(self, i, len(self.hojas))
            Canvas.showPage(self)
        Canvas.save(self)


class Documento:
    def __init__(
        self,
        titulo: str,
        codigo: str | None = None,
        *,
        subtitulo: str | None = None,
        estilo: str = "formal",
        protagonista: str | None = None,
        etiqueta: str | None = None,
        estado: str | None = None,
        estado_malo: bool = False,
        emitido: str | None = None,
        verificar: str | None = None,
        horizontal: bool = False,
        juego: bool = False,
        nota_pie: str | None = None,
        exportado_por: str | None = None,
        sin_encabezado: bool = False,
        datos_ocultos: dict[str, str] | None = None,
    ) -> None:
        m.registrar_fuentes()
        self.w, self.h = CARTA[::-1] if horizontal else CARTA
        self.titulo, self.codigo, self.subtitulo = titulo, codigo, subtitulo
        self.protagonista, self.etiqueta = protagonista, etiqueta
        self.estado, self.estado_malo = estado, estado_malo
        self.emitido, self.verificar, self.juego = emitido, verificar, juego
        self.nota_pie, self.exportado_por = nota_pie, exportado_por
        self._salida = io.BytesIO()
        self.c = _Hojas(self._salida, pagesize=(self.w, self.h), invariant=1, pageCompression=1, lang="es-CO")
        self.c.setTitle(f"{titulo} · {codigo}" if codigo else titulo)
        self.c.setAuthor("Clover S.A.S.")
        self.c.setCreator("Clover")
        self.c.setSubject(subtitulo or titulo)
        if datos_ocultos:
            _con_datos_ocultos(self.c, datos_ocultos)
        self.x, self.ancho = MARGEN, self.w - 2 * MARGEN
        self.y = self.h - MARGEN
        self._pagina = 1
        if not sin_encabezado:
            (self._bloque if estilo == "destacado" else self._membrete)()

    # ---- encabezados ----------------------------------------------------------------------------------------

    def _bloque(self) -> None:
        """Bloque Pino con el dato protagonista. Es lo primero que se ve en el celular y en el papel."""
        x, w, arriba = 28.0, self.w - 56, self.h - 28
        prota = self.protagonista or self.codigo or self.titulo
        cuerpo = 38.0
        while m.ancho(prota, m.MONUMENTAL, cuerpo, -0.04) > w - 44 and cuerpo > 18:
            cuerpo -= 1
        sub = Texto(self.subtitulo, 10, m.MENTA) if self.subtitulo else None
        h = 22 + 22 + 26 + 12 + cuerpo + (10 + sub.alto(w - 44) if sub else 0) + 20
        m.esquina_ganadora(self.c, x, arriba, w, h, 20, m.PINO)
        m.logo(self.c, x + 22, arriba - 22, 22, claro=True)
        if self.estado:
            pildora(
                self.c,
                self.estado,
                x + w - 22,
                arriba - 24,
                m.BLANCO if self.estado_malo else m.MENTA,
                m.ALERTA if self.estado_malo else m.PINO,
                "d",
            )
        y = arriba - 22 - 22 - 26
        escribir(self.c, self.etiqueta or self.titulo, x + 22, y - 8, m.FUERTE, 11, color=m.MENTA)
        y -= 12 + cuerpo
        escribir(self.c, prota, x + 22, y + cuerpo * 0.08, m.MONUMENTAL, cuerpo, -0.04, color=m.BLANCO)
        if sub:
            sub.pintar(self.c, x + 22, y - 8, w - 44)
        self.y = arriba - h - 18

    def _membrete(self) -> None:
        """Encabezado claro: logo, código y fecha; título y una línea Pino."""
        arriba = self.h - 34
        m.logo(self.c, self.x, arriba, 21)
        derecha = [t for t in (self.codigo, self.emitido) if t]
        for i, t in enumerate(derecha):
            escribir(
                self.c,
                t,
                self.x,
                arriba - 8 - i * 12,
                m.FUERTE if i == 0 else m.TEXTO,
                9 if i == 0 else 8,
                0,
                "d",
                self.ancho,
                m.NEGRO if i == 0 else m.TERCIARIO,
            )
        y = arriba - 21 - 24
        libre = self.ancho - (130 if self.estado else 0)
        t = Titulo(self.titulo, 23, fuente=m.MONUMENTAL, tracking=-0.035)
        t.pintar(self.c, self.x, y, libre)
        if self.estado:
            pildora(
                self.c,
                self.estado,
                self.x + self.ancho,
                y - 5,
                m.BLANCO if self.estado_malo else m.MENTA,
                m.ALERTA if self.estado_malo else m.PINO,
                "d",
            )
        y -= t.alto(libre) + 2
        if self.subtitulo:
            s = Texto(self.subtitulo, 9.6, m.TERCIARIO)
            s.pintar(self.c, self.x, y, self.ancho)
            y -= s.alto(self.ancho)
        y -= 11
        self.c.setStrokeColor(m.PINO)
        self.c.setLineWidth(1.4)
        self.c.line(self.x, y, self.x + self.ancho, y)
        self.y = y - 16

    def _continuacion(self) -> None:
        arriba = self.h - 30
        a = m.logo(self.c, self.x, arriba, 14, "simbolo")
        escribir(self.c, self.titulo, self.x + a + 8, arriba - 10, m.FUERTE, 8.6, color=m.NEGRO)
        if self.codigo:
            escribir(self.c, self.codigo, self.x, arriba - 10, m.MEDIO, 8.6, 0, "d", self.ancho, m.TERCIARIO)
        self.c.setStrokeColor(m.LINEA)
        self.c.setLineWidth(0.7)
        self.c.line(self.x, arriba - 22, self.x + self.ancho, arriba - 22)
        self.y = arriba - 38

    # ---- contenido ------------------------------------------------------------------------------------------

    @property
    def libre(self) -> float:
        return self.y - PIE

    def pagina(self) -> None:
        self.c.showPage()
        self._pagina += 1
        self._continuacion()

    def poner(self, *piezas: Pieza, aire: float = 12, junto: float = 0) -> None:
        """Pone cada pieza; si no cabe entera, pasa de página. `junto`: lo que debe caber después de ella."""
        for p in piezas:
            if isinstance(p, Tabla):
                self._tabla(p, aire)
                continue
            h = p.alto(self.ancho)
            if h + junto > self.libre and self.libre < self.h - 150:
                self.pagina()
            p.pintar(self.c, self.x, self.y, self.ancho)
            self.y -= h + aire

    def seccion(self, titulo: str, nota: str | None = None, junto: float = 60) -> None:
        t = Titulo(titulo, 13)
        n = Texto(nota, 8.8, m.TERCIARIO) if nota else None
        alto = 4 + t.alto(self.ancho) + (n.alto(self.ancho) + 2 if n else 0)
        if alto + junto > self.libre:
            self.pagina()
        else:
            self.y -= 4
        t.pintar(self.c, self.x, self.y, self.ancho)
        self.y -= t.alto(self.ancho) + 2
        if n:
            n.pintar(self.c, self.x, self.y, self.ancho)
            self.y -= n.alto(self.ancho) + 2
        self.y -= 5

    def _tabla(self, t: Tabla, aire: float) -> None:
        enc = t.alto_encabezado(self.ancho)
        if enc + (t.alto_fila(t.filas[0], self.ancho) if t.filas else 0) > self.libre:
            self.pagina()
        self.y -= t.pintar_encabezado(self.c, self.x, self.y, self.ancho)
        for i, fila in enumerate(t.filas):
            h = t.alto_fila(fila, self.ancho)
            # La última fila viaja con el total, para que no quede solo en otra hoja.
            cola = t.alto_fila(t.total, self.ancho, True) if t.total and i == len(t.filas) - 1 else 0
            if h + cola > self.libre:
                self.pagina()
                self.y -= t.pintar_encabezado(self.c, self.x, self.y, self.ancho)
            self.y -= t.pintar_fila(self.c, fila, self.x, self.y, self.ancho)
        if t.total:
            self.y -= t.pintar_fila(self.c, t.total, self.x, self.y, self.ancho, True)
        self.y -= aire

    def clausulas(self, puntos: Sequence[tuple[str, str]], desde: int = 1) -> None:
        """Texto legal numerado, fácil de citar: «punto 4»."""
        for n, (titulo, cuerpo) in enumerate(puntos, start=desde):
            t, parrafos = Titulo(titulo, 11, tracking=-0.015), [Texto(p, 9.3) for p in cuerpo.split("\n")]
            w = self.ancho - 26
            if t.alto(w) + parrafos[0].alto(w) + 8 > self.libre:
                self.pagina()
            escribir(self.c, str(n), self.x, self.y - 10.2, m.CIFRAS, 11, color=m.PINO)
            t.pintar(self.c, self.x + 26, self.y, w)
            self.y -= t.alto(w) + 3
            for p in parrafos:
                if p.alto(w) > self.libre:
                    self.pagina()
                p.pintar(self.c, self.x + 26, self.y, w)
                self.y -= p.alto(w) + 4
            self.y -= 8

    # ---- salida ---------------------------------------------------------------------------------------------

    def _pie(self, c: Canvas, n: int, total: int) -> None:
        y = 34.0
        c.setStrokeColor(m.LINEA)
        c.setLineWidth(0.7)
        c.line(self.x, y + 8, self.x + self.ancho, y + 8)
        izq = f"Clover S.A.S. · {web()}"
        if self.verificar:
            izq += f" · Compruébalo en {self.verificar}"
        escribir(c, izq, self.x, y - 4, m.MEDIO, 7.4, color=m.PINO)
        escribir(c, f"Página {n} de {total}", self.x, y - 4, m.MEDIO, 7.4, 0, "d", self.ancho, m.PINO)
        segunda = " · ".join(
            t
            for t in (
                RESPONSABLE if self.juego else None,
                f"Exportado por {self.exportado_por}" if self.exportado_por else None,
                self.nota_pie,
                "Datos de ejemplo" if MUESTRA.get() else None,
            )
            if t
        )
        if segunda:
            while m.ancho(segunda, m.TEXTO, 7) > self.ancho:
                segunda = segunda[:-2].rstrip("…") + "…"
            escribir(c, segunda, self.x, y - 14, m.TEXTO, 7, color=m.TERCIARIO)

    def bytes(self) -> bytes:
        self.c.showPage()
        self.c.cerrar(self._pie)
        return self._salida.getvalue()

    @property
    def paginas(self) -> int:
        return self._pagina


def _con_datos_ocultos(c: Canvas, datos: dict[str, str]) -> None:
    """Mete pares «/Clave (valor)» en la ficha del PDF: con ellos el verificador recalcula la huella del boleto."""

    class Ficha(PDFInfo):
        def format(self, document: Any) -> bytes:  # type: ignore[override]
            crudo: bytes = super().format(document)
            corte = crudo.rindex(b">>")
            extra = b"".join(f" /{k} ({v})".encode("ascii") for k, v in datos.items())
            return crudo[:corte] + extra + b"\n" + crudo[corte:]

    viejo = c._doc.info
    nuevo = Ficha()
    nuevo.__dict__.update(viejo.__dict__)
    c._doc.info = nuevo


def color_estado(malo: bool) -> Color:
    return m.ALERTA if malo else m.PINO
