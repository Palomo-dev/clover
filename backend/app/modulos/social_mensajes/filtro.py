"""Filtro de datos de contacto y de pago en los mensajes de Clover (módulo puro: sin base de datos ni HTTP).

Para que la venta no salga de la plataforma, el servidor oculta teléfonos, correos, enlaces de pago, datos de
pago y enlaces de contacto externos. Reglas:

- Normalización: se trabaja sobre una «sombra» del texto (NFKC carácter a carácter, minúsculas, sin tildes, sin
  selectores de emoji, teclas «3️⃣» ni caracteres de ancho cero) con un mapa de posiciones al texto ORIGINAL.
  Dentro de un grupo que ya tiene cifras, «o» → 0 e «l»/«i» → 1 (`3OO`, `3l5`). Los números escritos en
  palabras (0 a 999: «tres», «cuarenta y cinco», «trescientos quince») aportan sus cifras.
- Zonas protegidas (cortan cualquier secuencia y nada dentro se oculta): fechas, horas, precios, códigos de
  Clover, números y listas de boletos, porcentajes, cantidades con unidad, años sueltos y enlaces de Clover u
  otros enlaces que no son de pago.
- Tipos: `telefono` (10 cifras 3[0-5]… o 60[1-8]… con o sin 57/+57/0057; 7 cifras solo junto a una palabra de
  contacto; `wa.me`), `correo` (también «arroba … punto com»), `enlace_pago` (dominios de pago o rutas con
  «pago», «pay», «checkout», «cobro»), `dato_pago` (tarjeta con Luhn, cuenta junto a palabras bancarias, llave
  Bre-B) y `contacto` (Telegram, grupos de WhatsApp, Instagram, Facebook, TikTok).
- Falsos positivos: ante la duda se prefiere NO ocultar precios, fechas, horas, cantidades ni números de boleto.
"""

from __future__ import annotations

import re
import unicodedata
from bisect import bisect_left
from dataclasses import dataclass, field
from functools import lru_cache
from itertools import pairwise

TIPOS = ("telefono", "correo", "enlace_pago", "dato_pago", "contacto")
MARCADORES = {
    "telefono": "[teléfono oculto]",
    "correo": "[correo oculto]",
    "enlace_pago": "[enlace de pago oculto]",
    "dato_pago": "[dato de pago oculto]",
    "contacto": "[enlace de contacto oculto]",
}
_GRAVEDAD = {"enlace_pago": 5, "dato_pago": 4, "telefono": 3, "correo": 2, "contacto": 1}


@dataclass(frozen=True)
class Hallazgo:
    """Dato oculto, con posiciones en el texto ORIGINAL (`fin` exclusivo)."""

    tipo: str
    inicio: int
    fin: int


@dataclass(frozen=True)
class Fragmento:
    """Dónde quedó cada marcador en el texto FILTRADO."""

    tipo: str
    inicio: int
    fin: int
    etiqueta: str


@dataclass(frozen=True)
class Resultado:
    """Texto filtrado, hallazgos en el original y fragmentos en el filtrado."""

    original: str
    texto: str
    hallazgos: list[Hallazgo] = field(default_factory=list)
    fragmentos: list[Fragmento] = field(default_factory=list)

    @property
    def tipos(self) -> list[str]:
        """Tipos únicos en orden de aparición."""
        vistos: list[str] = []
        for h in self.hallazgos:
            if h.tipo not in vistos:
                vistos.append(h.tipo)
        return vistos

    @property
    def hubo_filtro(self) -> bool:
        return bool(self.hallazgos)


# ---------------------------------------------------------------------------------------------------------------
# Sombra normalizada
# ---------------------------------------------------------------------------------------------------------------

_QUITAR = frozenset("️︎⃣​‌‍⁠﻿­‎‏")
_TOKEN_ALNUM = re.compile(r"[a-z0-9]+")
_LETRAS_CIFRA = str.maketrans({"o": "0", "l": "1", "i": "1"})
_UNIDAD_LITROS = re.compile(r"[0-9]+[li]")


@lru_cache(maxsize=8192)
def _normalizar_caracter(c: str) -> str:
    """NFKC, minúsculas, sin tildes ni caracteres invisibles; cifras de cualquier sistema → ASCII."""
    if c in _QUITAR:
        return ""
    salida = []
    for ch in unicodedata.normalize("NFD", unicodedata.normalize("NFKC", c).lower()):
        if ch in _QUITAR or unicodedata.combining(ch):
            continue
        if not ("0" <= ch <= "9"):
            decimal = unicodedata.decimal(ch, None)
            if decimal is not None:
                ch = str(decimal)
        salida.append(ch)
    return "".join(salida)


def _convertir_letras_en_cifras(s: str) -> str:
    """En grupos con al menos una cifra real y solo letras o/l/i: «3oo» → «300», «3l5» → «315»."""
    partes: list[str] = []
    ultimo = 0
    for m in _TOKEN_ALNUM.finditer(s):
        tok = m.group()
        if tok.isdigit() or not any(c.isdigit() for c in tok):
            continue
        if not {c for c in tok if not c.isdigit()} <= {"o", "l", "i"}:
            continue
        if _UNIDAD_LITROS.fullmatch(tok):  # «400l» son litros, no un 1
            continue
        partes.append(s[ultimo : m.start()])
        partes.append(tok.translate(_LETRAS_CIFRA))
        ultimo = m.end()
    if not partes:
        return s
    partes.append(s[ultimo:])
    return "".join(partes)


def _sombra(texto: str) -> tuple[str, list[int]]:
    """Devuelve la sombra y, para cada carácter de ella, su posición en el original."""
    caracteres: list[str] = []
    mapa: list[int] = []
    for i, c in enumerate(texto):
        t = c.lower() if c.isascii() else _normalizar_caracter(c)
        for ch in t:
            caracteres.append(ch)
            mapa.append(i)
    return _convertir_letras_en_cifras("".join(caracteres)), mapa


# ---------------------------------------------------------------------------------------------------------------
# Patrones
# ---------------------------------------------------------------------------------------------------------------

_SEP = r"[ \t.\-/_•*|,]"
_ANTES = rf"(?<![0-9])(?<![0-9]{_SEP})"  # el número no continúa una secuencia anterior
_DESPUES = rf"(?![0-9])(?!{_SEP}[0-9])"  # ni sigue en otra posterior
_NUM = r"(?:\d{1,3}(?:[.,]\d{3})+(?:,\d+)?|\d{1,6}(?:[.,]\d{1,2})?)"  # cantidad o precio, nunca 10 cifras seguidas
_UNIDADES = (
    r"boletos?|boletas?|numeros|compradores?|rifas?|vendid[oa]s?|disponibles|participantes|personas|premios?|"
    r"ganadores?|sorteos?|seguidores|cuotas|puestos|cifras|unidades|anos|meses|dias|horas|minutos|mins?|segundos|"
    r"veces|l|lts?|litros?|cc|ml|kg|kilos?|g|gr|gramos|km|kms|m|mts|metros?|cm|mm|pulgadas|gb|tb|mb|hp|w|v|mah"
)

_ZONAS = [
    # Precios.
    re.compile(r"\$\s*(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?(?:\s*(?:millones|millon|mil|cop|pesos))?"),
    re.compile(rf"{_ANTES}{_NUM}\s*(?:millones|millon|mill|mil|cop|pesos|lucas|k)\b"),
    # Porcentajes y cantidades con unidad.
    re.compile(rf"{_ANTES}{_NUM}\s*(?:%|por\s*ciento)"),
    re.compile(rf"{_ANTES}{_NUM}\s*(?:{_UNIDADES})\b"),
    # Códigos de Clover y resoluciones.
    re.compile(r"\b(?:ensayo-)?(?:rf|clv|rp|sn|ap|cv|gr|us|pg|da|arc|rad)-[a-z0-9]+(?:-[a-z0-9]+)*"),
    re.compile(r"\bres(?:olucion)?\.?\s*(?:n\.?\s?o\.?\s*)?\d+(?:\s+de\s+\d{4})?"),
    # Números de boleto aislados: «N.º 0427», «No. 0427», «número 0427», «boleto 0427», «el 0427», «#0427».
    re.compile(
        rf"(?:\b(?:n\.?\s?o\.?|nro\.?|num\.?|numero|boletos?|boletas?|el|serie|premio\s+mayor)\s*#?|#)\s*\d{{1,5}}"
        rf"{_DESPUES}"
    ),
    # Valores con palabra de precio delante: «el premio es 1500000», «vale 25000».
    re.compile(
        r"\b(?:precio|precios|valor|vale|valen|cuesta|cuestan|costo|premio|total)\s*:?\s+"
        rf"(?:(?:es|de|del|son|seria|en)\s+){{0,2}}\$?\s*(?:\d{{1,3}}(?:[.,]\d{{3}})+|\d{{1,8}}){_DESPUES}"
    ),
    # Años sueltos.
    re.compile(rf"{_ANTES}(?:19|20)\d{{2}}{_DESPUES}"),
]
_FECHA_DMA = re.compile(rf"{_ANTES}(\d{{1,2}})([/\-.])(\d{{1,2}})\2(\d{{4}}|\d{{2}}){_DESPUES}")
_FECHA_AMD = re.compile(rf"{_ANTES}(?:19|20)\d{{2}}([/\-.])(\d{{1,2}})\1(\d{{1,2}}){_DESPUES}")
_FECHA_DM = re.compile(rf"{_ANTES}(\d{{1,2}})/(\d{{1,2}}){_DESPUES}")
_HORA = re.compile(r"(?<![0-9])(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*[ap]\.?\s?m\.?)?")
_LISTA = re.compile(rf"{_ANTES}\d{{3,5}}(?:\s*,\s*\d{{3,5}})+(?:\s*,?\s*\b(?:y|e|o)\s+\d{{3,5}})?{_DESPUES}")

_CONTACTO = re.compile(
    r"\b(?:llamame|llamenme|llama|llamar|llamarme|marca|marcame|tel|telf|tlf|telefono|cel|celular|whatsapp|whatsap|"
    r"whats|wasap|wsp|wpp|fijo|numero|num|escribeme|escribame|contacto)\b"
)
_BANCARIAS = re.compile(
    r"\b(?:cuentas?|ahorros?|corriente|consigna|consigname|consignar|consignacion|consignen|transfiere|"
    r"transfiereme|transferir|transferencia|nequi|daviplata|bancolombia|davivienda|bbva|bancos?)\b"
)
_LLAVE = re.compile(r"\b(?:llaves?|bre\s?-?\s?b|breb|transfiya|nequi|daviplata)\b")
_ARROBA_LLAVE = re.compile(r"(?<![a-z0-9._%+\-])@[a-z0-9][a-z0-9._\-]*[a-z0-9]|(?<![a-z0-9._%+\-])@[a-z0-9]")
_PALABRA = re.compile(r"[a-z0-9]+")

# Enlaces y correos.
_TLD = (
    r"(?:com|co|me|la|li|ee|net|org|io|app|link|ly|gl|to|info|biz|store|shop|site|online|xyz|example|page|club|tv|"
    r"us|es|mx|ar|cl|pe|ec|uy|br|am|gg|cc|ws|edu|gov|dev|ai|lat|live|pay|money|bank|digital|tech)"
)
_ETIQUETA = r"[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?"
_PUNTO_DISFRAZADO = (
    r"(?:\s+\.\s+|\s*\[\s*(?:\.|punto|dot)\s*\]\s*|\s*\(\s*(?:\.|punto|dot)\s*\)\s*|\s*\{\s*(?:\.|punto|dot)\s*\}\s*"
    r"|\s+(?:punto|dot)\s+|\.)"
)
_PUNTO_DISFRAZADO_RE = re.compile(_PUNTO_DISFRAZADO)
_ENLACE = re.compile(
    rf"(?<![a-z0-9@.\-])(?:https?://)?(?P<host>(?:{_ETIQUETA}\.){{1,6}}{_TLD})(?![a-z0-9\-])(?::\d{{1,5}})?"
    r"(?P<ruta>[/?#][^\s<>\"'«»]*)?"
)
_ENLACE_DISFRAZADO = re.compile(
    rf"(?<![a-z0-9@.\-])(?:https?\s*:\s*/\s*/\s*)?(?P<host>{_ETIQUETA}(?:{_PUNTO_DISFRAZADO}{_ETIQUETA}){{0,4}}?"
    rf"{_PUNTO_DISFRAZADO}{_TLD})(?![a-z0-9\-])(?P<ruta>\s*/\s*[^\s<>\"'«»]+(?:/[^\s<>\"'«»]*)*|/[^\s<>\"'«»]*)?"
)
_LOCAL = r"(?<![a-z0-9._%+\-])(?P<local>[a-z0-9][a-z0-9._%+\-]*)"
_CORREO = re.compile(
    rf"{_LOCAL}@(?P<dominio>[a-z0-9\-]+(?:\.[a-z0-9\-]+){{0,5}})\.(?P<tld>[a-z]{{2,24}})(?![a-z0-9\-])"
)
_ARROBA_DISFRAZADA = r"(?:@|\s+@\s+|\s*[\[\(\{]\s*(?:at|arroba|@)\s*[\]\)\}]\s*|\s+(?:arroba|at)\s+)"
_CORREO_DISFRAZADO = re.compile(
    rf"{_LOCAL}{_ARROBA_DISFRAZADA}(?P<dominio>{_ETIQUETA}(?:{_PUNTO_DISFRAZADO}{_ETIQUETA}){{0,4}}?)"
    rf"{_PUNTO_DISFRAZADO}(?P<tld>{_TLD})(?![a-z0-9\-])"
)

# Marcas de pago: por subcadena en el dominio, salvo las cortas, que deben ser una etiqueta completa.
_MARCAS_PAGO = (
    "nequi",
    "daviplata",
    "mercadopago",
    "mpago",
    "wompi",
    "payu",
    "epayco",
    "paypal",
    "sistecredito",
    "bancolombia",
    "davivienda",
    "bbva",
    "transfiya",
    "stripe",
)
_ETIQUETAS_PAGO = frozenset({"pse", "bold", "addi"})
_PALABRAS_PAGO = ("pago", "pagar", "pay", "checkout", "cobro", "cobrar")
_SEGUNDO_NIVEL = frozenset({"com", "net", "org", "gov", "edu", "co", "mil"})


# ---------------------------------------------------------------------------------------------------------------
# Números escritos en palabras
# ---------------------------------------------------------------------------------------------------------------

_UNIDADES_PAL = {
    "cero": 0, "uno": 1, "un": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4,
    "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9,
}  # fmt: skip
_ESPECIALES = {
    "diez": 10, "once": 11, "doce": 12, "trece": 13, "catorce": 14, "quince": 15, "dieciseis": 16,
    "diecisiete": 17, "dieciocho": 18, "diecinueve": 19, "veinte": 20, "veintiuno": 21, "veintiun": 21,
    "veintiuna": 21, "veintidos": 22, "veintitres": 23, "veinticuatro": 24, "veinticinco": 25, "veintiseis": 26,
    "veintisiete": 27, "veintiocho": 28, "veintinueve": 29,
}  # fmt: skip
_DECENAS = {
    "treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60,
    "setenta": 70, "ochenta": 80, "noventa": 90,
}  # fmt: skip
_CENTENAS = {"cien": 100, "ciento": 100}
for _raiz, _valor in (
    ("doscient", 200), ("trescient", 300), ("cuatrocient", 400), ("quinient", 500),
    ("seiscient", 600), ("setecient", 700), ("ochocient", 800), ("novecient", 900),
):  # fmt: skip
    _CENTENAS[f"{_raiz}os"] = _valor
    _CENTENAS[f"{_raiz}as"] = _valor
_SEPARADORAS = frozenset({"guion", "espacio", "punto"})

_TOKEN = re.compile(r"(?P<d>[0-9]+)|(?P<p>[a-z]+)|(?P<s>[ \t.\-()/_•*|,+])|(?P<o>.)", re.S)


# ---------------------------------------------------------------------------------------------------------------
# Análisis
# ---------------------------------------------------------------------------------------------------------------


@dataclass
class _Deteccion:
    """Hallazgo interno sobre la sombra, con la máscara que verá el panel de moderación."""

    tipo: str
    inicio: int
    fin: int
    mascara: str


@dataclass
class _Item:
    clase: str  # "num", "sep" o "corte"
    inicio: int
    fin: int
    cifras: str = ""
    palabra: bool = False


class _Contexto:
    def __init__(self, texto: str) -> None:
        self.texto = texto
        self.s, self.mapa = _sombra(texto)
        self.protegido = bytearray(len(self.s))
        self.inicios_palabra = [m.start() for m in _PALABRA.finditer(self.s)]
        self._claves: dict[str, list[tuple[int, int]]] = {}

    def proteger(self, inicio: int, fin: int) -> None:
        self.protegido[inicio:fin] = b"\x01" * (fin - inicio)

    def esta_protegido(self, inicio: int, fin: int) -> bool:
        return any(self.protegido[inicio:fin])

    def palabras_entre(self, a: int, b: int) -> int:
        if b <= a:
            return 0
        return bisect_left(self.inicios_palabra, b) - bisect_left(self.inicios_palabra, a)

    def claves(self, nombre: str, patron: re.Pattern[str]) -> list[tuple[int, int]]:
        if nombre not in self._claves:
            self._claves[nombre] = [m.span() for m in patron.finditer(self.s)]
        return self._claves[nombre]

    def cerca(self, claves: list[tuple[int, int]], inicio: int, fin: int, antes: int, despues: int) -> bool:
        for ki, kf in claves:
            if kf <= inicio and self.palabras_entre(kf, inicio) <= antes:
                return True
            if ki >= fin and self.palabras_entre(fin, ki) <= despues:
                return True
        return False

    def original(self, inicio: int, fin: int) -> tuple[int, int]:
        """Convierte un tramo de la sombra al original (incluye los invisibles quitados al final)."""
        oi = self.mapa[inicio]
        of = self.mapa[fin] if fin < len(self.mapa) else len(self.texto)
        return oi, max(of, self.mapa[fin - 1] + 1)


def _clasificar_enlace(host: str, ruta: str) -> str | None:
    """«clover», un tipo de hallazgo o None (enlace que no se oculta)."""
    host = host.removeprefix("www.")
    etiquetas = host.split(".")
    if host in ("goclover.app", "clover.example") or host.endswith((".goclover.app", ".clover.example")):
        return "clover"
    if host in ("wa.me", "wa.link", "api.whatsapp.com") or (host.endswith("whatsapp.com") and "phone=" in ruta):
        return "telefono"
    if any(m in host for m in _MARCAS_PAGO) or _ETIQUETAS_PAGO.intersection(etiquetas):
        return "enlace_pago"
    # Dominio registrable: «nequi.com.co» → tres etiquetas; «nequi.me» → dos.
    n = 3 if len(etiquetas) >= 3 and etiquetas[-2] in _SEGUNDO_NIVEL and len(etiquetas[-1]) == 2 else 2
    nombre = ".".join(etiquetas[:-1] if n == 2 else etiquetas[:-2])
    if any(p in nombre for p in _PALABRAS_PAGO) or any(p in ruta for p in _PALABRAS_PAGO):
        return "enlace_pago"
    if (
        host in ("t.me", "telegram.me", "telegram.org", "telegram.dog", "m.me", "fb.me", "fb.com", "instagr.am")
        or host.endswith(("chat.whatsapp.com", "instagram.com", "facebook.com", "tiktok.com"))
        or host == "whatsapp.com"
    ):
        return "contacto"
    return None


# Terminaciones que también son palabras: «800 mil pesos.Me gusta» no es un enlace. Con «/», «www» o «http» sí.
_TLD_PALABRA = frozenset({"me", "la", "es", "us", "ai", "am", "to", "live", "pay", "online"})


def lleva_a_otro_sitio(texto: str) -> bool:
    """¿Trae un enlace que no es de Clover? En un mensaje privado se permiten; en público (el en vivo), no."""
    for m in _ENLACE.finditer(_Contexto(texto).s):
        host, ruta = m.group("host"), m.group("ruta") or ""
        if _clasificar_enlace(host, ruta) == "clover":
            continue
        explicito = bool(ruta) or host.startswith("www.") or m.group().startswith("http")
        if explicito or host.rsplit(".", 1)[-1] not in _TLD_PALABRA:
            return True
    return False


def _detectar_enlaces(ctx: _Contexto) -> list[_Deteccion]:
    s = ctx.s
    dets: list[_Deteccion] = []
    for patron, disfrazado in ((_ENLACE, False), (_ENLACE_DISFRAZADO, True)):
        for m in patron.finditer(s):
            host = m.group("host")
            if disfrazado:
                host = _PUNTO_DISFRAZADO_RE.sub(".", host)
            host = re.sub(r"\s+", "", host).removeprefix("www.")
            ruta_cruda = m.group("ruta") or ""
            ruta = ruta_cruda.rstrip(".,;:!?)]}»”'\"")
            fin = m.end() - (len(ruta_cruda) - len(ruta))
            tipo = _clasificar_enlace(host, re.sub(r"\s+", "", ruta))
            if tipo is None:
                if not disfrazado:
                    ctx.proteger(m.start(), fin)  # otros enlaces: no se ocultan ni se miran por dentro
                continue
            ctx.proteger(m.start(), fin)
            if tipo != "clover":
                dets.append(_Deteccion(tipo, m.start(), fin, f"{host}/••••••"))
    return dets


def _detectar_correos(ctx: _Contexto) -> list[_Deteccion]:
    dets: list[_Deteccion] = []
    for patron in (_CORREO, _CORREO_DISFRAZADO):
        for m in patron.finditer(ctx.s):
            if ctx.esta_protegido(m.start(), m.end()):
                continue
            mascara = f"{m.group('local')[:2]}•••@•••.{m.group('tld')}"
            dets.append(_Deteccion("correo", m.start(), m.end(), mascara))
    for d in dets:
        ctx.proteger(d.inicio, d.fin)
    return dets


def _marcar_zonas(ctx: _Contexto) -> None:
    s = ctx.s
    for patron in _ZONAS:
        for m in patron.finditer(s):
            ctx.proteger(*m.span())
    for m in _FECHA_DMA.finditer(s):
        if 1 <= int(m.group(1)) <= 31 and 1 <= int(m.group(3)) <= 12:
            ctx.proteger(*m.span())
    for m in _FECHA_AMD.finditer(s):
        if 1 <= int(m.group(2)) <= 12 and 1 <= int(m.group(3)) <= 31:
            ctx.proteger(*m.span())
    for m in _FECHA_DM.finditer(s):
        if 1 <= int(m.group(1)) <= 31 and 1 <= int(m.group(2)) <= 12:
            ctx.proteger(*m.span())
    for m in _HORA.finditer(s):
        if int(m.group(1)) <= 24 and int(m.group(2)) <= 59:
            ctx.proteger(*m.span())
    for m in _LISTA.finditer(s):
        grupos = re.findall(r"\d+", m.group())
        if len({len(g) for g in grupos}) == 1 and (len(grupos) >= 3 or re.search(r"\b[yeo]\s", m.group())):
            ctx.proteger(*m.span())


def _detectar_llaves(ctx: _Contexto) -> list[_Deteccion]:
    dets: list[_Deteccion] = []
    claves = ctx.claves("llave", _LLAVE)
    for m in _ARROBA_LLAVE.finditer(ctx.s):
        if ctx.esta_protegido(m.start(), m.end()):
            continue
        if ctx.cerca(claves, m.start(), m.end(), 4, 4):
            dets.append(_Deteccion("dato_pago", m.start(), m.end(), MARCADORES["dato_pago"]))
            ctx.proteger(m.start(), m.end())
    return dets


def _siguiente_palabra(toks: list[tuple[str, int, int, str]], j: int, ctx: _Contexto) -> int | None:
    """Índice de la siguiente palabra separada solo por espacios, si no está protegida."""
    k = j
    while k < len(toks) and toks[k][0] == "s" and toks[k][3] in " \t":
        k += 1
    if k == j or k >= len(toks) or toks[k][0] != "p" or ctx.esta_protegido(toks[k][1], toks[k][2]):
        return None
    return k


def _leer_decenas(toks: list[tuple[str, int, int, str]], i: int, ctx: _Contexto) -> tuple[int, int] | None:
    w = toks[i][3]
    if w in _DECENAS:
        k = _siguiente_palabra(toks, i + 1, ctx)
        if k is not None and toks[k][3] == "y":
            k2 = _siguiente_palabra(toks, k + 1, ctx)
            if k2 is not None and _UNIDADES_PAL.get(toks[k2][3], 0) > 0:
                return _DECENAS[w] + _UNIDADES_PAL[toks[k2][3]], k2
        return _DECENAS[w], i
    if w in _ESPECIALES:
        return _ESPECIALES[w], i
    if w in _UNIDADES_PAL:
        return _UNIDADES_PAL[w], i
    return None


def _leer_numero(toks: list[tuple[str, int, int, str]], i: int, ctx: _Contexto) -> tuple[int, int] | None:
    """Lee un número en palabras (0 a 999) desde el token `i`; devuelve (valor, índice del último token)."""
    w = toks[i][3]
    if w in _CENTENAS:
        valor = _CENTENAS[w]
        if w != "cien":
            k = _siguiente_palabra(toks, i + 1, ctx)
            if k is not None and toks[k][3] != "cero":
                resto = _leer_decenas(toks, k, ctx)
                if resto is not None:
                    return valor + resto[0], resto[1]
        return valor, i
    return _leer_decenas(toks, i, ctx)


def _items(ctx: _Contexto) -> list[_Item]:
    toks = [(m.lastgroup or "o", m.start(), m.end(), m.group()) for m in _TOKEN.finditer(ctx.s)]
    items: list[_Item] = []
    i = 0
    while i < len(toks):
        clase, a, b, valor = toks[i]
        if ctx.esta_protegido(a, b):
            items.append(_Item("corte", a, b))
        elif clase == "d":
            items.append(_Item("num", a, b, valor))
        elif clase == "s" or (clase == "p" and valor in _SEPARADORAS):
            items.append(_Item("sep", a, b))
        elif clase == "p" and (leido := _leer_numero(toks, i, ctx)) is not None:
            numero, j = leido
            items.append(_Item("num", a, toks[j][2], str(numero), palabra=True))
            i = j + 1
            continue
        else:
            items.append(_Item("corte", a, b))
        i += 1
    return items


def _secuencias(items: list[_Item]) -> list[list[_Item]]:
    """Grupos de cifras (o números en palabras) unidos solo por separadores."""
    secuencias: list[list[_Item]] = []
    actual: list[_Item] = []
    largo_sep = 0
    for it in items:
        if it.clase == "num":
            actual.append(it)
            largo_sep = 0
        elif it.clase == "sep" and actual:
            largo_sep += it.fin - it.inicio
            if largo_sep > 12:
                secuencias.append(actual)
                actual = []
        elif actual:
            secuencias.append(actual)
            actual = []
            largo_sep = 0
    if actual:
        secuencias.append(actual)
    return secuencias


def _luhn(cifras: str) -> bool:
    total = 0
    for i, c in enumerate(reversed(cifras)):
        n = int(c)
        if i % 2:
            n = n * 2 - 9 if n > 4 else n * 2
        total += n
    return total % 10 == 0


def _es_telefono_10(c: str) -> bool:
    return len(c) == 10 and ((c[0] == "3" and c[1] in "012345") or (c[:2] == "60" and c[2] in "12345678"))


def _nucleo_exacto(cifras: str) -> str | None:
    """Teléfono de 10 cifras, quitando el prefijo 57 / 0057 si lo hay."""
    for c in (cifras, cifras[4:] if cifras.startswith("0057") else "", cifras[2:] if cifras.startswith("57") else ""):
        if _es_telefono_10(c):
            return c
    return None


def _ventana_telefono(cifras: str) -> str | None:
    """Teléfono válido dentro de una secuencia más larga (la secuencia se oculta completa)."""
    for i in range(len(cifras) - 9):
        if _es_telefono_10(cifras[i : i + 10]):
            return cifras[i : i + 10]
    return None


def _es_miles(ctx: _Contexto, seq: list[_Item]) -> bool:
    """«2.500.000» o «3.000.000.000» sin signo: es una cantidad, no un teléfono."""
    if len(seq) < 3 or any(it.palabra for it in seq):
        return False
    for a, b in pairwise(seq):
        if ctx.s[a.fin : b.inicio] not in (".", ","):
            return False
    return 1 <= len(seq[0].cifras) <= 3 and all(len(it.cifras) == 3 for it in seq[1:])


def _mascara_telefono(ctx: _Contexto, seq: list[_Item], nucleo: str) -> str:
    if not any(it.palabra for it in seq):
        if len(nucleo) == 10:
            return f"{nucleo[0]}•• ••• ••{nucleo[-2:]}"
        return nucleo[0] + "•" * max(len(nucleo) - 3, 1) + nucleo[-2:]

    # Escrito con palabras: se conservan las tres primeras cifras y las dos últimas tal como se escribieron.
    def texto_item(it: _Item) -> str:
        oi, of = ctx.original(it.inicio, it.fin)
        return ctx.texto[oi:of]

    inicio: list[_Item] = []
    cuenta = 0
    for it in seq:
        if cuenta + len(it.cifras) > 3:
            break
        inicio.append(it)
        cuenta += len(it.cifras)
    final: list[_Item] = []
    cuenta = 0
    for it in reversed(seq[len(inicio) :]):
        if cuenta + len(it.cifras) > 2:
            break
        final.insert(0, it)
        cuenta += len(it.cifras)
    partes = [texto_item(it) for it in inicio]
    if len(inicio) + len(final) < len(seq):
        partes.append("•••• ••••")
    partes.extend(texto_item(it) for it in final)
    return " ".join(partes)


def _detectar_secuencias(ctx: _Contexto) -> list[_Deteccion]:
    dets: list[_Deteccion] = []
    s = ctx.s
    contacto = ctx.claves("contacto", _CONTACTO)
    bancarias = ctx.claves("bancarias", _BANCARIAS)
    for seq in _secuencias(_items(ctx)):
        # «un»/«una» en los extremos son artículos, no cifras.
        while seq and seq[0].palabra and s[seq[0].inicio : seq[0].fin] in ("un", "una"):
            seq = seq[1:]
        while seq and seq[-1].palabra and s[seq[-1].inicio : seq[-1].fin] in ("un", "una"):
            seq = seq[:-1]
        if not seq:
            continue
        cifras = "".join(it.cifras for it in seq)
        if len(cifras) < 6:
            continue
        inicio, fin = seq[0].inicio, seq[-1].fin
        tipo: str | None = None
        mascara = ""
        if 13 <= len(cifras) <= 19 and _luhn(cifras):
            tipo, mascara = "dato_pago", "[número de tarjeta oculto]"
        elif _es_miles(ctx, seq):
            continue
        elif (nucleo := _nucleo_exacto(cifras)) is not None:
            tipo, mascara = "telefono", _mascara_telefono(ctx, seq, nucleo)
        elif ctx.cerca(bancarias, inicio, fin, 6, 6):
            tipo, mascara = "dato_pago", MARCADORES["dato_pago"]
        else:
            if (ventana := _ventana_telefono(cifras)) is not None:
                tipo, mascara = "telefono", _mascara_telefono(ctx, seq, ventana)
            elif len(cifras) == 7 and cifras[0] in "2345678" and ctx.cerca(contacto, inicio, fin, 4, -1):
                tipo, mascara = "telefono", _mascara_telefono(ctx, seq, cifras)
        if tipo is None:
            continue
        # Incluye «+» y paréntesis pegados: «+57 …», «(300) …».
        while inicio > 0 and s[inicio - 1] in "+(" and not ctx.protegido[inicio - 1]:
            inicio -= 1
        if fin < len(s) and s[fin] == ")" and s[inicio:fin].count("(") > s[inicio:fin].count(")"):
            fin += 1
        dets.append(_Deteccion(tipo, inicio, fin, mascara))
    return dets


def _fusionar(ctx: _Contexto, dets: list[_Deteccion]) -> list[_Deteccion]:
    """Pasa al original, ordena y une los que se solapan; gana el tipo más grave."""
    en_original = []
    for d in dets:
        oi, of = ctx.original(d.inicio, d.fin)
        en_original.append(_Deteccion(d.tipo, oi, of, d.mascara))
    en_original.sort(key=lambda d: (d.inicio, -d.fin))
    unidos: list[_Deteccion] = []
    for d in en_original:
        if unidos and d.inicio < unidos[-1].fin:
            ultimo = unidos[-1]
            ultimo.fin = max(ultimo.fin, d.fin)
            if _GRAVEDAD[d.tipo] > _GRAVEDAD[ultimo.tipo]:
                ultimo.tipo, ultimo.mascara = d.tipo, d.mascara
        else:
            unidos.append(d)
    return unidos


def _analizar(texto: str) -> list[_Deteccion]:
    if not texto:
        return []
    ctx = _Contexto(texto)
    dets = _detectar_enlaces(ctx)
    dets += _detectar_correos(ctx)
    _marcar_zonas(ctx)
    dets += _detectar_llaves(ctx)
    dets += _detectar_secuencias(ctx)
    return _fusionar(ctx, dets)


# ---------------------------------------------------------------------------------------------------------------
# Interfaz pública
# ---------------------------------------------------------------------------------------------------------------


def detectar(texto: str) -> list[Hallazgo]:
    """Hallazgos en el texto original, ordenados y sin solaparse."""
    return [Hallazgo(d.tipo, d.inicio, d.fin) for d in _analizar(texto)]


def filtrar(texto: str) -> Resultado:
    """Reemplaza cada hallazgo por su marcador y dice dónde quedó cada uno."""
    hallazgos = detectar(texto)
    partes: list[str] = []
    fragmentos: list[Fragmento] = []
    pos = 0
    largo = 0
    for h in hallazgos:
        partes.append(texto[pos : h.inicio])
        largo += h.inicio - pos
        etiqueta = MARCADORES[h.tipo]
        fragmentos.append(Fragmento(h.tipo, largo, largo + len(etiqueta), etiqueta))
        partes.append(etiqueta)
        largo += len(etiqueta)
        pos = h.fin
    partes.append(texto[pos:])
    return Resultado(original=texto, texto="".join(partes), hallazgos=hallazgos, fragmentos=fragmentos)


def enmascarar(texto: str) -> str:
    """Para el panel de moderación: el original con cada hallazgo enmascarado, nunca completo."""
    partes: list[str] = []
    pos = 0
    for d in _analizar(texto):
        partes.append(texto[pos : d.inicio])
        partes.append(d.mascara)
        pos = d.fin
    partes.append(texto[pos:])
    return "".join(partes)
