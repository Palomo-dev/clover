"""Código de barras PDF417 del respaldo de la cédula amarilla (la de hologramas).

Son 531 bytes con los campos en posiciones fijas, rellenos con ceros binarios. Las posiciones salen de
github.com/Eitol/colombian-cedula-reader (MIT). El código del lugar que trae no se usa: es de la Registraduría, no del
DANE, y no dice si es el de nacimiento o el de expedición; los dos lugares se leen del texto impreso, que sí lo dice.
"""

import re
from dataclasses import dataclass
from datetime import date

import cv2
import numpy as np
import zxingcpp

from app.modulos.identidad.imagen import Foto, reducir

LARGO_MINIMO = 168
MARCA = b"PubDSK_"


@dataclass(frozen=True)
class DatosBarras:
    numero: str
    primer_apellido: str
    segundo_apellido: str | None
    primer_nombre: str
    segundo_nombre: str | None
    genero: str
    fecha_nacimiento: date


def _texto(crudo: bytes) -> str:
    # La eñe viene en latin-1. Lo que no es letra es relleno.
    t = crudo.split(b"\x00", 1)[0].decode("latin-1").upper()
    return " ".join(re.sub(r"[^A-ZÁÉÍÓÚÜÑ' -]", " ", t).split())


def interpretar(crudo: bytes) -> DatosBarras | None:
    """None si no es el código de una cédula colombiana."""
    if len(crudo) < LARGO_MINIMO or MARCA not in crudo[:48]:
        return None
    # La marca empieza en el byte 24. Algunos lectores quitan o agregan bytes al comienzo: se alinea con ella.
    corrido = crudo.index(MARCA) - 24
    if corrido < 0:
        crudo, corrido = b"\x00" * -corrido + crudo, 0
    d = crudo[corrido:]
    numero = re.sub(rb"\D", b"", d[48:58]).decode().lstrip("0")
    cuando = re.search(rb"([MF])(\d{4})(\d{2})(\d{2})", d[150:172])
    if not 3 <= len(numero) <= 10 or cuando is None:
        return None
    try:
        nacio = date(int(cuando[2]), int(cuando[3]), int(cuando[4]))
    except ValueError:
        return None
    apellido, nombre = _texto(d[58:81]), _texto(d[104:127])
    if not apellido or not nombre:
        return None
    return DatosBarras(
        numero=numero,
        primer_apellido=apellido,
        segundo_apellido=_texto(d[81:104]) or None,
        primer_nombre=nombre,
        segundo_nombre=_texto(d[127:150]) or None,
        genero="femenino" if cuando[1] == b"F" else "masculino",
        fecha_nacimiento=nacio,
    )


MODULOS = 426  # ancho del código de la cédula: 21 columnas de datos más las guías
_PASO = 5  # puntos por módulo del código enderezado
_MARGEN = 4 * _PASO


def _decodificar(gris: Foto, **opciones: bool) -> tuple[DatosBarras | None, list[np.ndarray]]:
    """Los datos, o las esquinas de los códigos que se vieron y no se dejaron leer."""
    esquinas = []
    for c in zxingcpp.read_barcodes(
        gris, formats=zxingcpp.BarcodeFormat.PDF417, return_errors=True, text_mode=zxingcpp.TextMode.Plain, **opciones
    ):
        datos = interpretar(bytes(c.bytes)) if c.valid else None
        if datos:
            return datos, []
        p = c.position
        esquinas.append(np.float32([[q.x, q.y] for q in (p.top_left, p.top_right, p.bottom_right, p.bottom_left)]))
    return None, esquinas


def _zona_rayada(gris: Foto) -> np.ndarray | None:
    """Sin ayuda del decodificador: la mancha grande con muchas rayas verticales, que es el código."""
    chica = reducir(gris, 900)
    escala = gris.shape[1] / chica.shape[1]
    rayas = cv2.convertScaleAbs(cv2.Sobel(chica, cv2.CV_32F, 1, 0) - 0.6 * np.abs(cv2.Sobel(chica, cv2.CV_32F, 0, 1)))
    junta = cv2.morphologyEx(cv2.blur(rayas, (7, 7)), cv2.MORPH_CLOSE, np.ones((9, 25), np.uint8))
    _, mancha = cv2.threshold(junta, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    mancha = cv2.morphologyEx(mancha, cv2.MORPH_OPEN, np.ones((15, 15), np.uint8))
    contornos, _ = cv2.findContours(mancha, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for contorno in sorted(contornos, key=cv2.contourArea, reverse=True)[:3]:
        (cx, cy), (w, h), angulo = cv2.minAreaRect(contorno)
        if w < h:
            w, h, angulo = h, w, angulo + 90
        if angulo > 90:
            angulo -= 180
        if h < 20 or not 2.2 < w / h < 11:
            continue
        a = np.radians(angulo)
        eje, alto = np.float32([np.cos(a), np.sin(a)]) * w / 2, np.float32([-np.sin(a), np.cos(a)]) * h / 2
        centro = np.float32([cx, cy])
        return np.float32([centro - eje - alto, centro + eje - alto, centro + eje + alto, centro - eje + alto]) * escala
    return None


def _enderezar(gris: Foto, esquinas: np.ndarray) -> Foto:
    ancho = MODULOS * _PASO
    lados = np.linalg.norm(esquinas - np.roll(esquinas, -1, axis=0), axis=1)
    alto = int(ancho * (lados[1] + lados[3]) / max(1.0, lados[0] + lados[2]))
    alto = min(max(alto, ancho // 9), ancho // 2)
    m = 2 * _MARGEN
    destino = np.float32([[m, m], [m + ancho, m], [m + ancho, m + alto], [m, m + alto]])
    return cv2.warpPerspective(
        gris,
        cv2.getPerspectiveTransform(esquinas.astype(np.float32), destino),
        (ancho + 2 * m, alto + 2 * m),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )


def _limpiar(recto: Foto, filo: float = 1.0) -> Foto | None:
    """Vuelve a dibujar el código: en cada línea busca dónde empieza y termina, y decide módulo por módulo si es negro.

    Así aguanta la perspectiva, la cédula un poco curva y el desenfoque, que es lo que el decodificador no perdona.
    """
    fino = cv2.blur(recto, (1, 5)).astype(np.float32)
    local = cv2.blur(fino, (_PASO * 34, 9))
    oscuro = (fino < local - 4).astype(np.float32)
    n_filas, n_cols = oscuro.shape
    barra = 8 * _PASO  # la guía de cada lado empieza con una barra negra de ocho (izquierda) y siete (derecha) módulos
    suma = np.cumsum(np.pad(oscuro, ((0, 0), (1, 0))), axis=1)
    lleno = (suma[:, barra:] - suma[:, :-barra]) / barra
    izquierda, derecha, filas = [], [], []
    cerca = 6 * _MARGEN
    # Del comienzo de la barra derecha al final del código hay 18 módulos.
    for y in range(0, n_filas, 2):
        a = lleno[y, :cerca]
        b = lleno[y, n_cols - cerca - 18 * _PASO : n_cols - 12 * _PASO]
        if not a.size or not b.size or a.max() < 0.8 or b.max() < 0.72:
            continue
        izquierda.append(float(np.flatnonzero(a >= a.max() - 0.02).mean()))
        derecha.append(float(np.flatnonzero(b >= b.max() - 0.02).mean()) + n_cols - cerca - 18 * _PASO)
        filas.append(y)
    if len(filas) < 20:
        return None
    y = np.array(filas, np.float32)
    bordes = []
    for x in (np.array(izquierda), np.array(derecha)):
        buenos = np.abs(x - np.median(x)) < 5 * _PASO
        for _ in range(3):
            if buenos.sum() < 12:
                return None
            curva = np.polyfit(y[buenos], x[buenos], 2)
            falta = np.abs(np.polyval(curva, y) - x)
            buenos = falta < max(1.5, 2.5 * float(np.median(falta[buenos])))
        bordes.append(np.polyval(curva, np.arange(n_filas)))
    inicio = bordes[0]
    # La ventana de ocho módulos queda medio módulo antes de la barra derecha, que solo tiene siete.
    fin = bordes[1] + 18.5 * _PASO
    if np.median(fin - inicio) < 0.8 * MODULOS * _PASO:
        return None
    centros = (np.arange(MODULOS * 3) + 0.5) / (MODULOS * 3)
    mapa_x = (inicio[:, None] + centros[None, :] * (fin - inicio)[:, None]).astype(np.float32)
    mapa_y = np.repeat(np.arange(n_filas, dtype=np.float32)[:, None], MODULOS * 3, axis=1)
    tercios = cv2.remap(fino, mapa_x, mapa_y, cv2.INTER_LINEAR)
    # Se afila a lo ancho: un módulo claro entre dos negros se aclara, aunque la foto esté algo movida.
    tercios = cv2.addWeighted(tercios, 1 + filo, cv2.GaussianBlur(tercios, (0, 0), 3, sigmaY=0.1), -filo, 0)
    modulos = tercios.reshape(n_filas, MODULOS, 3)[..., 1]
    techo = cv2.dilate(cv2.erode(modulos, np.ones((1, 1))), np.ones((9, 25)))
    piso = cv2.erode(modulos, np.ones((9, 25)))
    negro = np.where(modulos < (cv2.blur(techo, (25, 9)) + cv2.blur(piso, (25, 9))) / 2, 0, 255).astype(np.uint8)
    grande = np.repeat(np.repeat(negro, 3, axis=1), 2, axis=0)
    return cv2.copyMakeBorder(grande, 24, 24, 24, 24, cv2.BORDER_CONSTANT, value=255)


def buscar(foto: Foto) -> tuple[DatosBarras | None, bool]:
    """Los datos y si se vio un PDF417 (aunque no se dejara leer). De lo más barato a lo más costoso."""
    gris = cv2.cvtColor(foto, cv2.COLOR_BGR2GRAY)
    vistos: list[np.ndarray] = []
    pareja = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8)).apply(gris)
    for version in (gris, pareja):
        datos, esquinas = _decodificar(version)
        if datos:
            return datos, True
        vistos += esquinas
    zona = _zona_rayada(gris)
    # El código es lo más ancho que hay: lo pequeño que se parezca a uno se deja de último.
    candidatos = sorted(vistos, key=lambda e: -cv2.contourArea(e))[:3] + ([zona] if zona is not None else [])
    for esquinas in candidatos:
        if cv2.contourArea(esquinas) < 0.004 * gris.size:
            continue
        for fuente in (gris, pareja):
            recto = _enderezar(fuente, esquinas)
            for version in (recto, _limpiar(recto), _limpiar(recto, 3.0), _limpiar(recto, 8.0)):
                if version is None:
                    continue
                datos, _ = _decodificar(version, try_rotate=False, try_invert=False)
                if datos:
                    return datos, True
    return None, bool(vistos)
