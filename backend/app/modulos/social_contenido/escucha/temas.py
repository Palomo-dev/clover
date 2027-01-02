"""Para qué sirve el premio, según lo que se dice en el video: trabajar, la casa, jugar, viajar o regalar.

Con eso Descubrir entiende que a alguien le interesa «para trabajar» aunque un video sea de una moto y otro de un
taladro. Busca las palabras de siempre y, en las demás frases, usa el modelo de `sentido.py` con una capa propia. La
lista es cerrada a propósito: nada de salud, religión, política, plata ni de cómo es la persona. Medidas en
`modelos_ia/LEEME.md`.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache

import numpy as np

from app.modulos.social_contenido.escucha import sentido
from app.modulos.social_contenido.vision.texto import llano

TEMAS = {
    "trabajar": "Para trabajar",
    "casa": "Para la casa",
    "jugar": "Para jugar",
    "viajar": "Para viajar y pasear",
    "regalar": "Para regalar",
}
CODIGOS = tuple(TEMAS)
# Lo que se dice con todas sus letras. «Juega con la lotería» habla del sorteo, no de jugar.
_REGLAS = {
    "trabajar": r"trabaj\w*|negocio|domicili(?:os|arios?)|emprend\w*|taller|oficina|clientes?|empresari\w*|"
    r"ganarse la vida|generar ingresos|producir|acarreos|trasteos|carreras del dia|obreros?|construccion",
    "casa": r"cocina(?:r|s)?|hogar|(?:la|su|de|una) sala|comedor|alcobas?|habitacion(?:es)?|patio|arriendo|"
    r"(?:en|para) (?:la|su|tu) casa|el cuarto|apartamento|lavar la ropa",
    "jugar": r"gamer|videojuegos?|(?:los|tus|sus|mejores|ultimos|cualquier|tres|dos|varios) juegos?|partidas?|jugar|"
    r"mandos?|lag|rankear|play ?station|xbox|nintendo",
    "viajar": r"viaj\w*|tiquetes|hotel|playa|paseos?|pasear|vacacion\w*|carretera|camping|acampar|maletas?|"
    r"vuelos?|cabana|turismo|crucero|escapada|rodar",
    "regalar": r"regal(?:o|os|ar|arle|arselo|aselo|en|e)|cumpleanos|aniversario|navidad|aguinaldo|obsequio|"
    r"dia de (?:la madre|las madres|el padre)|dia del padre|amor y amistad|sorprend\w+|sorpresa|quince anos",
}
_COMPILADAS = {k: re.compile(rf"\b(?:{v})\b") for k, v in _REGLAS.items()}
_SORTEO = re.compile(r"\bjugar(?: con)? (?:la loteria|el sorteo|responsab\w+|solo)\b")
SEGURA_PB = 9500
CUANTOS = 2  # temas por video: con más, todos los videos serían de todo


@dataclass(frozen=True)
class Tema:
    codigo: str
    seguridad_pb: int
    segundos: tuple[int, ...]


@lru_cache(maxsize=1)
def _capa() -> dict[str, np.ndarray]:
    with np.load(sentido.MODELOS / "temas.npz") as d:
        return {k: d[k].astype(np.float32) for k in d.files}


def dicho(frase: str) -> str | None:
    """El tema que nombra la frase. Si nombra dos, ninguno: que decida el sentido."""
    limpia = _SORTEO.sub(" ", llano(frase))
    nombra = [k for k, r in _COMPILADAS.items() if r.search(limpia)]
    return nombra[0] if len(nombra) == 1 else None


def _seguridad(nota: float, capa: dict[str, np.ndarray]) -> int:
    """De cuánto le gana el tema a «ninguno» a qué tan seguido acierta, medido con frases que no estudió."""
    return round(float(np.interp(nota, capa["escala_x"], capa["escala_y"])))


def de_frases(frases: Sequence[tuple[int, str]]) -> list[Tema]:
    """`frases`: segundo y lo que se dijo. Los temas del video, del más claro al menos."""
    suyas = [(s, f) for s, f in frases if len(f.split()) >= sentido.MINIMO_PALABRAS]
    if not suyas:
        return []
    e = np.stack([sentido.numeros(f) for _, f in suyas])
    capa = _capa()
    n = sentido.notas(e, capa)
    por_tema: dict[str, list[tuple[int, int]]] = {}
    for (segundo, frase), suya in zip(suyas, n, strict=True):
        nombrado = dicho(frase)
        if nombrado is not None:
            por_tema.setdefault(nombrado, []).append((int(segundo), SEGURA_PB))
        elif suya.max() >= capa["umbral"]:
            por_tema.setdefault(CODIGOS[int(suya.argmax())], []).append((int(segundo), _seguridad(suya.max(), capa)))
    hallados = [Tema(c, max(pb for _, pb in x), tuple(s for s, _ in x)) for c, x in por_tema.items()]
    return sorted(hallados, key=lambda t: (-len(t.segundos), -t.seguridad_pb))[:CUANTOS]
