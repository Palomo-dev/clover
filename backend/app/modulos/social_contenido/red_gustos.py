"""Aprende de todos cuánto vale cada pista para adivinar qué video le va a gustar a una persona.

- Por un lado está el video: su categoría, cómo se ve (`vector`) y para qué sirve el premio (`escucha/temas.py`). Por el
  otro, lo que la persona vio: lo de siempre y lo de este rato, y cuánto le gustó frente a lo demás que le salió. De
  ahí salen seis pistas, y de noche se aprende cuánto vale cada una. Sirve con un video recién publicado, que nadie ha
  visto, y con una persona nueva apenas ve unos cuantos.
- Lo que se dice en un video cuenta solo para quien alcanzó a oírlo: si se fue antes, ni le gustó ni le disgustó.
- No guarda quién es nadie. Lo que compró, cuánto gasta o cuándo paga no entra: no aprende a hacer gastar.
- Se examina adivinando lo que cada persona vio el último día, que no estudió. Solo queda lista (`sirve`) si le gana a
  la forma de hoy con 99 % de seguridad y al menos `MINIMO` personas.
- Que esté lista no la enciende: ordena solo a quien le toca una prueba que la pida (`prueba_orden.pesos`, «red»).

Medidas, y por qué no es una red más profunda, en `vision/modelos_ia/LEEME.md`.
"""

import itertools
import math
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

import numpy as np
from sqlalchemy import Float, and_, case, cast, delete, func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import PremioRifa
from app.modulos.social_contenido.escucha import temas
from app.modulos.social_contenido.gustos import DIAS_SENAL, MEDIA_VIDA_DIAS
from app.modulos.social_contenido.modelos import GustoPersona, RedGustos, Video, VideoContenido, Vista
from app.modulos.social_contenido.vision import copias, modelo

VERSION = 1
PISTAS = ("categoria", "imagen", "tema")
RATOS = ("siempre", "rato")
HISTORIA = 80  # videos que se miran de cada persona
CONOCIDA = 5  # con menos videos vistos no se dice nada de la persona
MEDIA_VIDA_RATO = 6.0  # videos
HORAS_RATO = 12.0
POCO = 1.5  # con menos videos parecidos que estos, todavía no se está seguro
FRENO = 1e-3
ENTERO, POCO_VISTO = 0.9, 0.4  # desde cuánto del video se cuenta que le gustó, y hasta cuánto que no
MINIMO = 100
SEGURIDAD = 2.58  # 99 %
VISTAS_MAXIMO = 100_000


@dataclass
class Videos:
    """Una fila por video. `imagen` de largo 1, o ceros si no se ha mirado. `categorias` y `temas`: una columna por cada
    uno, 1 si lo tiene."""

    imagen: np.ndarray
    categorias: np.ndarray
    temas: np.ndarray
    empieza: np.ndarray | None = None  # en qué segundo se empieza a hablar de cada tema

    def de(self, cuales: np.ndarray) -> "Videos":
        empieza = None if self.empieza is None else self.empieza[cuales]
        return Videos(self.imagen[cuales], self.categorias[cuales], self.temas[cuales], empieza)

    def hasta_donde_vio(self, segundos: np.ndarray | None) -> "Videos":
        """Una fila por vista: sin los temas a los que no alcanzó a llegar."""
        if segundos is None or self.empieza is None:
            return self
        return Videos(self.imagen, self.categorias, self.temas * (segundos[:, None] >= self.empieza))


@dataclass
class Vistas:
    """Todo por número: de quién, qué video (su fila), cuándo en días, y de 0 a 1 cuánto vio. Ordenadas por persona y
    por fecha."""

    persona: np.ndarray
    video: np.ndarray
    dia: np.ndarray
    gusto: np.ndarray
    segundos: np.ndarray | None = None  # hasta dónde vio

    def hasta(self, dia: float) -> "Vistas":
        q = self.dia < dia
        segundos = None if self.segundos is None else self.segundos[q]
        return Vistas(self.persona[q], self.video[q], self.dia[q], self.gusto[q], segundos)

    def vio(self, videos: Videos, cuales: slice) -> Videos:
        segundos = None if self.segundos is None else self.segundos[cuales]
        return videos.de(self.video[cuales]).hasta_donde_vio(segundos)


@dataclass
class Red:
    media: np.ndarray  # lo que tienen en común todas las imágenes
    pesos: np.ndarray  # por rato y por pista
    fijo: float


# ---- Cuentas -----------------------------------------------------------------------------------------------------


def _sin_lo_comun(imagen: np.ndarray, media: np.ndarray) -> np.ndarray:
    """Quita lo que tienen todos los videos: si no, todos se parecen a todos."""
    d = (imagen - media) * (np.abs(imagen).sum(axis=1, keepdims=True) > 0)
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)


def historia(dia: np.ndarray, gusto: np.ndarray, ahora: float) -> tuple[np.ndarray, np.ndarray]:
    """De lo que vio, del más viejo al más nuevo: cuánto cuenta cada uno en cada rato, y cuánto le gustó frente a lo
    demás que le salió (negativo si menos)."""
    hace = np.maximum(ahora - dia, 0)
    orden = np.arange(len(dia))[::-1]
    siempre = 0.5 ** (hace / MEDIA_VIDA_DIAS)
    rato = 0.5 ** (orden / MEDIA_VIDA_RATO) * (hace * 24 <= HORAS_RATO)
    return np.stack([siempre, rato]), gusto - gusto.mean()


def pistas(media: np.ndarray, videos: Videos, vio: Videos, p: np.ndarray, r: np.ndarray) -> np.ndarray:
    """Video × rato × pista: cuánto le gustaron los que se parecen en eso. `p` y `r`: lo que da `historia`."""
    imagen = np.maximum(_sin_lo_comun(videos.imagen, media) @ _sin_lo_comun(vio.imagen, media).T, 0) ** 2
    cerca = np.stack([(videos.categorias @ vio.categorias.T) > 0, imagen, (videos.temas @ vio.temas.T) > 0]).astype(
        np.float64
    )
    arriba = np.einsum("kh,jvh->vkj", p * r, cerca)
    return arriba / (np.einsum("kh,jvh->vkj", p, cerca) + POCO)


def notas(red: Red, videos: Videos, vio: Videos, p: np.ndarray, r: np.ndarray) -> np.ndarray:
    return (pistas(red.media, videos, vio, p, r) * red.pesos).sum(axis=(1, 2)) + red.fijo


def _personas(v: Vistas) -> list[tuple[int, int]]:
    return list(itertools.pairwise(np.flatnonzero(np.r_[True, v.persona[1:] != v.persona[:-1], True]).tolist()))


def entrenar(videos: Videos, v: Vistas) -> Red:
    """Regresión logística con los seis números; siempre da lo mismo con los mismos datos."""
    hay = np.abs(videos.imagen).sum(axis=1) > 0
    media = videos.imagen[hay].mean(axis=0) if hay.any() else np.zeros(videos.imagen.shape[1])
    x, y = [], []
    for a, b in _personas(v):
        # En tandas: una persona ve varios seguidos, y lo que se sabe de ella casi no cambia entre uno y otro.
        for i in range(a + CONOCIDA, b, 3):
            antes, sigue = slice(max(a, i - HISTORIA), i), slice(i, min(i + 3, b))
            p, r = historia(v.dia[antes], v.gusto[antes], float(v.dia[i]))
            x.append(pistas(media, videos.de(v.video[sigue]), v.vio(videos, antes), p, r))
            y.append(v.gusto[sigue])
    if not x:
        return Red(media, np.zeros((len(RATOS), len(PISTAS))), 0.0)
    datos = np.concatenate(x).reshape(-1, len(RATOS) * len(PISTAS))
    datos = np.hstack([datos, np.ones((len(datos), 1))])
    meta = np.concatenate(y)
    w = np.zeros(datos.shape[1])
    freno = FRENO * len(datos) * np.eye(len(w))
    freno[-1, -1] = 0
    for _ in range(12):  # Newton: con seis números llega en menos de diez
        q = 1 / (1 + np.exp(-np.clip(datos @ w, -30, 30)))
        curva = datos.T @ (datos * (q * (1 - q))[:, None]) + freno + 1e-6 * np.eye(len(w))
        w = w - np.linalg.solve(curva, datos.T @ (q - meta) + freno @ w)
    return Red(media, w[:-1].reshape(len(RATOS), len(PISTAS)), float(w[-1]))


def separa(nota: np.ndarray, gusto: np.ndarray) -> float | None:
    """De cada pareja de un video que vio entero y uno que no, cuántas veces puso primero el que vio. 0,5 es al azar."""
    si, no = nota[gusto >= ENTERO], nota[gusto < POCO_VISTO]
    if not len(si) or not len(no):
        return None
    d = si[:, None] - no[None, :]
    return float((d > 0).mean() + 0.5 * (d == 0).mean())


def como_hoy(videos: Videos, vio: Videos, p: np.ndarray, gusto: np.ndarray) -> np.ndarray:
    """Lo que hace Descubrir sin la red, de 0 a 1: los puntos de cada categoría (los de `gustos.al_ver`) y, dentro de
    ella, cuánto se parece la imagen a lo que le gustó."""
    puntos = np.where(gusto >= ENTERO, 3.0, np.where(gusto >= POCO_VISTO, 1.0, np.where(gusto <= 0, -1.0, 0.0))) * p[0]
    por_categoria = np.maximum(puntos @ vio.categorias, 0)
    g = (videos.categorias * (por_categoria / (por_categoria + 4.67))).max(axis=1, initial=0)
    bien = puntos > 0
    if bien.any():
        s = videos.imagen @ (puntos[bien] @ vio.imagen[bien])
        for c in range(videos.categorias.shape[1]):
            aqui = videos.categorias[:, c] > 0
            if aqui.sum() >= 2 and por_categoria[c] > 0:
                z = np.clip((s[aqui] - s[aqui].mean()) / (2 * s[aqui].std() + 1e-6), -1, 1)
                g[aqui] += 0.5 * np.minimum(g[aqui], 1 - g[aqui]) * z
    return g


def mezclar(hoy: np.ndarray, nota: np.ndarray) -> np.ndarray:
    """La mitad lo de hoy, que respeta lo que la persona eligió, y la mitad la red, de 0 a 1 en la misma lista."""
    return (hoy + (nota - nota.min()) / max(float(np.ptp(nota)), 1e-6)) / 2


def examinar(red: Red, videos: Videos, v: Vistas, desde: float) -> np.ndarray:
    """Una fila por persona: qué tan bien adivina la mezcla y qué tan bien la forma de hoy lo que vio desde `desde`.
    Saben lo de antes y el primer tercio de ese rato, como en la app: la lista se vuelve a ordenar mientras baja."""
    salida = []
    for a, b in _personas(v):
        medio = a + int(np.searchsorted(v.dia[a:b], desde))
        if medio - a < CONOCIDA or medio == b:
            continue
        medio += (b - medio) // 3
        antes = slice(max(a, medio - HISTORIA), medio)
        p, r = historia(v.dia[antes], v.gusto[antes], float(v.dia[medio]))
        suyos, vio, gusto = videos.de(v.video[medio:b]), v.vio(videos, antes), v.gusto[medio:b]
        hoy = como_hoy(suyos, vio, p, v.gusto[antes])
        nueva, vieja = separa(mezclar(hoy, notas(red, suyos, vio, p, r)), gusto), separa(hoy, gusto)
        if nueva is not None and vieja is not None:
            salida.append((nueva, vieja))
    return np.array(salida).reshape(-1, 2)


def le_gana(examen: np.ndarray) -> bool:
    if len(examen) < MINIMO:
        return False
    d = examen[:, 0] - examen[:, 1]
    return bool(d.mean() > SEGURIDAD * d.std(ddof=1) / math.sqrt(len(d)))


# ---- La base -----------------------------------------------------------------------------------------------------


def traer(db: Session, ids: Sequence[uuid.UUID]) -> Videos:
    """Los videos en ese orden."""
    fila = {v: i for i, v in enumerate(ids)}
    imagen = np.zeros((len(ids), modelo.LARGO), np.float32)
    suyos = np.zeros((len(ids), len(temas.CODIGOS)), np.float32)
    empieza = np.zeros_like(suyos)
    for video, vector, de_que in db.execute(
        select(VideoContenido.video_id, VideoContenido.vector, VideoContenido.temas).where(
            VideoContenido.video_id.in_(ids)
        )
    ):
        if vector:
            imagen[fila[video]] = copias.abrir(vector, modelo.LARGO)[0]
        for codigo, desde in de_que.items():
            if codigo in temas.CODIGOS:
                donde = fila[video], temas.CODIGOS.index(codigo)
                suyos[donde], empieza[donde] = 1, desde
    codigos = premios.codigos_categoria(db)
    columnas = {c: i for i, c in enumerate(sorted(set(codigos.values())))}
    categorias = np.zeros((len(ids), len(columnas)), np.float32)
    for video, categoria in db.execute(
        select(Video.id, PremioRifa.categoria)
        .join(PremioRifa, PremioRifa.rifa_id == Video.rifa_id)
        .where(Video.id.in_(ids))
    ):
        codigo = codigos.get((categoria or "").lower())
        if codigo:
            categorias[fila[video], columnas[codigo]] = 1
    return Videos(imagen, categorias, suyos, empieza)


_CUANTO_VIO = case(
    (Vista.rapida, 0.0), else_=func.least(1.0, cast(Vista.segundos, Float) / func.greatest(Video.duracion_segundos, 1))
)
# Solo lo de quien deja que aprendamos, y desde que borró lo aprendido si lo borró.
_SE_PUEDE = and_(
    func.coalesce(GustoPersona.aprender, True),
    or_(GustoPersona.borrado_en.is_(None), Vista.vista_en > GustoPersona.borrado_en),
)


def _dias(momento: object) -> float:
    return momento.timestamp() / 86400  # type: ignore[attr-defined]


def _vistas(db: Session) -> tuple[list[uuid.UUID], Vistas]:
    ahora = reloj.ahora()
    filas = db.execute(
        select(Vista.usuario_id, Vista.video_id, Vista.vista_en, _CUANTO_VIO, Vista.segundos)
        .join(Video, Video.id == Vista.video_id)
        .outerjoin(GustoPersona, GustoPersona.usuario_id == Vista.usuario_id)
        .where(Vista.vista_en >= ahora - timedelta(days=DIAS_SENAL), _SE_PUEDE)
        .order_by(Vista.vista_en.desc())
        .limit(VISTAS_MAXIMO)
    ).all()
    filas.sort(key=lambda f: (f[0].int, f[2]))
    ids = sorted({f[1] for f in filas})
    donde, quien = {v: i for i, v in enumerate(ids)}, {}
    for f in filas:
        quien.setdefault(f[0], len(quien))
    return ids, Vistas(
        np.array([quien[f[0]] for f in filas], np.int64),
        np.array([donde[f[1]] for f in filas], np.int64),
        np.array([_dias(f[2]) for f in filas]),
        np.array([float(f[3]) for f in filas]),
        np.array([f[4] for f in filas]),
    )


def entrenar_de_noche(db: Session) -> int:
    """Una vez cada noche. Con poca gente no hace nada."""
    ahora = reloj.ahora()
    if not 2 <= ahora.astimezone(reloj.ZONA_NEGOCIO).hour < 5:
        return 0
    ultima = db.scalar(select(func.max(RedGustos.entrenada_en)))
    if ultima is not None and ahora - ultima < timedelta(hours=20):
        return 0
    gente = db.scalar(
        select(func.count(func.distinct(Vista.usuario_id))).where(Vista.vista_en >= ahora - timedelta(days=1))
    )
    if (gente or 0) < MINIMO:
        return 0
    aprender(db)
    db.execute(delete(RedGustos).where(RedGustos.entrenada_en < ahora - timedelta(days=DIAS_SENAL)))
    db.commit()
    return 1


def aprender(db: Session) -> RedGustos:
    """Sin commit."""
    ids, v = _vistas(db)
    videos, desde = traer(db, ids), _dias(reloj.ahora()) - 1
    red = entrenar(videos, v.hasta(desde))
    examen = examinar(red, videos, v, desde)
    nota, hoy = examen.mean(axis=0).tolist() if len(examen) else (0.5, 0.5)
    fila = RedGustos(
        entrenada_en=reloj.ahora(),
        version=VERSION,
        media=red.media.astype(np.float16).tobytes(),
        pesos=[*np.round(red.pesos, 4).ravel().tolist(), round(red.fijo, 4)],
        sirve=le_gana(examen),
        nota=nota,
        nota_de_hoy=hoy,
        personas=len(examen),
        vistas=len(v.dia),
    )
    db.add(fila)
    db.flush()
    return fila


def panel(db: Session) -> dict[str, Any]:
    """Cómo salió lo aprendido en las últimas noches. De nadie en particular."""
    ahora = reloj.ahora()
    noches = db.scalars(select(RedGustos).order_by(RedGustos.entrenada_en.desc()).limit(3)).all()
    ayer = db.scalar(
        select(func.count(func.distinct(Vista.usuario_id))).where(Vista.vista_en >= ahora - timedelta(days=1))
    )
    reciente = bool(noches) and ahora - noches[0].entrenada_en < timedelta(hours=48)
    return {
        "estado": "faltan_datos" if not reciente else "listo" if lista(db) is not None else "sin_mejora",
        "personas_ayer": ayer or 0,
        "minimo_personas": MINIMO,
        "noches": [
            {
                "fecha": reloj.en_zona(n.entrenada_en),
                "hoy_pb": round(n.nota_de_hoy * 10_000),
                "aprendido_pb": round(n.nota * 10_000),
                "personas": n.personas,
                "gana": n.sirve,
            }
            for n in noches
        ],
    }


def lista(db: Session) -> Red | None:
    """La última, si pasó el examen. Si la de anoche no lo pasó, ninguna: se ordena como siempre."""
    fila = db.scalar(select(RedGustos).order_by(RedGustos.entrenada_en.desc()).limit(1))
    if fila is None or not fila.sirve or fila.version != VERSION:
        return None
    pesos = np.array(fila.pesos[:-1]).reshape(len(RATOS), len(PISTAS))
    return Red(np.frombuffer(fila.media, np.float16).astype(np.float32), pesos, fila.pesos[-1])


def para(db: Session, usuario_id: uuid.UUID, ids: Sequence[uuid.UUID]) -> np.ndarray | None:
    """La nota de cada video para esa persona, o None si la red no está lista o todavía no la conoce."""
    red = lista(db) if ids else None
    if red is None:
        return None
    filas = db.execute(
        select(Vista.video_id, Vista.vista_en, _CUANTO_VIO, Vista.segundos)
        .join(Video, Video.id == Vista.video_id)
        .outerjoin(GustoPersona, GustoPersona.usuario_id == Vista.usuario_id)
        .where(Vista.usuario_id == usuario_id, _SE_PUEDE)
        .order_by(Vista.vista_en.desc())
        .limit(HISTORIA)
    ).all()[::-1]
    if len(filas) < CONOCIDA:
        return None
    todos = list(dict.fromkeys([*ids, *(f[0] for f in filas)]))
    videos, donde = traer(db, todos), {v: i for i, v in enumerate(todos)}
    quitados = db.scalar(select(GustoPersona.detalle_fuera).where(GustoPersona.usuario_id == usuario_id)) or []
    videos.temas[:, [i for i, c in enumerate(temas.CODIGOS) if f"tema:{c}" in quitados]] = 0
    p, r = historia(
        np.array([_dias(f[1]) for f in filas]), np.array([float(f[2]) for f in filas]), _dias(reloj.ahora())
    )
    vio = videos.de(np.array([donde[f[0]] for f in filas])).hasta_donde_vio(np.array([f[3] for f in filas]))
    return notas(red, videos.de(np.arange(len(ids))), vio, p, r)
