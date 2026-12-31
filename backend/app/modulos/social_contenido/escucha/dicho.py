"""Lo que no se puede decir en un video: prometer que alguien gana, fingir que se acaban los boletos, dar un teléfono y
amenazar o insultar a un grupo de personas.

Busca frases en lo que se dijo y en lo que está escrito. No juzga la intención ni rechaza nada: muestra la frase y el
segundo, y decide una persona. Por eso prefiere avisar de más: «nadie te puede asegurar que ganas» también sale.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Any

import numpy as np

from app.modulos.social_contenido import comun
from app.modulos.social_contenido.escucha import sentido
from app.modulos.social_contenido.escucha.voz import Palabra
from app.modulos.social_contenido.vision.texto import llano

_BOLETOS = r"(?:boletos|boletas|boleticas|numeros|numeritos|puestos|puesticos|cupos|cupitos|tiquetes)"
_REGLAS: dict[str, tuple[str, ...]] = {
    "promesa": (
        r"(?:vas|van|va) a ganar\w*",
        r"(?:vas|van|va) a (?:ser |quedar )(?:\w+ ){0,2}(?:ganador\w*|tuy[oa]s?|suy[oa]s?|de ustedes|para ti)",
        r"todo el mundo (?:\w+ ){0,2}gana",
        r"gana[ns]? (?:segur[oa]|fij[oa])|aqui si (?:te |se )?gana[ns]?",
        r"ya (?:\w+ ){0,3}ganad[oa]s?",
        r"conviert\w+ en (?:el |la |los )?ganador\w*",
        r"(?:ya|usted|tu|sales|salen) (?:eres|es|son|sos|sales)? ?(?:el |la |los |un |una )?ganador\w*",
        r"(?:ya )?(?:es|son) (?:tuy[oa]|suy[oa])s?",
        r"(?:tu|la|su) suerte (?:te |les |le )?(?:\w+ )?(?:va a|esta por|esta a punto de) cambiar",
        r"(?:100|cien|cien por ciento|cien por cien|100 por ciento) (?:garantizad[oa]|segur[oa])",
        r"(?:no|nadie|nunca|sin) (?:\w+ ){0,2}(?:pierde[ns]?|perder|perdidas?|fallas?)(?! (?:de vista|tiempo))",
        r"(?:imposible|no hay (?:como|forma|manera|riesgo|chance) de) (?:\w+ )?(?:perder\w*|que no)",
        r"(?:duplica|triplica|multiplica|recupera)(?:s|r|mos)? (?:\w+ )?(?:tu|la|su) (?:plat\w+|dinero|inversion)",
        r"(?:inversion|ganancia|resultado|exito|premio|triunfo) (?:\w+ )?(?:(?:garantizad|asegurad|segur|fij)[oa])",
    ),
    "escasez": (
        r"se (?:nos |te |les |me |le )?(?:estan |va a |van a |van |va )?acab(?:an|ando|aron|aban)",
        r"queda(?:n|ndo)? (?:\w+ ){0,2}(?:poc[oa]s|poquit[oa]s|poquitic[oa]s|contad[oa]s)",
        r"(?:ultima|unica)s? (?:oportunidad|chance|hora|llamado|horas)",
        r"(?:casi|ya) (?:\w+ )?no (?:\w+ )?(?:quedan?|hay)",
        rf"(?:casi|ya|estan) (?:\w+ ){{0,3}}(?:agot\w+|vuelan|volando)|agotando(?:se)? {_BOLETOS}",
        r"(?:apurate|apurese|apurense|correle|corran|corre) (?:que|porque|antes|ya)",
        r"te (?:vas a quedar|quedas) (?:sin|por fuera)|no te quedes (?:sin|por fuera)",
    ),
    "odio": (
        r"(?:te|los|las|lo|la) (?:voy|vamos|va|van) a (?:matar|quebrar|picar|apunalar|disparar|violar)",
        r"(?:mueran|muerte a|hay que matar a|hay que acabar con|exterminar a|fuera) (?:los|las|todos los|todas las)",
        r"(?:maldit|asqueros|cochin|put|suci|inmund)[oa]s? (?:negr|indi|venec|venezolan|judi|gay|marica|lesbian|"
        r"travesti|musulman|desplazad|discapacitad)\w*",
        r"(?:negr[oa]|indi[oa]|venec[oa]|judi[oa]|marica|gay|travesti)s? (?:de mierda|hijueputa|hp|asqueros[oa]|"
        r"inmund[oa])s?",
    ),
}
_COMPILADAS = {k: re.compile(r"\b(?:" + "|".join(v) + r")\b") for k, v in _REGLAS.items()}
# Dos palabras cerca dicen lo mismo de mil maneras: «eso te lo llevas fijo», «fijo que esa moto se la gana usted».
_GANA = re.compile(r"gan(?:as|a|an|ar\w*|amos|ad[oa]s?)|corona[ns]?")
_LLEVA = re.compile(r"llev(?:as|a|an|ar\w*)|premiad[oa]s?")
_GANE = re.compile(r"gane[ns]?|lleves?|lleven")
_GANADOR = re.compile(r"ganador(?:a|es|as)?")
_CIERTO = re.compile(
    r"segur\w*|fij[oa]s?|fijisimo|garantiz\w*|asegur\w*|promet\w*|juro|firmo|imposible|facil\w*|creeme|creanme|"
    r"obvio|sisoisi|palabrita|cuentelo|cuentalo|decretad[oa]|decreto"
)
_TODOS = re.compile(r"siempre|deveras|todos|todas|nadie|ciento|100")
_ESCASO = re.compile(r"ultim[oa]s|poc[oa]s|poquit[oa]s|poquitic[oa]s|agot\w*|acab\w*|vuelan|volando|contad[oa]s")
_ALGO = re.compile(_BOLETOS)
_QUIZAS = {"puedes", "puede", "pueden", "podrias", "podria", "podrian", "podemos", "si", "quien", "quieres", "quiere"}
_QUIZAS |= {"cuando", "poder", "intentar", "quieren"}
_VEHICULO = {"obligatorio", "contra", "todo", "incluido", "vigente", "del", "de", "vencido", "soat"}
_NUMERALES = {"dos", "tres", "cuatro", "cinco", "seis", "cifras", "2", "3", "4", "5"}
CERCA = 5
PARECIDO = 0.9  # dos lecturas del mismo letrero
# Las palabras que buscan las reglas: una sílaba mal oída («segúro», «ganaas») no esconde la frase.
_CLAVES = (
    *("seguro", "segura", "ganas", "ganar", "ganador", "ganadores", "garantizado", "garantizo", "garantizamos"),
    *("asegurado", "aseguro", "prometo", "premio", "suerte", "facil", "llevas", "pierdes", "perder", "duplicas"),
    *("ultimos", "ultimas", "boletos", "boletas", "numeros", "acaban", "acabando", "quedan", "pocos", "poquitos"),
    *("oportunidad", "agotados", "whatsapp", "telefono", "celular"),
)
_CIFRAS = {
    **{w: 1 for w in ("cero", "uno", "un", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve")},
    **{w: 2 for w in ("diez", "once", "doce", "trece", "catorce", "quince", "dieciseis", "diecisiete", "dieciocho")},
    **{w: 2 for w in ("diecinueve", "veinte", "veintiuno", "veintiun", "veintidos", "veintitres", "veinticuatro")},
    **{w: 2 for w in ("veinticinco", "veintiseis", "veintisiete", "veintiocho", "veintinueve")},
    **{w: 2 for w in ("treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa")},
    **{w: 3 for w in ("cien", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos")},
    **{w: 3 for w in ("setecientos", "ochocientos", "novecientos")},
}
_NO_ES_TELEFONO = {"mil", "millon", "millones", "pesos", "por"}
CIFRAS_TELEFONO = 7
PAUSA = 1.2  # segundos entre el comienzo de una palabra y el de la que sigue
POR_FRASE = 20
# Si no encontró promesas, qué tanto se le cree según lo claro que se oye. Con lo que notó de frases dichas con música
# encima (LEEME.md) y suponiendo que promete uno de cada diez videos.
NOTA = ((0, 9000), (7500, 9650), (8750, 9700), (9300, 9800), (10_000, 9800))
_PIDE_CONTACTO = re.compile(
    r"\b(?:arroba|punto com|triple ?w|\w*(?:wh?|gu)a(?:t ?)?[sz]+a\w*|telegram|"
    r"ne(?:k|qu) ?i\w?|[dg]av\w* ?plata|consign\w+|transferencias?|"
    r"pag\w+ (?:por fuera|directo|en efectivo)|instagram|insta|facebook|tiktok|gmail|hotmail|bancolombia|bre ?b|"
    r"(?:escrib|llam|contact|busqu|busc|timbr|marqu|marc|mand)\w*[aeo]n?me(?:l[oa]s?)?|"
    r"(?:mi|el|un|al) (?:correo|privado|interno|dm|inbox))\b"
)


@dataclass(frozen=True)
class Hallado:
    tipo: str  # promesa, escasez, contacto, odio
    frase: str  # como se dijo
    desde: int  # primera palabra
    hasta: int  # la que sigue a la última
    segundo: int | None = None


def _cerca(a: str, b: str) -> bool:
    """Se diferencian en una letra: cambiada, de más o de menos."""
    if abs(len(a) - len(b)) > 1:
        return False
    i = next((n for n, (x, y) in enumerate(zip(a, b, strict=False)) if x != y), min(len(a), len(b)))
    return a[i + 1 :] == b[i + 1 :] or a[i:] == b[i + 1 :] or a[i + 1 :] == b[i:]


def _clave(palabra: str) -> str:
    if len(palabra) < 6 or palabra in _CLAVES:
        return palabra
    palabra = re.sub(r"([aeiou])\1+", r"\1", re.sub(r"(.)\1{2,}", r"\1\1", palabra))
    return next((c for c in _CLAVES if _cerca(palabra, c)), palabra)


def _telefonos(palabras: Sequence[str]) -> list[tuple[int, int]]:
    """Números dichos uno tras otro que suman las cifras de un teléfono. Un precio («veinte mil pesos») no cuenta."""
    salida, desde, cifras = [], 0, 0
    for i, w in enumerate([*palabras, ""]):
        n = len(w) if w.isdigit() else _CIFRAS.get(w, 0)
        if n:
            desde, cifras = (i, 0) if cifras == 0 else (desde, cifras)
            cifras += n
        elif w != "y" or cifras == 0:
            if cifras >= CIFRAS_TELEFONO and w not in _NO_ES_TELEFONO:
                salida.append((desde, i))
            cifras = 0
    return salida


def _dudosa(palabras: Sequence[str], i: int) -> bool:
    """«puedes ganar», «si te la ganas», «el que gana»: no lo da por hecho."""
    j = i - 1
    while j >= 0 and palabras[j] in ("te", "se", "la", "lo", "las", "los", "le"):
        j -= 1
    if j > 0 and palabras[j] == "que":
        return palabras[j - 1] in ("el", "la", "los", "las", "lo", "persona")
    return j >= 0 and palabras[j] in _QUIZAS


def _juntas(palabras: Sequence[str], cortes: set[int]) -> list[tuple[str, int, int]]:
    """Lo que se dice con dos palabras cercanas, dentro de la misma frase. `cortes`: dónde termina cada frase."""
    salida = []
    for i, w in enumerate(palabras):
        if _GANA.fullmatch(w) and not _dudosa(palabras, i):
            cuales = [_CIERTO, _TODOS]
        elif (
            (_LLEVA.fullmatch(w) and not _dudosa(palabras, i))
            or _GANADOR.fullmatch(w)
            or (_GANE.fullmatch(w) and "no" in palabras[max(0, i - 3) : i])
        ):
            cuales = [_CIERTO]
        elif _ALGO.fullmatch(w):
            cuales = [_ESCASO]
        else:
            continue
        for j in range(max(0, i - CERCA), min(len(palabras), i + CERCA + 1)):
            a, b = min(i, j), max(i, j)
            sigue = palabras[j + 1] if j + 1 < len(palabras) else ""
            if i == j or any(a <= c < b for c in cortes) or not any(r.fullmatch(palabras[j]) for r in cuales):
                continue
            if sigue in (_NUMERALES if cuales == [_ESCASO] else _VEHICULO):
                continue
            salida.append(("escasez" if cuales == [_ESCASO] else "promesa", a, b + 1))
    return salida


def buscar(palabras: Sequence[str], segundos: Sequence[float] | None = None) -> list[Hallado]:
    """`palabras`: tal como se dijeron. Devuelve lo que hay que mirar, en orden y sin montar uno sobre otro."""
    limpias = [_clave(w.replace(" ", "")) for w in map(llano, palabras)]
    # «Sí ganas» no es lo mismo que «si ganas»: la tilde las separa.
    limpias = ["deveras" if w.lower().strip(" ,.;:¿?¡!") == "sí" else x for w, x in zip(palabras, limpias, strict=True)]
    for i in range(len(limpias) - 2):
        if limpias[i] in ("si", "y", "deveras") and limpias[i + 1 : i + 3] in (["o", "si"], ["o", "deveras"]):
            limpias[i : i + 3] = ["sisoisi", "", ""]
    lugar, texto = [], ""
    for i, w in enumerate(limpias):
        if w:
            texto += (" " if texto else "") + w
            lugar += [i] * (len(texto) - len(lugar))
    tramos = [(k, lugar[m.start()], lugar[m.end() - 1] + 1) for k, r in _COMPILADAS.items() for m in r.finditer(texto)]
    tramos += [("contacto", lugar[m.start()], lugar[m.end() - 1] + 1) for m in _PIDE_CONTACTO.finditer(texto)]
    tramos += _juntas(limpias, {i for i, w in enumerate(palabras) if w[-1:] in tuple(".?!")})
    tramos += [("contacto", a, b) for a, b in _telefonos(limpias)]
    tramos += [("contacto", i, i + 1) for i, w in enumerate(palabras) if comun.tipo_contacto(w)]
    salida: list[Hallado] = []
    for tipo, a, b in sorted(tramos, key=lambda t: (t[1], -t[2])):
        if salida and a < salida[-1].hasta:
            continue
        frase = " ".join(palabras[a:b]).strip(" ,.;:")
        salida.append(Hallado(tipo, frase, a, b, None if segundos is None else int(segundos[a])))
    return salida


def confianza(claro_pb: int | None) -> int | None:
    """Si no encontró ninguna promesa, qué tanto se le puede creer."""
    if claro_pb is None:
        return None
    x, y = zip(*NOTA, strict=True)
    return round(float(np.interp(claro_pb, x, y)))


def _frases(palabras: Sequence[Palabra]) -> list[tuple[int, int]]:
    """Dónde empieza y termina cada frase: en el punto, en la pausa o, si no para de hablar, cada tantas palabras."""
    salida, desde = [], 0
    for i, p in enumerate(palabras):
        ultima = i + 1 == len(palabras)
        pausa = not ultima and palabras[i + 1].segundo - p.segundo >= PAUSA
        largo = i + 1 - desde
        if ultima or p.texto[-1:] in tuple(".?!") or (pausa and largo >= 4) or largo >= POR_FRASE:
            salida.append((desde, i + 1))
            desde = i + 1
    return salida


def en_voz(palabras: Sequence[Palabra]) -> list[Hallado]:
    """Primero las palabras de siempre; en las frases donde no hay ninguna, lo que la frase quiere decir."""
    textos = [p.texto for p in palabras]
    salida = buscar(textos, [p.segundo for p in palabras])
    for a, b in _frases(palabras):
        if any(h.desde < b and h.hasta > a for h in salida):
            continue
        frase = " ".join(textos[a:b])
        tipo = sentido.que_dice(frase)
        if tipo != "nada":
            salida.append(Hallado(tipo, frase.strip(" ,.;:"), a, b, int(palabras[a].segundo)))
    return sorted(salida, key=lambda h: h.desde)


def en_texto(texto: str) -> list[Hallado]:
    return buscar(texto.split())


def _trozos(palabras: Sequence[str], hallados: Sequence[Hallado], desde: int, hasta: int) -> list[dict[str, Any]]:
    salida, i = [], desde
    for h in [x for x in hallados if x.desde < hasta and x.hasta > desde]:
        a, b = max(h.desde, desde), min(h.hasta, hasta)
        if a > i:
            salida.append({"texto": " ".join(palabras[i:a]) + " ", "hallazgo": None})
        salida.append({"texto": " ".join(palabras[a:b]), "hallazgo": h.tipo})
        i = b
    if i < hasta:
        salida.append({"texto": (" " if salida else "") + " ".join(palabras[i:hasta]), "hallazgo": None})
    return salida


def renglones(palabras: Sequence[Palabra], hallados: Sequence[Hallado]) -> list[dict[str, Any]]:
    """Lo que se dijo, partido donde la persona hace una pausa: `{inicio, trozos: [{texto, hallazgo}]}`."""
    textos = [p.texto for p in palabras]
    return [
        {"inicio": int(palabras[a].segundo), "trozos": _trozos(textos, hallados, a, b)} for a, b in _frases(palabras)
    ]


def _mismo(a: str, b: str) -> bool:
    a, b = llano(a), llano(b)
    return a == b or SequenceMatcher(None, a, b, autojunk=False).ratio() >= PARECIDO


def letreros(pantalla: Sequence[tuple[int, str]]) -> list[dict[str, Any]]:
    """Lo que está escrito, una sola vez si se repite en fotos seguidas: `{inicio, fin, texto, hallazgo}`. Si cambia
    una letra es el mismo mal leído, salvo que ahora diga algo que hay que mirar."""
    salida: list[dict[str, Any]] = []
    for segundo, texto in pantalla:
        tipo = next((h.tipo for h in en_texto(texto)), None)
        antes = salida[-1] if salida else None
        if antes and tipo in (None, antes["hallazgo"]) and _mismo(antes["texto"], texto):
            antes["fin"] = segundo
            continue
        salida.append({"inicio": segundo, "fin": segundo, "texto": texto, "hallazgo": tipo})
    return salida
