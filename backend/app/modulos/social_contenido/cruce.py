"""¿Lo que dice el video es lo de la rifa? Cruza lo que se oye y lo que está escrito con lo que el rifador declaró.

Solo mira lo que se dijo con todas sus letras: el modelo («iPhone 15»), cuánto vale el premio, cuánto vale el boleto, el
día del sorteo y la lotería. Si algo no se dice, no pasa nada; si se dice distinto, muestra la frase y el segundo y
decide una persona: un «quince» mal oído no puede rechazar a nadie.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date

from app.core.dinero import MONEDA, formato_pesos
from app.modulos.social_contenido.escucha.voz import Palabra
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
_SORTEO = re.compile(r"sorte\w+|jueg\w+|rif(?:a|amos|aremos|ando)")
# «128 gigas», «2 años», «3 cámaras»: el número que sigue al nombre no siempre es el modelo.
_NO_ES_MODELO = re.compile(
    r"gigas?|gb|teras?|tb|anos?|meses|dias|camaras?|puertas?|pulgadas|kilometros|km|mil|millon(?:es)?|boletos?|boletas?|"
    r"numeros?|colores|personas|veces|pesos|por|cc|cilindrajes?|en|unidades"
)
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


@dataclass(frozen=True)
class Distinto:
    que: str  # modelo, valor, precio, fecha, loteria
    dice: str
    es: str
    segundo: int | None


@dataclass(frozen=True)
class _P:
    texto: str
    segundo: int | None


def _numero(p: Sequence[_P], i: int) -> tuple[int, int] | None:
    """El número que empieza en `i` y dónde termina: «32 millones», «treinta y dos mil», «15»."""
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
        elif w == "mil":
            total, actual = total + max(actual, 1) * 1000, 0
        elif w in ("millon", "millones", "palos", "palo") and hubo:
            total, actual = (total + max(actual, 1)) * 1_000_000, 0
        elif w == "y" and hubo and j + 1 < len(p) and p[j + 1].texto in _UNIDADES:
            pass
        else:
            break
        hubo = True
        j += 1
    return (total + actual, j) if hubo else None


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
        salida.append((w, n[0], i, n[1]))
    return salida


def _partir(textos: Sequence[tuple[str, int | None]]) -> list[_P]:
    return [
        _P(x, segundo) for texto, segundo in textos for w in llano(texto).split() for x in re.findall(r"[a-z]+|\d+", w)
    ]


def _modelo(p: Sequence[_P], nombres: Sequence[str]) -> Distinto | None:
    suyos: dict[str, set[int]] = {}
    for nombre in nombres:
        for w, n, *_ in _modelos(_partir([(nombre, None)])):
            suyos.setdefault(w, set()).add(n)
    dichos = [x for x in _modelos(p) if x[0] in suyos]
    # Si en alguna parte dice el suyo, el otro es una comparación: «mejor que el iPhone 12».
    bien = {w for w, n, *_ in dichos if n in suyos[w]}
    for w, n, a, b in dichos:
        if w not in bien and n not in suyos[w]:
            es = next(x for x in nombres if any(w == y for y, *_ in _modelos(_partir([(x, None)]))))
            return Distinto("modelo", _cuenta(p, a, b), es, p[a].segundo)
    return None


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
        boleto = any(_BOLETO.fullmatch(w) for w in antes)
        if vale and cuanto >= 1000:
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


def _dia(p: Sequence[_P], fecha: date) -> Distinto | None:
    dichas = []
    for i, x in enumerate(p):
        if x.texto not in _MESES or not any(_SORTEO.fullmatch(y.texto) for y in p[max(0, i - 2 * CERCA) : i]):
            continue
        for a in range(max(0, i - 5), i):
            n = _numero(p, a)
            if n and 1 <= n[0] <= 31 and [y.texto for y in p[n[1] : i]] in (["de"], ["del"], []):
                dichas.append((n[0], _MESES.index(x.texto) + 1, p[a].segundo))
                break
    if not dichas or (fecha.day, fecha.month) in {(d, m) for d, m, _ in dichas}:
        return None
    d, m, segundo = dichas[0]
    return Distinto("fecha", f"{d} de {_MESES[m - 1]}", f"{fecha.day} de {_MESES[fecha.month - 1]}", segundo)


def _corto(loteria: str) -> str:
    return re.sub(r"^(?:la )?loteria (?:de la |del |de )?", "", llano(loteria))


def _loteria(p: Sequence[_P], suya: str, todas: Sequence[str]) -> Distinto | None:
    texto = " " + " ".join(x.texto for x in p) + " "
    dichas = []
    for nombre in todas:
        m = re.search(rf" loteria (?:de la |del |de )?{re.escape(_corto(nombre))} ", texto)
        if m:
            dichas.append((nombre, p[texto[: m.start() + 1].count(" ") - 1].segundo))
    if not dichas or any(_corto(n) == _corto(suya) for n, _ in dichas):
        return None
    return Distinto("loteria", dichas[0][0], suya, dichas[0][1])


def cruzar(voz: Sequence[Palabra], pantalla: Sequence[tuple[int, str]], rifa: DeLaRifa) -> list[Distinto]:
    """`pantalla`: el segundo y lo que se lee. Lo que se dice bien de una forma tapa lo mal oído de la otra."""
    p = _partir([(w.texto, int(w.segundo)) for w in voz] + [(t, s) for s, t in pantalla])
    salida = [_modelo(p, rifa.nombres), *_dinero(p, rifa)]
    if rifa.fecha:
        salida.append(_dia(p, rifa.fecha))
    if rifa.loteria:
        salida.append(_loteria(p, rifa.loteria, rifa.loterias))
    return [x for x in salida if x is not None]
