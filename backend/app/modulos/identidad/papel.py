"""El texto de un PDF o de la foto de un documento, renglón por renglón.

    abrir(contenido) -> Papel        # 422 CERTIFICADO_NO_SIRVE si no abre, tiene clave o no tiene nada que leer

Un PDF del banco o de la Cámara trae su texto adentro y se lee tal cual. Si una página es una foto o un escaneo, se
dibuja y se lee con el mismo lector de la cédula. Todo en memoria: aquí no se escribe nada en disco ni en la base.
"""

import hashlib
import re
import threading
import time
import unicodedata
from collections import OrderedDict
from dataclasses import dataclass
from enum import StrEnum
from typing import NoReturn

import cv2
import numpy as np

from app.core.errores import ErrorClover
from app.modulos.identidad import imagen, texto

PAGINAS_MAXIMO = 25  # un certificado de Cámara largo no llega a tanto
PAGINAS_DIBUJADAS = 6  # leer una página escaneada toma cerca de dos segundos
LETRAS_MINIMO = 60  # con menos, la página es una imagen (o está en blanco)
LADO_PAGINA = 2000

RECUERDA_SEGUNDOS = 600
RECUERDA_MAXIMO = 20
_leidos: OrderedDict[str, tuple[float, "Papel"]] = OrderedDict()
_candado = threading.Lock()
_pdf = threading.Lock()  # PDFium no admite dos hilos a la vez


class MotivoPapel(StrEnum):
    NO_ABRE = "no_abre"
    CON_CLAVE = "con_clave"
    ILEGIBLE = "ilegible"
    OTRO_DOCUMENTO = "otro_documento"
    VENCIDO = "vencido"


@dataclass(frozen=True)
class Papel:
    renglones: tuple[str, ...]  # mayúsculas, sin tildes, un solo espacio entre palabras
    de_foto: bool  # se leyó de una imagen: una cifra o una letra pueden estar mal leídas
    seguridad_pb: int = 10_000  # qué tan seguro quedó el lector de lo que leyó en la imagen

    @property
    def plano(self) -> str:
        return " ".join(self.renglones)

    @property
    def llano(self) -> str:
        return texto.llano(self.plano)


def no_sirve(motivo: MotivoPapel, titulo: str, que_hacer: str) -> NoReturn:
    raise ErrorClover("CERTIFICADO_NO_SIRVE", f"{titulo}. {que_hacer}", 422, {"motivo": str(motivo), "titulo": titulo})


def limpio(crudo: str) -> str:
    sin = unicodedata.normalize("NFKD", crudo).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", sin.upper()).strip()


def en_filas(leidos: list[texto.Renglon]) -> list[list[texto.Renglon]]:
    """Los pedazos que están a la misma altura son un solo renglón: así un rótulo queda junto a su dato."""
    filas: list[list[texto.Renglon]] = []
    for r in sorted(leidos, key=lambda r: r.medio):
        if filas and abs(r.medio - filas[-1][0].medio) < 0.5 * max(r.alto, filas[-1][0].alto):
            filas[-1].append(r)
        else:
            filas.append([r])
    return [sorted(f, key=lambda r: r.x1) for f in filas]


def _de_foto(foto: imagen.Foto, seguridades: list[tuple[int, int]]) -> list[str]:
    """En `seguridades` agrega (letras, seguridad de 0 a 100) de cada pedazo."""
    leidos = texto.leer(foto).renglones
    seguridades += [(len(r.texto), r.seguridad) for r in leidos]
    return [limpio(" ".join(r.texto for r in f)) for f in en_filas(leidos)]


def _de_pdf(contenido: bytes, seguridades: list[tuple[int, int]]) -> tuple[list[str], bool]:
    import pypdfium2 as pdfium

    renglones: list[str] = []
    dibujos: list[imagen.Foto] = []
    with _pdf:
        try:
            doc = pdfium.PdfDocument(contenido)
        except pdfium.PdfiumError as e:
            if "password" in str(e).lower():
                no_sirve(MotivoPapel.CON_CLAVE, "El PDF tiene clave", "Sube uno sin clave o una foto del documento.")
            no_sirve(MotivoPapel.NO_ABRE, "No pudimos abrir el PDF", "Descárgalo otra vez y súbelo completo.")
        try:
            for n in range(min(len(doc), PAGINAS_MAXIMO)):
                pagina = doc[n]
                hoja = pagina.get_textpage()
                propios = [limpio(r) for r in hoja.get_text_bounded().splitlines()]
                hoja.close()
                if len(texto.llano("".join(propios))) >= LETRAS_MINIMO:
                    renglones += propios
                elif len(dibujos) < PAGINAS_DIBUJADAS:
                    escala = min(LADO_PAGINA / max(1.0, *pagina.get_size()), 6)
                    dibujo = pagina.render(scale=escala).to_numpy()
                    canales = cv2.COLOR_GRAY2BGR if dibujo.ndim == 2 or dibujo.shape[2] == 1 else None
                    dibujos.append(cv2.cvtColor(dibujo, canales) if canales else np.array(dibujo[..., :3]))
                pagina.close()
        except pdfium.PdfiumError:
            no_sirve(MotivoPapel.NO_ABRE, "No pudimos abrir el PDF", "Descárgalo otra vez y súbelo completo.")
        finally:
            doc.close()
    for d in dibujos:
        renglones += _de_foto(d, seguridades)
    return renglones, bool(dibujos)


def abrir(contenido: bytes) -> Papel:
    clave, ahora = hashlib.sha256(contenido).hexdigest(), time.monotonic()
    with _candado:
        for vieja in [k for k, (cuando, _) in _leidos.items() if ahora - cuando > RECUERDA_SEGUNDOS]:
            del _leidos[vieja]
        if clave in _leidos:
            return _leidos[clave][1]
    seguridades: list[tuple[int, int]] = []
    if contenido.startswith(b"%PDF"):
        renglones, de_foto = _de_pdf(contenido, seguridades)
    else:
        renglones, de_foto = _de_foto(imagen.abrir(contenido), seguridades), True
    letras = sum(n for n, _ in seguridades)
    seguridad = round(sum(n * s for n, s in seguridades) * 100 / letras) if letras else 10_000
    papel = Papel(tuple(r for r in renglones if r), de_foto, seguridad)
    if len(papel.llano) < LETRAS_MINIMO:
        no_sirve(MotivoPapel.ILEGIBLE, "No pudimos leer el documento", "Sube el PDF original o una foto más nítida.")
    with _candado:
        _leidos[clave] = (ahora, papel)
        while len(_leidos) > RECUERDA_MAXIMO:
            _leidos.popitem(last=False)
    return papel


def olvidar() -> None:
    with _candado:
        _leidos.clear()
