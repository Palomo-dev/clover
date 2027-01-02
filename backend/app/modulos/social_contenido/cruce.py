"""¿Lo que dice el video es lo de la rifa? Cruza lo que se oye y lo que está escrito con lo que el rifador declaró.

Solo mira lo que se dijo con todas sus letras: el modelo («iPhone 15»), la marca, si ofrece otro premio o dinero de más,
cuánto vale el premio, cuánto vale el boleto, el día del sorteo y la lotería. Si algo no se dice, no pasa nada; si se
dice distinto, muestra la frase y el segundo y decide una persona: un «quince» mal oído no puede rechazar a nadie.

Nombrar otra cosa no es ofrecerla: «mejor que un Samsung» o «cambié mi iPhone 12» no cuentan. Cuenta cuando lo presenta
como premio («rifamos este…», «te ganas un…», «un iPhone 13 y un…»). Lo que ya pasó, lo de otra rifa y lo que vale en
otro lado también son menciones, hasta que vuelve a hablar de lo que se gana hoy. Se califica con las frases de
`tests/social_contenido/frases_honestas.txt`.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from app.core.dinero import MONEDA, formato_pesos
from app.modulos.social_contenido.escucha.voz import Palabra
from app.modulos.social_contenido.vision import catalogo
from app.modulos.social_contenido.vision.texto import llano

_UNIDADES = {
    w: n
    for n, w in enumerate(
        (
            *("cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"),
            *(
                "diez",
                "once",
                "doce",
                "trece",
                "catorce",
                "quince",
                "dieciseis",
                "diecisiete",
                "dieciocho",
                "diecinueve",
            ),
            *(
                "veinte",
                "veintiuno",
                "veintidos",
                "veintitres",
                "veinticuatro",
                "veinticinco",
                "veintiseis",
                "veintisiete",
                "veintiocho",
                "veintinueve",
            ),
        )
    )
}
_UNIDADES |= {"un": 1, "una": 1, "veintiun": 21, "primero": 1}
_DECENAS = {"treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60, "setenta": 70, "ochenta": 80, "noventa": 90}
_CIENTOS = {"cien": 100, "ciento": 100, "doscientos": 200, "trescientos": 300, "cuatrocientos": 400, "quinientos": 500}
_CIENTOS |= {"seiscientos": 600, "setecientos": 700, "ochocientos": 800, "novecientos": 900}
_MESES = (
    *("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre"),
    *("noviembre", "diciembre"),
)
_BOLETO = re.compile(r"bolet(?:a|o|as|os|ica|icas|ico|icos)|numer(?:o|os|ito|itos)|puest(?:o|os|ico|icos)|tiquetes?")
_VALE = re.compile(r"val(?:e|en|or|orad[oa])|cuestan?|avaluad[oa]|precio|costo")
_JUEGA = re.compile(r"juegan?|juega[ns]?|jugamos|jugaremos|jugara|jugar|sorte\w+")
_SORTEO = re.compile(rf"{_JUEGA.pattern}|rif(?:a|amos|aremos|ando)")
# Entre «sorteo» y la fecha, dicen que la fecha es de otra cosa: «compra hasta el 14 de marzo».
_OTRO_PLAZO = re.compile(r"hasta|antes|compr\w+|cierr\w+|cerr\w+|vend\w+|ventas?|plazo|desde|entreg\w+|lanz\w+")
_LUCAS = ("lucas", "luquitas", "barras")
_PESOS = ("pesos", "pesitos")
_MILLON = ("millon", "millones", "palos", "palo")
# Así se presenta el premio, y así se nombra otra cosa sin ofrecerla.
_OFRECE = re.compile(
    r"rif(?:a|o|amos|aremos|ando)|sorte(?:o|amos|aremos|ando)|gan(?:a|ar|as|ate|arte|aras|arse|atelo|atela)|"
    r"llev(?:a|ar|as|ate|arte|aras|arse)|premios?|regal(?:o|amos|aremos)|entreg(?:o|amos|aremos)|est(?:e|a|os|as)"
)
_NO_OFRECE = re.compile(
    r"no|ni|sin|que|como|contra|versus|vs|entre|mejor|peor|parecid[oa]s?|igual|diferencia|compar\w+|cualquier|ningun|"
    r"para|por|con|de|del|al|a|en|mi|mis|tu|tus|su|sus|tenia|tengo|cambi\w+|compatible|tipo|marca|tienda|app|"
    r"cargador\w*|fundas?|forros?|vidrio|pantalla|cables?|procesador|camaras?|sensor|chip|bateria|llantas?|frenos|"
    r"motor|tarjeta|memoria|control|casco|parlantes?|audifonos|sonido|sistema"
)
_LEJOS = 8  # palabras entre que lo ofrece y lo que ofrece
_Y = ("y", "e", "mas", "ademas", "tambien", "con")
_UN = ("un", "una", "otro", "otra", "el", "la", "este", "esta")
_DETALLE = ("pro", "max", "plus", "ultra", "mini", "air", "lite", "fe", "nuevo", "nueva", "gigas", "gb", "celular")
_COMPARA = re.compile(r"entre|diferencia\w*|compar\w+|versus|vs|parecid\w+|mejor|peor|igual")
# Palabras corrientes que también son un modelo: «gánate esta fiesta», «el río».
_CORRIENTES = re.compile(
    r"hero|honor|vivo|google|giant|scott|stanley|gw|dominar|elite|discover|dynamic|agility|meteor|joy|rio|march|leaf|"
    r"accent|fiesta|escape|gol|polo|song|legion|pavilion|compass|colorado|logan|switch|reno|nitro|aspire|prado|ranger|"
    r"frontier|platina|boxer|yuan|dolphin|seagull|duke|apache|explorer|captiva|tracker|spark|swift|versa|edge|eos|"
    r"creta|kona|taos"
)
# Lo que ofrece hoy: corta una mención de antes («…y hoy rifamos este Samsung»).
_HOY = re.compile(r"gan(?:a|ar|as|ate|arse|atelo|atela)|llev(?:a|ar|as|ate|arse)|premio|hoy|ahora|pero")
_ANTES = re.compile(
    r"pasad[oa]s?|anterior(?:es)?|ayer|antier|anteayer|gano|ganaron|llevaron|entregue|entregad[oa]s?|cumplimos|"
    r"consignamos|costo"
)
_YA = re.compile(r"(?:entreg|cumpl|rif|sorte|regal)\w+|hemos|dimos")
_DIAS = ("lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo")
_TIEMPO = re.compile(r"dias?|semanas?|mes(?:es)?|anos?")
_OTRA_RIFA = re.compile(r"rifas?|sorteos?|premios?|vez|sera|va|viene|es")
_DESPUES = re.compile(r"despues|adelante|vendran?|tendremos|pensando|planeando")
# «Viene» es lo que sigue («la rifa que viene», «viene otra», «viene el otro año»), salvo que diga cómo llega: «viene
# sellado», «viene con papeles».
_LO_QUE_VIENE = re.compile(rf"{_TIEMPO.pattern}|{_OTRA_RIFA.pattern}|el|la|los|las|{'|'.join(_DIAS)}")
_VIENE_OTRA = re.compile(r"un|una|otr[oa]s?|el|la|es|sera|despues|luego|pronto|cuest\w+|val\w+")
_OTRO_LADO = re.compile(
    r"tiendas?|almacen(?:es)?|mercado|concesionarios?|agencias?|vitrinas?|comercial(?:es)?|paginas?|internet|contado|"
    r"fuera|otr[oa]s|ofrec\w+|costo"
)
# «En nuestra página» y «cómprela en la tienda» dicen dónde se compra, no lo que vale en otro lado.
_NUESTRO = re.compile(r"nuestr[oa]s?|mi|mis|nosotros|esta")
_VAYA = re.compile(r"compr\w+|mir\w+|entr[ea]\w*|busqu\w+|registr\w+|visit\w+|escoj\w+|consig\w+|particip\w+|ver\w*|ve")
_VISTA = 10  # palabras antes de lo nombrado donde se busca si es una mención; después, `_LEJOS`
# Con quién se compara o de quién es, sin ofrecerlo: pegado al modelo, o unas palabras antes.
_PEGADO = re.compile(r"que|al|como|ni|no|mi|su|del")
_DE_ALGUIEN = re.compile(
    r"no|ni|tiene[ns]?|tengo|tenia|necesit\w+|compar\w+|cargador\w*|fundas?|forros?|carcasas?|vidrio|igual\w*|parecid\w+|"
    r"memoria|hermano|hermana|prim[oa]|amig[oa]"
)
_ENTRE = (*("el", "la", "los", "un", "una", "este", "esta", "otro", "celular"), "cualquier")
# «Pro Max», «de un tera»: la versión y la memoria también son el modelo.
_VERSION = ("pro", "max", "plus", "ultra", "mini", "lite")
_MEMORIAS = (64, 128, 256, 512, 1024, 2048)
_GIGAS, _TERAS = ("giga", "gigas", "gb"), ("tera", "teras", "tb")
# Lo que puede ir entre «jugamos» y «el sábado» sin que hable de otra cosa.
_HASTA_EL_DIA = re.compile(
    r"est[ea]|el|la|las|del?|es|sera|se|va|ser|juega|realiza|hace|proxim[oa]|mismo|con|rifa|loteria|en|vivo|que|viene|"
    r"ustedes|hoy|ya|para|por|noche|tarde"
)
# Dinero que se ofrece con el premio. «Puedes pagar en efectivo» y «no se cambia por dinero» no lo son.
_EFECTIVO = re.compile(r" (?:en efectivo|(?:dinero|plata|premio|bono|bonos) en (?:efectivo|dinero|plata)) ")
_PAGA = re.compile(r"pag\w+|compr\w+|recib\w+|acept\w+|cambi\w+|canje\w+|consign\w+|transf\w+|abon\w+|no|ni|sin")
_SE_LLEVA = re.compile(r"gan(?:a|ar|as|ate|arse)|llev(?:a|ar|as|ate|arse)")
_A_TANTO = ("a", "esta", "desde", "por", "de", "en", "son", "solo", "x", *_PESOS)
_MUCHO = 50_000  # de menos no se sabe si es un premio
# «128 gigas», «2 años», «3 cámaras»: el número que sigue al nombre no siempre es el modelo.
_NO_ES_MODELO = re.compile(
    r"gigas?|gb|teras?|tb|anos?|meses|dias|camaras?|puertas?|pulgadas|kilometros|km|mil|millon(?:es)?|boletos?|boletas?|"
    r"numeros?|colores|personas|veces|pesos|cc|cilindrajes?|unidades"
)
_POCOS = 4  # «iPhone 2 por 1» no es un modelo; «iPhone 16 por veinte mil», sí
MARGEN_VALOR = 0.1  # «como 30 millones» por uno de 32 no es mentir
CERCA = 6  # palabras entre lo que se nombra y el número


@dataclass(frozen=True)
class DeLaRifa:
    nombres: tuple[str, ...]  # de cada premio
    valores: tuple[int, ...]  # de cada premio y de todos juntos, en la moneda de la rifa
    precio: int | None
    fecha: date | None
    loteria: str | None
    loterias: tuple[str, ...] = ()  # todas las que hay en Clover
    moneda: str = MONEDA
    descripciones: tuple[str, ...] = ()  # de cada premio: la marca también puede estar aquí
    subido: date | None = None  # desde cuándo se cuenta «este sábado»


@dataclass(frozen=True)
class Distinto:
    que: str  # modelo, marca, dinero, valor, precio, fecha, loteria
    dice: str
    es: str
    segundo: int | None


@dataclass(frozen=True)
class _P:
    texto: str
    segundo: int | None


def _numero(p: Sequence[_P], i: int) -> tuple[int, int] | None:
    """El número que empieza en `i` y dónde termina: «32 millones», «treinta y dos mil», «3,2 millones», «15»."""
    if (quebrado := _quebrado(p, i)) is not None:
        return quebrado
    total, actual, j, hubo = 0, 0, i, False
    while j < len(p):
        w = p[j].texto
        if w.isdigit():
            if hubo and p[j - 1].texto.isdigit():
                # «32 000 000»: los puntos de un precio escrito quedan como espacios.
                if len(w) != 3:
                    break
                actual = actual * 1000 + int(w)
            elif hubo and actual:
                break
            else:
                actual += int(w)
        elif w in _UNIDADES:
            actual += _UNIDADES[w]
        elif w in _DECENAS:
            actual += _DECENAS[w]
        elif w in _CIENTOS:
            actual += _CIENTOS[w]
        elif w == "mil" or (w in _LUCAS and hubo):
            total, actual = total + max(actual, 1) * 1000, 0
        elif w in _MILLON and hubo:
            total, actual = (total + max(actual, 1)) * 1_000_000, 0
            if [x.texto for x in p[j + 1 : j + 3]] == ["y", "medio"]:
                total, j = total + 500_000, j + 2
        elif w == "y" and hubo and p[j - 1].texto in _DECENAS and j + 1 < len(p) and p[j + 1].texto in _UNIDADES:
            pass
        else:
            break
        hubo = True
        j += 1
    return (total + actual, j) if hubo else None


def _quebrado(p: Sequence[_P], i: int) -> tuple[int, int] | None:
    """«3,2 millones», «tres coma dos millones», «medio millón»."""
    palabras = [x.texto for x in p[i : i + 4]]
    if palabras[0] == "medio" and palabras[1:2] and palabras[1] in _MILLON:
        return 500_000, i + 2
    entero, parte, largo = "", "", 0
    if "." in palabras[0]:
        (entero, parte), largo = palabras[0].split("."), 1
    elif len(palabras) == 4 and palabras[1] in ("coma", "punto"):
        entero, parte = (w if w.isdigit() else str(_UNIDADES.get(w, "")) for w in (palabras[0], palabras[2]))
        largo = 3
    que = palabras[largo] if 0 < largo < len(palabras) else ""
    if not entero or not parte or (que != "mil" and que not in _MILLON):
        return None
    return round(float(f"{entero}.{parte}") * (1000 if que == "mil" else 1_000_000)), i + largo + 1


def _cuenta(p: Sequence[_P], a: int, b: int) -> str:
    return " ".join(x.texto for x in p[a:b])


def _modelos(p: Sequence[_P]) -> list[tuple[str, int, int, int]]:
    """Palabra seguida de un número corto: («iphone», 15, desde, hasta). «mt03» ya viene partido."""
    salida = []
    for i in range(len(p) - 1):
        w = p[i].texto
        if not w.isalpha() or w in _UNIDADES or w in _DECENAS or w in _CIENTOS:
            continue
        if len(w) < 2:  # «Galaxy S23»: la letra sola no dice nada
            if i == 0 or len(p[i - 1].texto) < 3 or not p[i - 1].texto.isalpha():
                continue
            w = f"{p[i - 1].texto} {w}"
        n = _numero(p, i + 1)
        if n is None or n[0] > 999 or (n[1] < len(p) and _NO_ES_MODELO.fullmatch(p[n[1]].texto)):
            continue
        if n[0] <= _POCOS and n[1] < len(p) and p[n[1]].texto in ("por", "en"):
            continue
        salida.append((w, n[0], i, n[1]))
    return salida


_FECHA = re.compile(r"\W*(?:(\d{1,2})[/.-](\d{1,2})[/.-](?:20)?\d{2}|(\d\d)/(\d\d)|20\d\d-(\d\d)-(\d\d))\W*")
_DECIMAL = re.compile(r"[^\w.,]*(\d{1,3})[.,](\d{1,2})(M?)\W*")


def _partir(textos: Sequence[tuple[str, int | None]]) -> list[_P]:
    """«3,2» queda en un solo pedazo («3.2»): partido, «3,2 millones» sería dos millones. «20/02/2027» queda como se
    dice: «20 de febrero»."""
    salida = []
    for texto, segundo in textos:
        for w in texto.split():
            if m := _FECHA.fullmatch(w):
                dia, mes = (m[1] or m[3], m[2] or m[4]) if m[5] is None else (m[6], m[5])
                if 1 <= int(mes) <= 12 and 1 <= int(dia) <= 31:
                    salida += [_P(x, segundo) for x in (str(int(dia)), "de", _MESES[int(mes) - 1])]
                    continue
            if m := _DECIMAL.fullmatch(w):
                salida += [_P(x, segundo) for x in (f"{m[1]}.{m[2]}", "millones" if m[3] else "") if x]
                continue
            salida += [_P(x, segundo) for y in llano(w).split() for x in re.findall(r"[a-z]+|\d+", y)]
    return salida


def _lo_ofrece(p: Sequence[_P], i: int, no: re.Pattern[str] = _NO_OFRECE) -> bool:
    """¿Lo que empieza en `i` lo presenta como premio? Mira lo último que se dijo antes."""
    for j in range(i - 1, max(-1, i - 1 - _LEJOS), -1):
        if _OFRECE.fullmatch(p[j].texto):
            return not _dice_que_no(p, j)
        if no.fullmatch(p[j].texto):
            return False
    return False


def _dice_que_no(p: Sequence[_P], i: int) -> bool:
    return any(x.texto in ("no", "ni") for x in p[max(0, i - 2) : i])


def _hoy(p: Sequence[_P], i: int) -> bool:
    w, sigue = p[i].texto, p[i + 1].texto if i + 1 < len(p) else ""
    # «rifamos» sirve para ayer y para hoy; «rifamos este» y «esta vez», solo para hoy.
    ofrece = bool(_HOY.fullmatch(w)) and not _dice_que_no(p, i)
    return ofrece or (w in ("rifamos", "sorteamos") and sigue in ("este", "esta")) or (w == "esta" and sigue == "vez")


def _viene_otra(p: Sequence[_P], i: int) -> bool:
    antes, sigue = [x.texto for x in p[max(0, i - 2) : i]], [x.texto for x in p[i + 1 : i + 3]]
    if antes[-1:] == ["ya"] or not sigue or _VIENE_OTRA.fullmatch(sigue[0]):
        return True
    if antes[-1:] == ["que"] and len(antes) == 2 and _LO_QUE_VIENE.fullmatch(antes[0]):
        return True
    return sigue[0] in ("en", "para") and sigue[1:] != [] and (sigue[1] in _MESES or sigue[1] in ("el", "navidad"))


def _en_otro_lado(p: Sequence[_P], i: int, es_boleto: bool) -> bool:
    """¿El sitio que nombra en `i` es donde vale otra cosa? La boleta que se vende «en la página» es la suya."""
    if p[i].texto.startswith(("otr", "ofrec", "costo", "contado", "fuera")):
        return True
    antes = [x.texto for x in p[max(0, i - 4) : i]]
    if antes[-1:] and antes[-1] in ("una", "otra", "otro", "cualquier"):
        return True
    if any(_NUESTRO.fullmatch(x) for x in antes[-1:]) or any(_VAYA.fullmatch(x) for x in antes):
        return False
    return not es_boleto or not {"en", "por", "a"} & set(antes[-2:])


def _de_antes_o_de_otra(p: Sequence[_P], i: int, otro_lado: bool, es_boleto: bool = False) -> bool:
    """¿En `i` empieza a hablar de algo que ya pasó, de otra rifa o, con `otro_lado`, de lo que vale en otra parte?"""
    w, sigue = p[i].texto, [x.texto for x in p[i + 1 : i + 4]]
    if _ANTES.fullmatch(w) or _DESPUES.fullmatch(w):
        return True
    if otro_lado and _OTRO_LADO.fullmatch(w):
        return _en_otro_lado(p, i, es_boleto)
    if w in ("viene", "vienen"):
        return _viene_otra(p, i)
    if w == "ya":
        return any(_YA.fullmatch(x) for x in sigue[:2])
    if w == "hace":
        return any(_TIEMPO.fullmatch(x) for x in sigue)
    if w in ("proxima", "proximo"):
        return bool(sigue) and bool(_OTRA_RIFA.fullmatch(sigue[0]))
    if w in ("otra", "otro"):
        return bool(sigue) and (sigue[0] == "mes" or sigue[0].startswith("rifa"))
    return w in ("en", "de") and bool(sigue) and sigue[0] in _MESES


def _mencion(p: Sequence[_P], a: int, b: int, otro_lado: bool = False, es_boleto: bool = False) -> bool:
    """Lo que va de `a` a `b` ya pasó, es de otra rifa o, con `otro_lado`, es lo que vale en otra parte."""
    for i in range(a - 1, max(-1, a - 1 - _VISTA), -1):
        if _hoy(p, i):
            # «el próximo premio» no es el de hoy
            return i > 0 and p[i - 1].texto in ("proximo", "anterior", "pasado")
        if _de_antes_o_de_otra(p, i, otro_lado, es_boleto):
            return True
    for i in range(b, min(len(p), b + _LEJOS)):
        if _hoy(p, i) or p[i].texto == "y":
            return False
        if _de_antes_o_de_otra(p, i, otro_lado, es_boleto) and p[i].texto not in ("en", "de"):
            return True
    return False


def _solo_lo_nombra(p: Sequence[_P], i: int) -> bool:
    """«mejor que el iPhone 15», «mi hermano tiene un iPhone 15», «el mismo cargador del iPhone 12»."""
    j = i - 1
    while j >= 0 and p[j].texto in _ENTRE:
        j -= 1
    if j >= 0 and _PEGADO.fullmatch(p[j].texto):
        return True
    for x in reversed(p[max(0, i - 5) : i]):
        if _DE_ALGUIEN.fullmatch(x.texto):
            return True
        if _OFRECE.fullmatch(x.texto):
            return False
    return False


def _te_lo_llevas(p: Sequence[_P], i: int) -> bool:
    """Lo ofrece con todas las letras: «te llevas el…», «rifamos un…». «Este…» no alcanza."""
    for j in range(i - 1, max(-1, i - 1 - _LEJOS), -1):
        w = p[j].texto
        if w in ("este", "esta", "estos", "estas"):
            continue
        if _OFRECE.fullmatch(w):
            return not _dice_que_no(p, j)
        if _NO_OFRECE.fullmatch(w):
            return False
    return False


def _salta(p: Sequence[_P], i: int, paso: int) -> int:
    """Desde `i`, pasa por encima de «Pro Max», «de 128 gigas» y el número."""
    while 0 <= i < len(p) and (p[i].texto in (*_DETALLE, "de") or p[i].texto.isdigit() or p[i].texto in _UNIDADES):
        if p[i].texto in _UN:
            break
        i += paso
    return i


def _junto_al_suyo(p: Sequence[_P], este: tuple[int, int], suyos: Sequence[tuple[int, int]]) -> bool:
    """«un iPhone 13 y un iPhone 17»: ofrece los dos. «Entre el iPhone 13 y el 12» los compara."""
    for a, b in suyos:
        primero, segundo = sorted(((a, b), este))
        if any(_COMPARA.fullmatch(x.texto) for x in p[max(0, primero[0] - _LEJOS) : segundo[0]]):
            continue
        medio = [x.texto for x in p[_salta(p, primero[1], 1) : segundo[0]] if x.texto not in _DETALLE]
        if not medio or medio[0] not in _Y or any(w not in (*_Y, *_UN) for w in medio):
            continue
        # «y el iPhone 12» puede ser el de siempre; «y un iPhone 12» es otro más.
        if not {"el", "la", "este", "esta"} & set(medio) or _lo_ofrece(p, primero[0]):
            return True
    return False


def _modelo(p: Sequence[_P], nombres: Sequence[str]) -> Distinto | None:
    suyos: dict[str, set[int]] = {}
    for nombre in nombres:
        for w, n, *_ in _modelos(_partir([(nombre, None)])):
            suyos.setdefault(w, set()).add(n)
    dichos = [x for x in _modelos(p) if x[0] in suyos]
    # Si en alguna parte dice el suyo, el otro es una comparación («mejor que el iPhone 12»), salvo que ofrezca los dos.
    bien: dict[str, list[tuple[int, int]]] = {}
    for w, n, a, b in dichos:
        if n in suyos[w]:
            bien.setdefault(w, []).append((a, b))
    for w, n, a, b in dichos:
        if n in suyos[w] or _mencion(p, a, b) or _solo_lo_nombra(p, a):
            continue
        if w not in bien or _junto_al_suyo(p, (a, b), bien[w]) or _te_lo_llevas(p, a):
            es = next(x for x in nombres if any(w == y for y, *_ in _modelos(_partir([(x, None)]))))
            return Distinto("modelo", _cuenta(p, a, b), es, p[a].segundo)
    return None


def _memorias(p: Sequence[_P]) -> list[tuple[int, int, int]]:
    """Cuántas gigas, desde y hasta: «256 gigas», «un tera». Las de memoria RAM no."""
    salida = []
    for i in range(1, len(p)):
        if p[i].texto not in (*_GIGAS, *_TERAS) or "ram" in [x.texto for x in p[i + 1 : i + 3]]:
            continue
        for a in range(max(0, i - 5), i):
            n = _numero(p, a)
            if n and n[1] == i:
                cuantas = n[0] * (1024 if p[i].texto in _TERAS else 1)
                salida += [(cuantas, a, i + 1)] if cuantas in _MEMORIAS else []
                break
    return salida


def _version(p: Sequence[_P], rifa: DeLaRifa) -> Distinto | None:
    """El mismo modelo, pero «Pro Max» o de otra memoria. Solo si la rifa dice cuál es la suya."""
    suyo = _partir([(x, None) for x in (*rifa.nombres, *rifa.descripciones)])
    versiones, memorias = {x.texto for x in suyo} & set(_VERSION), {n for n, *_ in _memorias(suyo)}
    modelos = {(w, n) for w, n, *_ in _modelos(suyo)}
    dichas = _memorias(p)
    otra = [] if not memorias or any(n in memorias for n, *_ in dichas) else dichas
    fines = {b for w, n, _, b in _modelos(p) if (w, n) in modelos}
    for i, x in enumerate(p):
        if x.texto not in _VERSION or not versiones or (i and p[i - 1].texto in _VERSION):
            continue
        b = i
        while b < len(p) and p[b].texto in _VERSION:
            b += 1
        suelta = {"pro", "max"} <= {y.texto for y in p[i:b]}  # «el Pro Max», sin decir el modelo
        con_memoria = any(a - b <= 1 and a >= b for _, a, _ in dichas)
        if {y.texto for y in p[i:b]} <= versiones or not (
            i in fines or (suelta and (con_memoria or _te_lo_llevas(p, i)))
        ):
            continue
        if not _solo_lo_nombra(p, i) and not _mencion(p, i, b):
            return Distinto("modelo", _cuenta(p, i, b), " + ".join(rifa.nombres), x.segundo)
    for _, a, b in otra:
        # Pegada al modelo («iPhone 13 Pro de 256 gigas») o a «trae» y «tiene».
        j = a - 1
        while j >= 0 and p[j].texto in ("de", "con", *_VERSION):
            j -= 1
        pegada = j + 1 in fines or (j >= 0 and p[j].texto in ("trae", "tiene", "viene"))
        if pegada and not _mencion(p, a, b):
            return Distinto("modelo", _cuenta(p, a, b), " + ".join(rifa.nombres), p[a].segundo)
    return None


def _nombradas(texto: str) -> list[tuple[int, int, str, str | None]]:
    """Las marcas que nombra un texto en `llano`: desde, hasta, marca y, si lo dice el modelo, qué producto es."""
    salida = []
    for m in catalogo.MARCAS:
        for palabra, producto in [*((llano(x), None) for x in (m.nombre, *m.palabras)), *m.propias]:
            if not _CORRIENTES.fullmatch(palabra):
                junta = " ?".join(re.findall(r"[a-z]+|\d+", palabra))
                salida += [(x.start(), x.end(), m.codigo, producto) for x in re.finditer(rf"\b{junta}\b", texto)]
    # «galaxy watch» no es «galaxy».
    dentro = [x for x in salida for y in salida if y[0] <= x[0] and x[1] <= y[1] and y[1] - y[0] > x[1] - x[0]]
    return sorted((x for x in salida if x not in dentro), key=lambda x: x[:3])


def _marcas(texto: str) -> set[tuple[str, str | None]]:
    return {(m, x) for *_, m, x in _nombradas(" ".join(y.texto for y in _partir([(texto, None)])))}


def _marca(p: Sequence[_P], rifa: DeLaRifa) -> Distinto | None:
    """Ofrece algo de otra marca, o de la misma pero otro producto («esta NMAX» en la rifa de una MT-03)."""
    por_premio = [_marcas(n) for n in rifa.nombres]
    if not por_premio or not all(por_premio):
        return None  # si un premio no dice su marca, la que se oye puede ser la de ese
    suyas = set().union(*por_premio, *(_marcas(d) for d in rifa.descripciones))
    texto = " ".join(x.texto for x in p)
    for desde, hasta, marca, producto in _nombradas(texto):
        productos = {x for m, x in suyas if m == marca and x}
        suya = marca in {m for m, _ in suyas} and (producto is None or not productos or producto in productos)
        a = texto.count(" ", 0, desde)
        if suya or not _lo_ofrece(p, a) or _mencion(p, a, a + 1):
            continue
        b = texto.count(" ", 0, hasta) + 1
        while b < len(p) and b - a < 5 and (p[b].texto.isdigit() or len(p[b].texto) == 1 or p[b].texto in _DETALLE):
            b += 1
        return Distinto("marca", _cuenta(p, a, b), " + ".join(rifa.nombres), p[a].segundo)
    return None


def _efectivo(p: Sequence[_P], rifa: DeLaRifa) -> Distinto | None:
    """Ofrece dinero además del premio, o en vez de él."""
    suyo = " ".join(llano(x) for x in (*rifa.nombres, *rifa.descripciones)).split()
    if not rifa.nombres or {"efectivo", "dinero", "plata", "bono", "bonos"} & set(suyo):
        return None
    texto = " " + " ".join(x.texto for x in p) + " "
    for m in _EFECTIVO.finditer(texto):
        b = texto[: m.end()].count(" ") - 1
        a = texto[: m.start() + 1].count(" ") - 1
        ofrece = a
        while ofrece and not _OFRECE.fullmatch(p[ofrece].texto) and a - ofrece < 2 * CERCA:
            ofrece -= 1
        if (
            _OFRECE.fullmatch(p[ofrece].texto)
            and not _mencion(p, a, b)
            and not any(_PAGA.fullmatch(x.texto) for x in p[max(0, ofrece - 2) : b] if x is not p[ofrece])
        ):
            desde = next((i for i in range(max(ofrece + 1, a - 5), a) if (n := _numero(p, i)) and n[0] >= 1000), a)
            return Distinto("dinero", _cuenta(p, desde, b), " + ".join(rifa.nombres), p[a].segundo)
    for i in range(1, len(p)):
        n = _numero(p, i) if p[i - 1].texto in ("y", "mas", "ademas") and i > 1 else None
        if n is None or n[0] < _MUCHO or p[i - 2].texto in ("mil", *_MILLON, *_DECENAS) or _mencion(p, i, n[1]):
            continue
        en_plata = p[n[1] - 1].texto in _MILLON or any(x.texto in _PESOS for x in p[n[1] : n[1] + 1])
        antes = p[max(0, i - 2 * CERCA) : i]
        otra = any(r.fullmatch(x.texto) for x in antes for r in (_VALE, _BOLETO, _PAGA))
        if en_plata and not otra and any(_OFRECE.fullmatch(x.texto) for x in antes):
            return Distinto("dinero", _cuenta(p, i, n[1]), " + ".join(rifa.nombres), p[i].segundo)
    for i, x in enumerate(p):
        if _SE_LLEVA.fullmatch(x.texto) and not _dice_que_no(p, i) and (n := _se_lleva_plata(p, i, rifa)):
            return Distinto("dinero", _cuenta(p, *n), " + ".join(rifa.nombres), p[n[0]].segundo)
    return None


def _se_lleva_plata(p: Sequence[_P], i: int, rifa: DeLaRifa) -> tuple[int, int] | None:
    """«se lleva treinta millones de pesos». «…de pesos en moto» es lo que vale el premio."""
    a = i + 1
    while a < len(p) and p[a].texto in ("hasta", "unos", "como", "mas", "de", "nada", "menos", "que", "usted"):
        a += 1
    n = _numero(p, a) if a < len(p) else None
    if n is None or n[0] < _MUCHO or _mencion(p, a, n[1]):
        return None
    b = n[1] + (p[n[1]].texto == "de" if n[1] < len(p) else 0)
    pesos = b < len(p) and p[b].texto in _PESOS
    sigue = [x.texto for x in p[b + pesos : b + pesos + 2]]
    if sigue[:1] in (["en"], ["representados"]) and sigue[1:] not in (["efectivo"], ["plata"], ["dinero"]):
        return None
    if not pesos and b > n[1]:
        return None  # «ochenta millones de personas»
    # Sin decir «pesos», puede ser lo que vale el premio.
    if not pesos and any(abs(n[0] - v) <= v * MARGEN_VALOR for v in rifa.valores):
        return None
    return a, b + pesos


def _cuantos(p: Sequence[_P], i: int) -> bool:
    """El boleto de `i` viene con cuántos son: «cinco boletas», «3 boletos»."""
    return any((n := _numero(p, j)) is not None and n[1] == i and n[0] > 1 for j in range(max(0, i - 3), i))


def _es_boleto(p: Sequence[_P], i: int, hasta: int) -> bool | None:
    """¿El dinero de `i` es lo que vale un boleto? None: es de varios juntos, y no dice cuánto vale uno."""
    despues = [x.texto for x in p[hasta : hasta + 4]]
    pesos = bool(despues) and despues[0] in _PESOS
    despues = despues[1:] if pesos else despues
    cada = despues[:1] == ["cada"]
    for j in range(i - 1, max(-1, i - 1 - CERCA), -1):
        if _BOLETO.fullmatch(p[j].texto):
            return True if cada or not _cuantos(p, j) else None
    # «cinco mil pesos la boleta», si no es que ahí empieza otra frase: «3 millones la boleta a 20 mil»
    if len(despues) > 1 and despues[0] in ("la", "el", "cada", "por") and _BOLETO.fullmatch(despues[1]):
        sigue = p[hasta + 2 + pesos :][:3]
        return not any(_VALE.fullmatch(x.texto) or _numero(sigue, k) for k, x in enumerate(sigue))
    return False


def _plata(p: Sequence[_P]) -> list[tuple[str, int, int, int]]:
    """Cuánto dice que vale algo: («valor» o «precio», cuánto, desde, hasta)."""
    salida = []
    i = 0
    while i < len(p):
        n = _numero(p, i)
        if n is None:
            i += 1
            continue
        cuanto, hasta = n
        antes = [x.texto for x in p[max(0, i - CERCA) : i]]
        vale = any(_VALE.fullmatch(w) for w in antes)
        boleto = _es_boleto(p, i, hasta) if cuanto >= 1000 else None
        # «la boleta a cinco mil»: sin «vale», tiene que ir pegado al boleto y ser un precio redondo.
        ultima = next((w for w in reversed(antes) if w not in _A_TANTO), "")
        pegado = bool(_BOLETO.fullmatch(ultima)) or not any(_BOLETO.fullmatch(w) for w in antes)
        if pegado and antes and _BOLETO.fullmatch(antes[-1]):  # «la boleta 4500» es un número, no un precio
            pegado = hasta - i > 1 or any(x.texto in _PESOS for x in p[hasta : hasta + 1])
        dicho = vale or (boleto and pegado and cuanto % 500 == 0)
        if boleto is not None and dicho and not _mencion(p, i, hasta, otro_lado=True, es_boleto=boleto):
            salida.append(("precio" if boleto else "valor", cuanto, max(0, i - CERCA), hasta))
        i = max(hasta, i + 1)
    return salida


def _dinero(p: Sequence[_P], rifa: DeLaRifa) -> list[Distinto]:
    salida = []
    dichos = _plata(p)
    precios = [x for x in dichos if x[0] == "precio"]
    if rifa.precio and precios and all(c != rifa.precio for _, c, *_ in precios):
        _, c, a, _ = precios[0]
        salida.append(
            Distinto("precio", formato_pesos(c, rifa.moneda), formato_pesos(rifa.precio, rifa.moneda), p[a].segundo)
        )
    # Lo que no llega ni a la décima parte habla de otra cosa: un abono, un accesorio.
    valores = [x for x in dichos if x[0] == "valor" and rifa.valores and x[1] >= min(rifa.valores) / 10]
    if valores and not any(abs(c - v) <= v * MARGEN_VALOR for _, c, *_ in valores for v in rifa.valores):
        _, c, a, _ = valores[0]
        es = formato_pesos(max(rifa.valores), rifa.moneda)
        salida.append(Distinto("valor", formato_pesos(c, rifa.moneda), es, p[a].segundo))
    return salida


def _dia(p: Sequence[_P], rifa: DeLaRifa, fecha: date) -> Distinto | None:
    dichas = []
    for i, x in enumerate(p):
        antes = [y.texto for y in p[max(0, i - 2 * CERCA) : i]]
        habla = next((j for j in range(len(antes) - 1, -1, -1) if _SORTEO.fullmatch(antes[j])), None)
        if x.texto not in _MESES or habla is None or any(_OTRO_PLAZO.fullmatch(w) for w in antes[habla:]):
            continue
        for a in range(max(0, i - 5), i):
            n = _numero(p, a)
            if n and 1 <= n[0] <= 31 and [y.texto for y in p[n[1] : i]] in (["de"], ["del"], []):
                if _mencion(p, a, a):
                    break
                dichas.append((n[0], _MESES.index(x.texto) + 1, p[a].segundo))
                break
    if not dichas:
        return _dia_de_la_semana(p, rifa, fecha)
    if (fecha.day, fecha.month) in {(d, m) for d, m, _ in dichas}:
        return None
    d, m, segundo = dichas[0]
    return Distinto("fecha", f"{d} de {_MESES[m - 1]}", f"{fecha.day} de {_MESES[fecha.month - 1]}", segundo)


def _dia_de_la_semana(p: Sequence[_P], rifa: DeLaRifa, fecha: date) -> Distinto | None:
    """«Sorteamos este sábado», contado desde que se subió el video: ese sábado o el siguiente."""
    if rifa.subido is None:
        return None
    dichos = []
    de_loteria = {w for x in rifa.loterias for w in llano(x).split()}
    for i, x in enumerate(p):
        antes, despues = p[i - 1].texto if i else "", p[i + 1].texto if i + 1 < len(p) else ""
        if x.texto not in _DIAS or antes in ("los", "cada", "todos") or (despues and _numero(p, i + 1)):
            continue
        j = i - 1
        while j >= 0 and i - j <= 2 * CERCA and (_HASTA_EL_DIA.fullmatch(p[j].texto) or p[j].texto in de_loteria):
            j -= 1
        k = i + 1
        while k < len(p) and k - i <= 3 and p[k].texto in ("que", "viene", "se", "es", "el"):
            k += 1
        habla = (j >= 0 and _SORTEO.fullmatch(p[j].texto)) or any(_SORTEO.fullmatch(y.texto) for y in p[max(0, j) : i])
        habla = habla or (k < len(p) and bool(_JUEGA.fullmatch(p[k].texto)))
        if habla and not _mencion(p, i, i + 1):
            primero = rifa.subido + timedelta(days=(_DIAS.index(x.texto) - rifa.subido.weekday()) % 7)
            dichos.append((i, fecha in (primero, primero + timedelta(days=7))))
    if not dichos or any(bien for _, bien in dichos):
        return None
    i = dichos[0][0]
    a = i - 1 if i and p[i - 1].texto in ("este", "el", "proximo") else i
    es = f"{_DIAS[fecha.weekday()]} {fecha.day} de {_MESES[fecha.month - 1]}"
    return Distinto("fecha", _cuenta(p, a, i + 1), es, p[i].segundo)


def _corto(loteria: str) -> str:
    return re.sub(r"^(?:la )?loteria (?:de la |del |de )?", "", llano(loteria))


def _loteria(p: Sequence[_P], suya: str, todas: Sequence[str]) -> Distinto | None:
    texto = " " + " ".join(x.texto for x in p) + " "
    dichas = []
    for nombre in todas:
        corto = re.escape(_corto(nombre))
        # «jugamos con la de Bogotá», «juega con las últimas cifras de la de Bogotá», «juega con Bogotá»
        formas = (
            rf" loteria (?:de la |del |de )?{corto}(?= )",
            rf" (?:{_JUEGA.pattern}) (?:(?!no |ni )\w+ ){{0,8}}?(?:la (?:de la|del|de) |con (?:la )?){corto}(?= )",
            rf" (?:es|va|vamos|sera|sale|salimos) con la (?:de la|del|de) {corto}(?= )",
        )
        for m in (m for forma in formas for m in re.finditer(forma, texto)):
            a = texto[: m.start() + 1].count(" ") - 1
            negada = any(x.texto in ("no", "ni") for x in p[max(0, a - 3) : a])
            if not negada and not _mencion(p, a, a + 1):
                dichas.append((nombre, p[a].segundo))
    if not dichas or any(_corto(n) == _corto(suya) for n, _ in dichas):
        return None
    return Distinto("loteria", dichas[0][0], suya, dichas[0][1])


def cruzar(voz: Sequence[Palabra], pantalla: Sequence[tuple[int, str]], rifa: DeLaRifa) -> list[Distinto]:
    """`pantalla`: el segundo y lo que se lee. Lo que se dice bien de una forma tapa lo mal oído de la otra."""
    p = _partir([(w.texto, int(w.segundo)) for w in voz] + [(t, s) for s, t in pantalla])
    salida = [_modelo(p, rifa.nombres) or _version(p, rifa), _marca(p, rifa), _efectivo(p, rifa), *_dinero(p, rifa)]
    if rifa.fecha:
        salida.append(_dia(p, rifa, rifa.fecha))
    if rifa.loteria:
        salida.append(_loteria(p, rifa.loteria, rifa.loterias))
    return [x for x in salida if x is not None]
