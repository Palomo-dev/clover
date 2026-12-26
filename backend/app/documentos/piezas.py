"""Piezas con que se arma cualquier documento de Clover.

Cada pieza sabe cuánto mide (`alto`) y cómo se pinta (`pintar`), así que se pueden meter unas dentro de otras y el
documento decide solo dónde cortar la página. (x, y) es siempre la esquina superior izquierda, en puntos.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from functools import lru_cache
from html import escape
from typing import Any, Protocol

from reportlab.graphics.barcode.qrencoder import QRCode, QRErrorCorrectLevel
from reportlab.lib.colors import Color
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph

from app.documentos import marca as m


class Pieza(Protocol):
    def alto(self, w: float) -> float: ...
    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None: ...


_ALIN = {"i": TA_LEFT, "c": TA_CENTER, "d": TA_RIGHT}


def nbsp(texto: str) -> str:
    """Que «$ 80.000», «8 %» y «23 días» no se partan entre dos renglones."""
    texto = texto.replace("− $", "−\u00a0$")
    texto = re.sub(r"(\$|N\.º|C\.C\.|NIT) (?=[\d*])", "\\1\u00a0", texto)
    return re.sub(r"(?<=\d) (?=%|días?\b|puntos?\b)", "\u00a0", texto)


@dataclass
class Texto:
    """Párrafo en Inter. Admite <b> y <a href>; lo que venga de una persona pasa antes por `plano`."""

    texto: str
    cuerpo: float = 9.5
    color: Color = m.NEGRO
    alin: str = "i"
    fuente: str = m.TEXTO
    interlinea: float = 1.45

    def _p(self) -> Paragraph:
        return Paragraph(
            nbsp(self.texto),
            ParagraphStyle(
                "t",
                fontName=self.fuente,
                fontSize=self.cuerpo,
                leading=self.cuerpo * self.interlinea,
                textColor=self.color,
                alignment=_ALIN[self.alin],
                splitLongWords=1,
            ),
        )

    def alto(self, w: float) -> float:
        return _alto_texto(self.texto, self.cuerpo, self.color, self.alin, self.fuente, self.interlinea, w)

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        p = self._p()
        h = p.wrap(w, 10_000)[1]
        p.drawOn(c, x, y - h)


@lru_cache(maxsize=2048)
def _alto_texto(texto: str, cuerpo: float, color: Color, alin: str, fuente: str, interlinea: float, w: float) -> float:
    """Medir un párrafo cuesta tanto como pintarlo, y una tabla mide cada celda varias veces."""
    return float(Texto(texto, cuerpo, color, alin, fuente, interlinea)._p().wrap(w, 10_000)[1])


def plano(texto: Any) -> str:
    """Texto que escribió una persona: se muestra tal cual, nunca como formato."""
    return escape(str(texto), quote=False)


@dataclass
class Titulo:
    """Titular en Plus Jakarta Sans, apretado como en las apps."""

    texto: str
    cuerpo: float = 14
    color: Color = m.NEGRO
    fuente: str = m.TITULO
    tracking: float = -0.025
    alin: str = "i"
    interlinea: float = 1.16

    def _lineas(self, w: float) -> list[str]:
        return partir(nbsp(self.texto), self.fuente, self.cuerpo, w, self.tracking)

    def alto(self, w: float) -> float:
        return len(self._lineas(w)) * self.cuerpo * self.interlinea

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        c.setFillColor(self.color)
        for i, linea in enumerate(self._lineas(w)):
            escribir(
                c,
                linea,
                x,
                y - self.cuerpo * (0.93 + i * self.interlinea),
                self.fuente,
                self.cuerpo,
                self.tracking,
                self.alin,
                w,
            )


def escribir(
    c: Canvas,
    texto: str,
    x: float,
    y: float,
    fuente: str,
    cuerpo: float,
    tracking: float = 0,
    alin: str = "i",
    w: float = 0,
    color: Color | None = None,
) -> float:
    """Un renglón con la línea base en y. Devuelve lo que ocupa."""
    largo = m.ancho(texto, fuente, cuerpo, tracking)
    if alin == "d":
        x += w - largo
    elif alin == "c":
        x += (w - largo) / 2
    if color is not None:
        c.setFillColor(color)
    t = c.beginText(x, y)
    t.setFont(fuente, cuerpo)
    t.setCharSpace(tracking * cuerpo)
    if tracking < 0:  # palabra por palabra, con el espacio ensanchado (ver `marca.ancho`)
        for trozo in re.split("(?<=[ \u00a0])", texto):
            t.setTextOrigin(x, y)
            t.textOut(trozo)
            x += m.ancho(trozo, fuente, cuerpo, tracking) + tracking * cuerpo
    else:
        t.textOut(texto)
    t.setCharSpace(0)
    c.drawText(t)
    return largo


@dataclass
class Espacio:
    puntos: float

    def alto(self, w: float) -> float:
        return self.puntos

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        return None


@dataclass
class Pila:
    piezas: Sequence[Pieza]
    aire: float = 8

    def alto(self, w: float) -> float:
        return sum(p.alto(w) for p in self.piezas) + self.aire * max(0, len(self.piezas) - 1)

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        for p in self.piezas:
            p.pintar(c, x, y, w)
            y -= p.alto(w) + self.aire


@dataclass
class Columnas:
    """Piezas lado a lado. `iguales`: las tarjetas se estiran hasta la más alta."""

    piezas: Sequence[Pieza]
    pesos: Sequence[float] = ()
    aire: float = 12
    iguales: bool = True
    centrar: bool = False

    def _anchos(self, w: float) -> list[float]:
        pesos = list(self.pesos) or [1.0] * len(self.piezas)
        libre = w - self.aire * (len(self.piezas) - 1)
        return [libre * p / sum(pesos) for p in pesos]

    def alto(self, w: float) -> float:
        return max(p.alto(a) for p, a in zip(self.piezas, self._anchos(w), strict=True))

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        total = self.alto(w)
        for p, a in zip(self.piezas, self._anchos(w), strict=True):
            if self.iguales and isinstance(p, Tarjeta):
                p.minimo = total
            p.pintar(c, x, y - ((total - p.alto(a)) / 2 if self.centrar else 0), a)
            x += a + self.aire


@dataclass
class Tarjeta:
    """Caja con la Esquina Ganadora. Blanca con borde fino, salvo que el fondo signifique algo."""

    piezas: Sequence[Pieza]
    fondo: Color | None = m.BLANCO
    borde: Color | None = m.LINEA
    relleno: float = 14
    aire: float = 8
    radio: float = 12
    minimo: float = 0

    def alto(self, w: float) -> float:
        return max(self.minimo, Pila(self.piezas, self.aire).alto(w - 2 * self.relleno) + 2 * self.relleno)

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        m.esquina_ganadora(c, x, y, w, self.alto(w), self.radio, self.fondo, self.borde)
        Pila(self.piezas, self.aire).pintar(c, x + self.relleno, y - self.relleno, w - 2 * self.relleno)


@dataclass
class Filas:
    """«Rótulo … valor», como en las pantallas. Una fila con `None` de valor es un subtítulo."""

    pares: Sequence[tuple[str, Any]]
    cuerpo: float = 9
    rotulo: float = 0.42
    apilado: bool = False  # valor debajo del rótulo, para textos largos
    color: Color = m.NEGRO
    tenue: Color = m.TERCIARIO
    linea: Color = m.LINEA
    aire: float = 5.2

    def _fila(self, k: str, v: Any, w: float) -> tuple[Texto, Texto, float]:
        izq = Texto(k, self.cuerpo, self.tenue if v is not None else self.color, interlinea=1.32)
        der = Texto(
            str(v if v is not None else ""), self.cuerpo, self.color, "i" if self.apilado else "d", m.FUERTE, 1.32
        )
        if self.apilado:
            return izq, der, izq.alto(w) + der.alto(w) + 1 + 2 * self.aire
        wk = w * self.rotulo
        return izq, der, max(izq.alto(wk), der.alto(w - wk - 8)) + 2 * self.aire

    def alto(self, w: float) -> float:
        return sum(self._fila(k, v, w)[2] for k, v in self.pares) - 2 * self.aire + 2

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        y += self.aire - 1
        for i, (k, v) in enumerate(self.pares):
            izq, der, h = self._fila(k, v, w)
            if i:
                c.setStrokeColor(self.linea)
                c.setLineWidth(0.6)
                c.line(x, y, x + w, y)
            if self.apilado:
                izq.pintar(c, x, y - self.aire, w)
                der.pintar(c, x, y - self.aire - izq.alto(w) - 1, w)
            else:
                wk = w * self.rotulo
                izq.pintar(c, x, y - self.aire, wk)
                der.pintar(c, x + wk + 8, y - self.aire, w - wk - 8)
            y -= h


@dataclass
class Cifras:
    """Las tres o cuatro cifras que resumen el documento."""

    datos: Sequence[tuple[str, str]]
    cuerpo: float = 17

    def alto(self, w: float) -> float:
        return self.cuerpo + 38

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        n, aire = len(self.datos), 8
        a = (w - aire * (n - 1)) / n
        cuerpo = self.cuerpo
        while cuerpo > 9 and any(m.ancho(v, m.TITULO, cuerpo, -0.03) > a - 22 for _, v in self.datos):
            cuerpo -= 0.5
        for i, (rotulo, valor) in enumerate(self.datos):
            cx = x + i * (a + aire)
            m.esquina_ganadora(c, cx, y, a, self.alto(w), 10, m.SUPERFICIE)
            escribir(c, rotulo, cx + 11, y - 18, m.MEDIO, 8, color=m.TERCIARIO)
            escribir(c, valor, cx + 11, y - 25 - self.cuerpo * 0.85, m.TITULO, cuerpo, -0.03, color=m.NEGRO)


@dataclass
class Pasos:
    """Línea de tiempo: (título, detalle, hecho)."""

    pasos: Sequence[tuple[str, str, bool]]
    cuerpo: float = 9.3

    def _alto(self, d: str, w: float) -> float:
        return self.cuerpo * 1.4 + (Texto(d, 8.2).alto(w - 24) if d else 0) + 9

    def alto(self, w: float) -> float:
        return sum(self._alto(d, w) for _, d, _ in self.pasos) - 6

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        for i, (t, d, hecho) in enumerate(self.pasos):
            h, cy = self._alto(d, w), y - 7
            if i < len(self.pasos) - 1:
                c.setStrokeColor(m.TREBOL if hecho else m.LINEA)
                c.setLineWidth(1.2)
                c.line(x + 7, cy - 7, x + 7, cy - h + 7)
            if hecho:
                c.setFillColor(m.TREBOL)
                c.circle(x + 7, cy, 6.4, stroke=0, fill=1)
                visto(c, x + 7, cy, 5.4)
            else:
                c.setStrokeColor(m.TERCIARIO)
                c.setLineWidth(0.9)
                c.circle(x + 7, cy, 5.8, stroke=1, fill=0)
            escribir(c, t, x + 24, y - self.cuerpo * 1.05, m.FUERTE, self.cuerpo, color=m.NEGRO)
            if d:
                Texto(d, 8.2, m.TERCIARIO).pintar(c, x + 24, y - self.cuerpo * 1.4, w - 24)
            y -= h


def visto(c: Canvas, x: float, y: float, lado: float, color: Color = m.NEGRO) -> None:
    c.setStrokeColor(color)
    c.setLineWidth(max(0.9, lado * 0.22))
    c.setLineCap(1)
    c.setLineJoin(1)
    p = c.beginPath()
    p.moveTo(x - lado * 0.42, y + lado * 0.02)
    p.lineTo(x - lado * 0.10, y - lado * 0.30)
    p.lineTo(x + lado * 0.46, y + lado * 0.32)
    c.drawPath(p, stroke=1, fill=0)
    c.setLineCap(0)
    c.setLineJoin(0)


@dataclass
class Aviso:
    texto: str
    titulo: str | None = None
    fondo: Color = m.SUPERFICIE
    color: Color = m.NEGRO

    def _pila(self) -> Tarjeta:
        ps: list[Pieza] = [Titulo(self.titulo, 10.5, self.color, tracking=-0.01)] if self.titulo else []
        return Tarjeta([*ps, Texto(self.texto, 8.8, self.color)], self.fondo, None, 12, 4, 10)

    def alto(self, w: float) -> float:
        return self._pila().alto(w)

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        self._pila().pintar(c, x, y, w)


@dataclass
class Qr:
    dato: str
    lado: float = 92
    pie: str | None = None
    alin: str = "c"
    aire: float = 0  # margen blanco alrededor, cuando va sobre un color

    def alto(self, w: float) -> float:
        return self.lado + 2 * self.aire + (15 if self.pie else 0)

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        q = QRCode(None, QRErrorCorrectLevel.M)
        q.addData(self.dato)
        q.make()
        n = q.getModuleCount()
        caja = self.lado + 2 * self.aire
        x0 = x + {"i": 0, "c": (w - caja) / 2, "d": w - caja}[self.alin]
        if self.aire:
            m.esquina_ganadora(c, x0, y, caja, caja + (13 if self.pie else 0), 9, m.BLANCO)
        paso = self.lado / n
        c.setFillColor(m.NEGRO)
        p = c.beginPath()
        for f in range(n):
            col = 0
            while col < n:
                ini = col
                while col < n and q.isDark(f, col):
                    col += 1
                if col > ini:
                    p.rect(
                        x0 + self.aire + ini * paso,
                        y - self.aire - (f + 1) * paso,
                        (col - ini) * paso + 0.02,
                        paso + 0.02,
                    )
                col += 1
        c.drawPath(p, stroke=0, fill=1)
        if self.pie:
            escribir(c, self.pie, x0, y - caja - 10, m.FUERTE, 7.2, 0, "c", caja, m.NEGRO)


@dataclass
class Huella:
    """SHA-256 en grupos de 8, para comparar a ojo."""

    huella: str
    rotulo: str = "Huella (SHA-256)"

    def _lineas(self, w: float) -> list[str]:
        g = [self.huella[i : i + 8] for i in range(0, len(self.huella), 8)]
        por = max(1, min(8, int((w - 20) // 50)))
        por = 8 if por == 8 else 4 if por >= 4 else 2 if por >= 2 else 1
        return ["  ".join(g[i : i + por]) for i in range(0, len(g), por)]

    def alto(self, w: float) -> float:
        return 14 + 12 + len(self._lineas(w)) * 11.5

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        escribir(c, self.rotulo, x, y - 8, m.FUERTE, 8.4, color=m.NEGRO)
        ls = self._lineas(w)
        m.esquina_ganadora(c, x, y - 14, w, 12 + len(ls) * 11.5, 8, m.SUPERFICIE)
        for i, t in enumerate(ls):
            escribir(c, t, x + 10, y - 14 - 14.5 - i * 11.5, m.MEDIO, 8, 0.02, color=m.NEGRO)


@dataclass
class Digitos:
    """Las cifras del premio mayor en cuadros; las que cuentan van en Trébol."""

    numero: str
    cuentan: int
    lado: float = 30
    alin: str = "d"

    def alto(self, w: float) -> float:
        return self.lado * 1.18

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        n, aire = len(self.numero), 5
        total = n * self.lado + (n - 1) * aire
        x += {"i": 0, "c": (w - total) / 2, "d": w - total}[self.alin]
        for i, d in enumerate(self.numero):
            si = i >= n - self.cuentan
            m.esquina_ganadora(c, x, y, self.lado, self.lado * 1.18, 8, m.TREBOL if si else Color(1, 1, 1, alpha=0.14))
            escribir(
                c, d, x, y - self.lado * 0.8, m.TITULO, self.lado * 0.62, 0, "c", self.lado, m.NEGRO if si else m.BLANCO
            )
            x += self.lado + aire


@dataclass
class Fotos:
    """Fotos del acta. Sin archivo (todavía) deja el cuadro con su nombre."""

    fotos: Sequence[tuple[str, str | None]]
    columnas: int = 3

    def alto(self, w: float) -> float:
        a = (w - 8 * (self.columnas - 1)) / self.columnas
        return -(-len(self.fotos) // self.columnas) * (a * 0.6 + 18)

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        a = (w - 8 * (self.columnas - 1)) / self.columnas
        h = a * 0.6
        for i, (pie, ruta) in enumerate(self.fotos):
            fx, fy = x + (i % self.columnas) * (a + 8), y - (i // self.columnas) * (h + 18)
            m.esquina_ganadora(c, fx, fy, a, h, 10, m.SUPERFICIE)
            if ruta:
                img = ImageReader(ruta)
                iw, ih = img.getSize()
                k = max(a / iw, h / ih)
                c.saveState()
                p = c.beginPath()
                p.roundRect(fx, fy - h, a, h, 10)
                p.rect(fx + a - 12, fy - 12, 12, 12)
                c.clipPath(p, stroke=0, fill=0)
                c.drawImage(img, fx + (a - iw * k) / 2, fy - h + (h - ih * k) / 2, iw * k, ih * k)
                c.restoreState()
            else:
                escribir(c, "Foto", fx, fy - h / 2 - 3, m.MEDIO, 8.5, 0, "c", a, m.TERCIARIO)
            escribir(c, pie, fx, fy - h - 11, m.TEXTO, 7.8, color=m.TERCIARIO)


@dataclass
class Firmas:
    """Espacios de firma. `trazo`: imagen de la firma hecha en el celular; `nota`: cuándo y cómo se firmó."""

    personas: Sequence[tuple[str, str, str | None]]  # nombre, calidad, nota
    trazos: dict[str, str] = field(default_factory=dict)
    alto_linea: float = 44

    def alto(self, w: float) -> float:
        filas = -(-len(self.personas) // 2)
        return filas * (self.alto_linea + 40) + (filas - 1) * 8

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        a = (w - 28) / 2
        for i, (nombre, calidad, nota) in enumerate(self.personas):
            fx, fy = x + (i % 2) * (a + 28), y - (i // 2) * (self.alto_linea + 48) - self.alto_linea
            if nombre in self.trazos:
                img = ImageReader(self.trazos[nombre])
                iw, ih = img.getSize()
                k = min((a - 20) / iw, (self.alto_linea - 6) / ih)
                c.drawImage(img, fx + 4, fy + 3, iw * k, ih * k, mask="auto")
            c.setStrokeColor(m.NEGRO)
            c.setLineWidth(0.8)
            c.line(fx, fy, fx + a, fy)
            escribir(c, nombre, fx, fy - 12, m.FUERTE, 9.2, color=m.NEGRO)
            escribir(c, calidad, fx, fy - 23, m.TEXTO, 8, color=m.TERCIARIO)
            if nota:
                escribir(c, nota, fx, fy - 33.5, m.TEXTO, 7.4, color=m.TERCIARIO)


@dataclass
class Chips:
    """Números de boleto en celdas, como en las apps."""

    numeros: Sequence[str]
    fondo: Color = m.NEGRO
    color: Color = m.BLANCO
    cuerpo: float = 11

    def _donde(self, w: float) -> list[tuple[float, int, str, float]]:
        a = max(m.ancho(n, m.CIFRAS, self.cuerpo) for n in self.numeros) + 18
        por = max(1, int((w + 6) // (a + 6)))
        return [((i % por) * (a + 6), i // por, n, a) for i, n in enumerate(self.numeros)]

    def alto(self, w: float) -> float:
        return (self._donde(w)[-1][1] + 1) * (self.cuerpo + 19) - 6

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        for dx, f, n, a in self._donde(w):
            cy = y - f * (self.cuerpo + 19)
            m.esquina_ganadora(c, x + dx, cy, a, self.cuerpo + 13, 7, self.fondo)
            escribir(c, n, x + dx, cy - self.cuerpo - 3.4, m.CIFRAS, self.cuerpo, 0, "c", a, self.color)


def pildora(
    c: Canvas, texto: str, x: float, y: float, fondo: Color, color: Color, alin: str = "i", con_visto: bool = False
) -> float:
    """Estado en píldora; (x, y) arriba a la izquierda, o arriba a la derecha con `alin="d"`."""
    extra = 11 if con_visto else 0
    a = m.ancho(texto, m.FUERTE, 8) + 18 + extra
    if alin == "d":
        x -= a
    c.setFillColor(fondo)
    c.roundRect(x, y - 18, a, 18, 9, stroke=0, fill=1)
    if con_visto:
        visto(c, x + 13, y - 9, 6, color)
    escribir(c, texto, x + 9 + extra, y - 12, m.FUERTE, 8, color=color)
    return a


@dataclass
class Columna:
    titulo: str
    peso: float = 1
    alin: str = "i"
    fuerte: bool = False


@dataclass
class Tabla:
    """Tabla que sigue en la página siguiente repitiendo el encabezado. Las celdas largas bajan de renglón."""

    columnas: Sequence[Columna]
    filas: Sequence[Sequence[Any]]
    total: Sequence[Any] | None = None
    cuerpo: float = 8.4
    aire: float = 4.8
    _medidas: dict[float, list[float]] = field(default_factory=dict, repr=False)

    def _anchos(self, w: float) -> list[float]:
        """Reparte según el peso, pero ninguna columna queda más angosta que su palabra, código o valor más largo."""
        if w in self._medidas:
            return self._medidas[w]
        s = sum(k.peso for k in self.columnas)
        anchos, minimos = [w * k.peso / s for k in self.columnas], []
        for i, k in enumerate(self.columnas):
            f = m.FUERTE if k.fuerte else m.TEXTO
            palabras = {p for fila in self.filas for p in nbsp(str(fila[i] or "")).split(" ")}
            mayor = max((m.ancho(p, f, self.cuerpo) for p in palabras), default=0)
            if self.total:
                mayor = max(
                    mayor, *(m.ancho(p, m.FUERTE, self.cuerpo) for p in nbsp(str(self.total[i] or "")).split(" "))
                )
            mayor = max(mayor, *(m.ancho(p, m.FUERTE, 7.8) for p in k.titulo.split(" ")))
            minimos.append(min(mayor + 0.5 + self._sangria(i) + 7, w * 0.46))
        falta = sum(max(0.0, mi - a) for a, mi in zip(anchos, minimos, strict=True))
        sobra = sum(max(0.0, a - mi) for a, mi in zip(anchos, minimos, strict=True))
        if falta and sobra:
            quita = min(1.0, falta / sobra)
            anchos = [mi if a < mi else a - (a - mi) * quita for a, mi in zip(anchos, minimos, strict=True)]
            k2 = w / sum(anchos)
            anchos = [a * k2 for a in anchos]
        self._medidas[w] = anchos
        return anchos

    def _sangria(self, i: int) -> float:
        """Aire a la izquierda: más cuando la columna anterior va alineada a la derecha."""
        return 14 if i and self.columnas[i - 1].alin == "d" and self.columnas[i].alin == "i" else 4

    def _celdas(self, fila: Sequence[Any], w: float, fuerte: bool = False) -> tuple[list[list[str]], float]:
        salida, mayor = [], 1
        for i, (k, a, v) in enumerate(zip(self.columnas, self._anchos(w), fila, strict=True)):
            f = m.FUERTE if fuerte or k.fuerte else m.TEXTO
            t = nbsp(("" if fuerte else "—") if v is None or v == "" else str(v))
            ls = partir(t, f, self.cuerpo, a - 4 - self._sangria(i))
            salida.append(ls)
            mayor = max(mayor, len(ls))
        return salida, mayor * self.cuerpo * 1.3 + 2 * self.aire

    def alto_encabezado(self, w: float) -> float:
        return (
            9
            + max(
                len(partir(k.titulo, m.FUERTE, 7.8, a - 4 - self._sangria(i)))
                for i, (k, a) in enumerate(zip(self.columnas, self._anchos(w), strict=True))
            )
            * 10
        )

    def pintar_encabezado(self, c: Canvas, x: float, y: float, w: float) -> float:
        h, cx = self.alto_encabezado(w), x
        for n, (k, a) in enumerate(zip(self.columnas, self._anchos(w), strict=True)):
            sg = self._sangria(n)
            for i, t in enumerate(reversed(partir(k.titulo, m.FUERTE, 7.8, a - 4 - sg))):
                escribir(c, t, cx + sg, y - h + 7 + i * 10, m.FUERTE, 7.8, 0, k.alin, a - 4 - sg, m.PINO)
            cx += a
        c.setStrokeColor(m.PINO)
        c.setLineWidth(1)
        c.line(x, y - h, x + w, y - h)
        return h

    def pintar_fila(self, c: Canvas, fila: Sequence[Any], x: float, y: float, w: float, total: bool = False) -> float:
        celdas, h = self._celdas(fila, w, total)
        if total:
            m.esquina_ganadora(c, x, y - 2, w, h, 6, m.SUPERFICIE)
            y -= 2
        cx = x
        for n, (k, a, ls) in enumerate(zip(self.columnas, self._anchos(w), celdas, strict=True)):
            sg = self._sangria(n)
            f = m.FUERTE if total or k.fuerte else m.TEXTO
            for i, t in enumerate(ls):
                base = y - self.aire - self.cuerpo * (0.98 + 1.3 * i)
                escribir(c, t, cx + sg, base, f, self.cuerpo, 0, k.alin, a - 4 - sg, m.NEGRO)
            cx += a
        if not total:
            c.setStrokeColor(m.LINEA)
            c.setLineWidth(0.5)
            c.line(x, y - h, x + w, y - h)
        return h + (2 if total else 0)

    def alto_fila(self, fila: Sequence[Any], w: float, total: bool = False) -> float:
        return self._celdas(fila, w, total)[1] + (2 if total else 0)

    def alto(self, w: float) -> float:
        return (
            self.alto_encabezado(w)
            + sum(self.alto_fila(f, w) for f in self.filas)
            + (self.alto_fila(self.total, w, True) if self.total else 0)
        )

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        y -= self.pintar_encabezado(c, x, y, w)
        for f in self.filas:
            y -= self.pintar_fila(c, f, x, y, w)
        if self.total:
            self.pintar_fila(c, self.total, x, y, w, True)


def partir(texto: str, fuente: str, cuerpo: float, w: float, tracking: float = 0) -> list[str]:
    """Baja de renglón solo en espacios normales; una palabra más larga que la celda (una huella) se corta donde toque."""
    if m.ancho(texto, fuente, cuerpo, tracking) <= w:
        return [texto]
    salida, actual = [], ""
    for palabra in texto.split(" "):
        prueba = f"{actual} {palabra}" if actual else palabra
        if m.ancho(prueba, fuente, cuerpo, tracking) <= w:
            actual = prueba
            continue
        if actual:
            salida.append(actual)
        while m.ancho(palabra, fuente, cuerpo, tracking) > w and len(palabra) > 1:
            n = len(palabra)
            while n > 1 and m.ancho(palabra[:n], fuente, cuerpo, tracking) > w:
                n -= 1
            salida.append(palabra[:n])
            palabra = palabra[n:]
        actual = palabra
    return [*salida, actual]
