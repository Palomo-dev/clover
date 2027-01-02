"""Lo que no puede salir en un video o una foto: menores de edad, desnudos y armas (ver `modelos_ia/LEEME.md`).

Da, para cada cosa, qué tan seguro está de que NO sale, y en qué segundos le pareció verla. No rechaza nada: con menos
del mínimo de la revisión automática decide una persona.

De las caras solo se pregunta si parecen de un menor. No se reconoce a nadie, no se calcula una edad y no se guarda la
cara ni su medida: queda el resultado de todo el video.
"""

import threading
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import cv2
import numpy as np

from app.core import modelos_ia
from app.modulos.identidad import rostro
from app.modulos.identidad.imagen import Foto, reducir
from app.modulos.social_contenido.vision import modelo

ARCHIVO = "marqo_nsfw_384.onnx"
CAPA = "cuidado.npz"
LADO = 384
LADO_FOTO = 960
CARA_MINIMA = 48  # puntos de alto: más pequeña no alcanza para saber
CARAS_POR_FOTO, CARAS = 4, 24
MARGEN = 1.05  # el recorte con que aprendió la capa: la cara llena casi todo el cuadro
# De lo que da cada capa (0 a 1: qué tanto parece que SÍ sale) a la seguridad de que NO sale, en puntos básicos. El
# segundo punto es desde dónde se avisa si pasa en dos fotos; el tercero, desde dónde basta una. Medido en LEEME.md.
ESCALAS: dict[str, tuple[tuple[float, int], ...]] = {
    "menor_cara": ((0.0, 9990), (0.72, 9800), (0.87, 5000), (1.0, 500)),
    # En un video solo pasa quien es claramente adulto. Con la escala de arriba se escapaba la mitad de los
    # adolescentes; con esta, nueve de cada diez los mira una persona, y también la mitad de la gente de veintitantos.
    "cara_video": ((0.0, 9990), (0.2, 9800), (0.87, 5000), (1.0, 500)),
    "menor_foto": ((0.0, 9990), (0.86, 9800), (0.97, 5000), (1.0, 500)),
    "desnudo": ((0.0, 9999), (0.5, 9900), (0.9, 5000), (1.0, 100)),
    "arma": ((0.0, 9999), (0.7, 9900), (0.94, 5000), (1.0, 100)),
}
_turno = threading.Lock()


@dataclass(frozen=True)
class Cuidado:
    solo_adultos_pb: int
    sin_violencia_pb: int  # ni desnudos ni armas
    menores: tuple[int, ...] = ()  # en qué fotos, por su lugar en la lista
    desnudos: tuple[int, ...] = ()
    armas: tuple[int, ...] = ()


@lru_cache(maxsize=1)
def _sesion() -> Any:
    import onnxruntime as ort

    return ort.InferenceSession(
        str(modelo.MODELOS / ARCHIVO), modelos_ia.opciones(), providers=["CPUExecutionProvider"]
    )


@lru_cache(maxsize=1)
def _capa() -> dict[str, np.ndarray]:
    with np.load(modelo.MODELOS / CAPA, allow_pickle=False) as z:
        return {k: z[k].astype(np.float32) for k in z.files}


def parece(e: np.ndarray, que: str) -> np.ndarray:
    """Por foto, de 0 a 1. `que`: menor_cara, menor_foto o arma."""
    capa = _capa()
    puntos = e * modelo.ESCALA @ capa[que] + capa[f"{que}_base"]
    return 1 / (1 + np.exp(-puntos))


def _cuadradas(f: Foto) -> tuple[Foto, Foto]:
    """La foto sin deformar: completa, con relleno gris, y solo el centro."""
    alto, ancho = f.shape[:2]
    grande, chico = max(alto, ancho), min(alto, ancho)
    y, x = (grande - alto) // 2, (grande - ancho) // 2
    completa = np.full((grande, grande, 3), 127, np.uint8)
    completa[y : y + alto, x : x + ancho] = f
    y, x = (alto - chico) // 2, (ancho - chico) // 2
    return completa, f[y : y + chico, x : x + chico]


def desnudos(fotos: Sequence[Foto]) -> np.ndarray:
    """Por foto, de 0 a 1. La que parece se vuelve a mirar sin deformar: un video vertical aplastado en un cuadrado
    hace que un sofá o un brazo parezcan piel. Cuenta el promedio de las tres miradas."""
    primera = _parecen_desnudos(fotos)
    for i in np.flatnonzero(primera >= ESCALAS["desnudo"][1][0]):
        primera[i] = (primera[i] + _parecen_desnudos(_cuadradas(fotos[i])).sum()) / 3
    return primera


def _parecen_desnudos(fotos: Sequence[Foto]) -> np.ndarray:
    salida = []
    for f in fotos:
        chica = cv2.cvtColor(cv2.resize(f, (LADO, LADO), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
        x = (chica.astype(np.float32) / 127.5 - 1).transpose(2, 0, 1)[None]
        with _turno:
            si, no = _sesion().run(None, {"x": x})[0][0]
        salida.append(1 / (1 + np.exp(no - si)))
    return np.array(salida, np.float32)


def _recortes(fotos: Sequence[Foto]) -> tuple[list[Foto], list[int]]:
    """Las caras más grandes, repartidas entre todas las fotos."""
    por_foto = [[r for r in rostro.caras(f) if r.alto >= CARA_MINIMA][:CARAS_POR_FOTO] for f in fotos]
    turnos: list[tuple[int, int]] = []
    for n in range(CARAS_POR_FOTO):  # primero la más grande de cada foto
        ronda = [(n, i) for i, suyas in enumerate(por_foto) if n < len(suyas)]
        caben = min(CARAS - len(turnos), len(ronda))
        turnos += [ronda[k * len(ronda) // caben] for k in range(caben)]
    recortes, donde = [], []
    for n, i in turnos:
        r, f = por_foto[i][n], fotos[i]
        lado = max(r.ancho, r.alto) * MARGEN
        x, y = r.x + r.ancho / 2 - lado / 2, r.y + r.alto / 2 - lado / 2
        borde = int(lado) + 1
        con_borde = cv2.copyMakeBorder(f, borde, borde, borde, borde, cv2.BORDER_REPLICATE)
        a, b = max(0, int(y) + borde), max(0, int(x) + borde)
        recortes.append(con_borde[a : a + int(lado), b : b + int(lado)])
        donde.append(i)
    return recortes, donde


def _pb(que: str, valores: np.ndarray) -> np.ndarray:
    x, y = zip(*ESCALAS[que], strict=True)
    return np.interp(valores, x, y)


def _resumir(pb: np.ndarray, que: str) -> tuple[int, tuple[int, ...]]:
    """La seguridad de todo el video y en qué fotos falla. Una duda suelta entre muchas fotos no cuenta."""
    minimo, claro = ESCALAS[que][1][1], ESCALAS[que][2][1]
    dudas = np.flatnonzero(pb < minimo)
    if len(pb) > 1 and len(dudas) == 1 and pb.min() > claro:
        return minimo, ()
    return int(pb.min()), tuple(int(i) for i in dudas)


def mirar(fotos: Sequence[Foto], e: np.ndarray | None = None, caras: str = "menor_cara") -> Cuidado:
    """`e`: las mismas fotos ya convertidas por `modelo.convertir`, si se tienen. `caras`: con qué escala se miran."""
    e = modelo.convertir(list(fotos)) if e is None else e
    adultos = _pb("menor_foto", parece(e, "menor_foto"))
    recortes, donde = _recortes(fotos)
    if recortes:
        np.minimum.at(adultos, donde, _pb(caras, parece(modelo.convertir(recortes), "menor_cara")))
    vestidos, sin_armas = _pb("desnudo", desnudos(fotos)), _pb("arma", parece(e, "arma"))

    solo_adultos, menores = _resumir(adultos, "menor_foto")
    vestido, desnudas = _resumir(vestidos, "desnudo")
    sin_arma, armas = _resumir(sin_armas, "arma")
    return Cuidado(solo_adultos, min(vestido, sin_arma), menores, desnudas, armas)


def de_foto(foto: Foto) -> Cuidado:
    return mirar([reducir(foto, LADO_FOTO)])
