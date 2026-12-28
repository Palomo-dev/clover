"""Cédulas inventadas para probar el lector: personas que no existen, números que no son de nadie y un rostro dibujado.

Imitan dónde va cada cosa (que es lo que el lector usa), no el diseño ni las seguridades del documento.
"""

import io
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import cv2
import numpy as np
import zxingcpp
from PIL import Image, ImageDraw, ImageFont

ANCHO, ALTO = 1712, 1080  # 85,6 × 54 mm, a 20 puntos por milímetro
_LETRAS = Path(__file__).resolve().parents[2] / "app" / "documentos"
MESES = "ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC".split()  # noqa: SIM905


@dataclass(frozen=True)
class Persona:
    numero: str = "1017234567"
    apellidos: tuple[str, str] = ("RESTREPO", "PEÑA")
    nombres: tuple[str, str] = ("MARÍA", "FERNANDA")
    sexo: str = "F"
    nacio: date = date(1994, 3, 28)
    nacio_en: str = "MEDELLIN (ANTIOQUIA)"
    expedida: date = date(2012, 4, 17)
    expedida_en: str = "ENVIGADO"
    vence: date = date(2034, 5, 9)

    @property
    def con_puntos(self) -> str:
        return f"{int(self.numero):,}".replace(",", ".")


def letra(tamano: int, negrita: bool = True) -> ImageFont.FreeTypeFont:
    patron = "CloverTexto-SemiBold.ttf" if negrita else "CloverTexto-Regular.ttf"
    ruta = next(iter(sorted(_LETRAS.rglob(patron))), None)
    return ImageFont.truetype(str(ruta), tamano) if ruta else ImageFont.load_default(tamano)


def _fecha(d: date, separador: str) -> str:
    return f"{d.day:02d}{separador}{MESES[d.month - 1]}{separador}{d.year}"


def rostro_dibujado(ancho: int, alto: int, semilla: int = 1, giro: float = 0) -> Image.Image:
    """Una cara de sombras suaves: el detector la reconoce y no es de nadie. `giro`: la nariz va hacia la derecha de la
    imagen (la persona gira a su izquierda) si es positivo; 1 es cerca de medio perfil."""
    az = np.random.default_rng(semilla)
    y, x = np.mgrid[0:560, 0:420].astype(np.float32)
    lienzo = np.full((560, 420, 3), (214, 219, 222), np.float32)

    def mancha(cx: float, cy: float, rx: float, ry: float, color: tuple[int, int, int], borde: float = 0.06) -> None:
        d = np.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
        a = np.clip((1 - d) / borde, 0, 1)[..., None]
        lienzo[:] = lienzo * (1 - a) + np.array(color, np.float32) * a

    ojo = (58 + float(az.integers(-6, 7))) * (1 - 0.18 * abs(giro))
    ojos, nariz, boca = 210 + 26 * giro, 210 + 74 * giro, 210 + 44 * giro
    mancha(210, 560, 200, 130, (92, 74, 60))  # hombros
    mancha(210, 440, 62, 90, (150, 176, 214))  # cuello
    mancha(210, 215, 150, 190, (38, 34, 40))  # pelo
    mancha(210 + 8 * giro, 260, 122, 160, (168, 194, 230), 0.10)
    mancha(210 + 20 * giro, 330, 90, 70, (160, 186, 226), 0.6)
    for lado in (-1, 1):
        mancha(ojos + lado * (ojo + 12), 300, 38, 34, (150, 172, 226), 0.9)  # mejilla
        mancha(ojos + lado * ojo, 196, 38, 8, (52, 58, 78), 0.5)  # ceja
        mancha(ojos + lado * ojo, 236, 32, 17, (120, 140, 176), 0.7)
        mancha(ojos + lado * ojo, 236, 25, 11, (238, 240, 244), 0.2)
        mancha(ojos + lado * ojo, 236, 11, 11, (44, 52, 70), 0.2)
        mancha(ojos + lado * ojo, 236, 5, 5, (16, 16, 18), 0.2)
        mancha(nariz + lado * 13, 306, 9, 5, (84, 100, 140), 0.6)  # nariz
    mancha((ojos + nariz) / 2, 272, 13, 42, (186, 210, 240), 0.9)
    mancha(boca, 352, 46 * (1 - 0.2 * abs(giro)), 14, (92, 92, 176), 0.4)
    mancha(boca, 350, 44 * (1 - 0.2 * abs(giro)), 3, (60, 56, 110), 0.5)
    img = Image.fromarray(np.clip(lienzo, 0, 255).astype(np.uint8)[..., ::-1])
    return img.resize((ancho, alto), Image.Resampling.LANCZOS)


def selfie(paso: str = "frente", *, grande: float = 0.62, luz: float = 1.0, dos: bool = False) -> bytes:
    """Lo que manda el celular en cada paso de la prueba de vida."""
    giro = {"izquierda": 1.0, "derecha": -1.0}.get(paso, 0.0)
    parte = min(1.0, grande * (1.5 if paso == "cerca" else 1))
    fondo = Image.new("RGB", (900, 1200), (172, 164, 150))
    ancho = int(900 * parte)
    fondo.paste(
        rostro_dibujado(ancho, int(ancho * 4 / 3), giro=giro), ((900 - ancho) // 2, (1200 - ancho * 4 // 3) // 2)
    )
    if dos:
        fondo.paste(rostro_dibujado(440, 586), (0, 0))
        fondo.paste(rostro_dibujado(440, 586, 2), (455, 600))
    ruido = np.random.default_rng(4).normal(0, 3, (1200, 900, 1))
    foto = np.clip(np.asarray(fondo, np.float32) * luz + ruido, 0, 255)
    salida = io.BytesIO()
    Image.fromarray(foto.astype(np.uint8)).save(salida, "JPEG", quality=85)
    return salida.getvalue()


def _fondo(color: tuple[int, int, int], semilla: int) -> Image.Image:
    """Fondo de color con tramas finas, como el papel de seguridad."""
    y, x = np.mgrid[0:ALTO, 0:ANCHO].astype(np.float32)
    onda = np.sin(x / 9 + 6 * np.sin(y / 60 + semilla)) + np.sin(y / 7 + 5 * np.sin(x / 80))
    base = np.array(color, np.float32) + onda[..., None] * np.array([5, 6, 7], np.float32)
    return Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))


def codigo_de_barras(p: Persona) -> bytes:
    d = bytearray(531)

    def poner(desde: int, texto: str) -> None:
        crudo = texto.encode("latin-1")
        d[desde : desde + len(crudo)] = crudo

    sin = str.maketrans("ÁÉÍÓÚ", "AEIOU")
    poner(0, "0320065791")
    poner(24, "PubDSK_1")
    poner(40, "16434054")
    poner(48, p.numero.zfill(10))
    poner(58, p.apellidos[0].translate(sin))
    poner(81, p.apellidos[1].translate(sin))
    poner(104, p.nombres[0].translate(sin))
    poner(127, p.nombres[1].translate(sin))
    poner(150, "0" + p.sexo + p.nacio.strftime("%Y%m%d") + "01001" + "0" + "O+")
    d[180:531] = np.random.default_rng(7).integers(0, 256, 351, dtype=np.uint8).tobytes()  # las huellas
    return bytes(d)


def amarilla_frente(p: Persona, cara: Image.Image | None = None) -> Image.Image:
    img = _fondo((232, 214, 150), 1)
    t = ImageDraw.Draw(img)
    negro, cafe = (28, 26, 24), (96, 70, 40)
    t.text((560, 60), "REPUBLICA DE COLOMBIA", cafe, letra(54), anchor="ma")
    t.text((560, 128), "IDENTIFICACION PERSONAL", cafe, letra(38), anchor="ma")
    t.text((560, 178), "CEDULA DE CIUDADANIA", cafe, letra(46), anchor="ma")
    t.text((80, 290), "NUMERO", cafe, letra(34, False))
    t.text((260, 276), p.con_puntos, negro, letra(58))
    t.text((80, 400), " ".join(x for x in p.apellidos if x), negro, letra(50))
    t.text((80, 462), "APELLIDOS", cafe, letra(24, False))
    t.text((80, 530), " ".join(x for x in p.nombres if x), negro, letra(50))
    t.text((80, 592), "NOMBRES", cafe, letra(24, False))
    t.line([(120, 860), (240, 760), (300, 880), (420, 770), (520, 850), (700, 800)], (40, 40, 60), 6, "curve")
    t.text((80, 940), "FIRMA", cafe, letra(24, False))
    img.paste(cara.resize((500, 640)) if cara else rostro_dibujado(500, 640), (1130, 300))
    return img


def amarilla_respaldo(p: Persona, con_codigo: bool = True) -> Image.Image:
    img = _fondo((236, 222, 170), 3)
    t = ImageDraw.Draw(img)
    negro, cafe = (28, 26, 24), (96, 70, 40)
    t.rectangle((70, 80, 380, 520), (214, 200, 160))
    for r in range(20, 200, 16):
        t.ellipse((225 - r * 0.7, 300 - r, 225 + r * 0.7, 300 + r), outline=(90, 74, 60), width=4)
    t.text((100, 530), "INDICE DERECHO", cafe, letra(26, False))
    t.text((430, 90), "FECHA DE NACIMIENTO", cafe, letra(26, False))
    t.text((800, 76), _fecha(p.nacio, "-"), negro, letra(46))
    nombre, _, depto = p.nacio_en.partition(" (")
    t.text((430, 150), nombre, negro, letra(44))
    t.text((430, 202), f"({depto}" if depto else "", negro, letra(40))
    t.text((430, 256), "LUGAR DE NACIMIENTO", cafe, letra(26, False))
    for x, valor, rotulo in ((430, "1.67", "ESTATURA"), (760, "O+", "G.S. RH"), (1080, p.sexo, "SEXO")):
        t.text((x, 310), valor, negro, letra(44))
        t.text((x, 364), rotulo, cafe, letra(26, False))
    t.text((430, 420), f"{_fecha(p.expedida, '-')} {p.expedida_en}", negro, letra(44))
    t.text((430, 474), "FECHA Y LUGAR DE EXPEDICION", cafe, letra(26, False))
    t.text((1180, 530), "REGISTRADOR NACIONAL", cafe, letra(24, False))
    if con_codigo:
        b = zxingcpp.create_barcode(codigo_de_barras(p), zxingcpp.BarcodeFormat.PDF417, columns=21, ec_level="5")
        barras = Image.fromarray(np.array(zxingcpp.write_barcode_to_image(b, scale=4)))
        img.paste(barras.resize((1580, 330), Image.Resampling.LANCZOS).convert("RGB"), (66, 600))
    pie = f"A-1500150-00123456-{p.sexo}-{p.numero.zfill(10)}-{p.expedida:%Y%m%d}"
    t.text((90, 960), pie, negro, letra(34))
    return img


def digital_frente(p: Persona, cara: Image.Image | None = None) -> Image.Image:
    img = _fondo((206, 222, 232), 5)
    t = ImageDraw.Draw(img)
    negro, azul = (24, 26, 34), (52, 70, 110)
    t.text((66, 52), "CÉDULA DE", azul, letra(40))
    t.text((66, 96), "CIUDADANÍA", azul, letra(40))
    t.text((1660, 48), "REPÚBLICA DE COLOMBIA", azul, letra(66), anchor="ra")
    t.text((1660, 150), f"NUIP {p.con_puntos}", negro, letra(46), anchor="ra")
    img.paste(cara.resize((540, 680)) if cara else rostro_dibujado(540, 680), (70, 170))
    chica, normal = letra(32, False), letra(44)
    filas = [
        (670, 170, "Apellidos", " ".join(x for x in p.apellidos if x)),
        (670, 306, "Nombres", " ".join(x for x in p.nombres if x)),
        (670, 436, "Nacionalidad", "COL"),
        (990, 436, "Estatura", "1.67"),
        (1180, 436, "Sexo", p.sexo),
        (670, 530, "Fecha de nacimiento", _fecha(p.nacio, " ")),
        (1060, 530, "G.S.", "O+"),
        (670, 624, "Lugar de nacimiento", p.nacio_en),
        (670, 760, "Fecha y lugar de expedición", f"{_fecha(p.expedida, ' ')}, {p.expedida_en}"),
        (670, 890, "Fecha de expiración", _fecha(p.vence, " ")),
    ]
    for x, y, rotulo, valor in filas:
        t.text((x, y), rotulo, azul, chica)
        t.text((x, y + 38), valor, negro, normal)
    t.text((70, 890), "Firma", azul, chica)
    return img


def renglones_mecanicos(p: Persona, tipo: str = "IC", pais: str = "COL") -> list[str]:
    from app.modulos.identidad.mecanica import digito

    sin = str.maketrans("ÁÉÍÓÚÑ", "AEIOUN")
    tarjeta = "004512873"
    uno = f"{tipo}COL{tarjeta}{digito(tarjeta)}01001".ljust(30, "<")
    nace, vence = p.nacio.strftime("%y%m%d"), p.vence.strftime("%y%m%d")
    nace, vence = nace + digito(nace), vence + digito(vence)
    opcional = p.numero.ljust(11, "<")
    dos = f"{nace}{p.sexo}{vence}{pais}{opcional}{digito(uno[5:] + nace + vence + opcional)}"
    a, n = ("<".join(x for x in g if x).translate(sin).replace(" ", "<") for g in (p.apellidos, p.nombres))
    return [uno, dos, f"{a}<<{n}".ljust(30, "<")[:30]]


def digital_respaldo(p: Persona, renglones: list[str] | None = None) -> Image.Image:
    img = _fondo((214, 226, 232), 6)
    t = ImageDraw.Draw(img)
    t.text((980, 420), "REGISTRADOR NACIONAL", (52, 70, 110), letra(30, False), anchor="ma")
    t.rectangle((1240, 80, 1620, 460), (240, 240, 240))
    az = np.random.default_rng(3).integers(0, 2, (24, 24))
    qr = Image.fromarray((az * 255).astype(np.uint8)).resize((340, 340), Image.Resampling.NEAREST)
    img.paste(qr.convert("RGB"), (1260, 100))
    mecanica = Path("C:/Windows/Fonts/OCRAEXT.TTF")
    fuente = next((r for r in (mecanica, Path("C:/Windows/Fonts/consola.ttf")) if r.exists()), None)
    f = ImageFont.truetype(str(fuente), 80) if fuente else letra(70)
    for i, r in enumerate(renglones or renglones_mecanicos(p)):
        for j, c in enumerate(r):  # paso fijo, como la impresión real
            t.text((74 + j * 52.6, 700 + i * 110), c, (20, 20, 26), f)
    return img


def tomar(
    img: Image.Image,
    *,
    ancho: int = 3024,
    alto: int = 4032,
    ocupa: float = 0.86,
    giro: float = 1.5,
    inclina: float = 0.02,
    borroso: float = 0.8,
    ruido: float = 4,
    luz: float = 1.0,
    reflejo: float = 0,
    calidad: int = 82,
    semilla: int = 1,
) -> bytes:
    """La «foto» de la cédula sobre una mesa: con perspectiva, sombra, desenfoque, ruido y JPG."""
    az = np.random.default_rng(semilla)
    src = np.asarray(img.convert("RGB"))[..., ::-1]
    mesa = cv2.resize(az.normal(92, 10, (alto // 24, ancho // 24, 3)).astype(np.float32), (ancho, alto))
    mesa += np.array([6, 14, 26], np.float32)
    w = ancho * ocupa
    h = w * src.shape[0] / src.shape[1]
    esquinas = np.float32([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])
    esquinas *= 1 + az.uniform(-inclina, inclina, (4, 1)).astype(np.float32)
    a = np.radians(giro)
    vuelta = np.float32([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
    destino = (esquinas @ vuelta + np.float32([ancho / 2, alto / 2])).astype(np.float32)
    origen = np.float32([[0, 0], [src.shape[1], 0], [src.shape[1], src.shape[0]], [0, src.shape[0]]])
    m = cv2.getPerspectiveTransform(origen, destino)
    puesta = cv2.warpPerspective(src, m, (ancho, alto), flags=cv2.INTER_AREA if w < src.shape[1] else cv2.INTER_CUBIC)
    mascara = cv2.warpPerspective(np.full(src.shape[:2], 255, np.uint8), m, (ancho, alto))[..., None] / 255.0
    foto = mesa * (1 - mascara) + puesta * mascara
    foto *= np.linspace(1.06, 0.86, ancho, dtype=np.float32)[None, :, None] * luz
    if reflejo:
        y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
        cerca = np.exp(
            -(((x - ancho * 0.42) / (ancho * reflejo)) ** 2 + ((y - alto * 0.5) / (alto * reflejo * 0.5)) ** 2)
        )
        foto += cerca[..., None] * 420
    if borroso:
        foto = cv2.GaussianBlur(foto, (0, 0), borroso * ancho / 1500)
    foto += az.normal(0, ruido, (alto, ancho, 1)).astype(np.float32)
    final = Image.fromarray(np.clip(foto, 0, 255).astype(np.uint8)[..., ::-1])
    salida = io.BytesIO()
    final.save(salida, "JPEG", quality=calidad)
    return salida.getvalue()
