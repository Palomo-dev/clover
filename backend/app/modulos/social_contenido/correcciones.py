"""El reconocedor aprende de lo que confirma o corrige una persona en el panel.

Encima de la capa entrenada (`vision/modelo.py`) va un ajuste pequeño que empieza en cero: cuánto sumarle a cada
producto según los números de la foto. Cada noche se aprende desde el comienzo con todos los videos revisados por una
persona, y solo se usa si pasa dos exámenes:

- **Con videos que no estudió.** Se parte a los rifadores en grupos y cada grupo se califica con lo que se aprendió de
  los demás. Tiene que acertar en más videos, con 99 % de seguridad de que no fue suerte, y no equivocarse más veces
  estando seguro.
- **Con el examen fijo** (`modelos_ia/examen.npz`, fotos libres que nunca cambian). Ahí no puede bajar: aprender de lo
  nuevo no puede dañar lo que ya sabía.

Si la última noche no los pasa, no se usa ninguno: queda la capa de siempre. Pasarlos no basta: mientras el interruptor
`soc_revisor_usa_correcciones` esté apagado, aprende y guarda sus notas, pero no se usa. No guarda fotos ni nada de
personas.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from functools import lru_cache
from math import comb

import numpy as np
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.rifas.modelos import PremioRifa, Rifa
from app.modulos.social_contenido import comun, noche
from app.modulos.social_contenido.modelos import (
    AjusteVision,
    EstadoReconocimiento,
    Origen,
    PremioDetalle,
    Video,
    VideoContenido,
    VideoPremio,
)
from app.modulos.social_contenido.vision import catalogo, copias, modelo

MINIMO_VIDEOS, MINIMO_RIFADORES = 60, 15
MAXIMO_VIDEOS = 3000  # los más nuevos
FOTOS = 4  # de cada video
GRUPOS = 5
SUERTE = 0.01
SEGURO = 0.85
FRENO = 0.02  # cuánto cuesta alejarse de la capa de siempre: con pocos ejemplos se mueve poco
VUELTAS = 150
GUARDAR = timedelta(days=90)
_E = EstadoReconocimiento


@dataclass(frozen=True)
class Ejemplos:
    fotos: np.ndarray  # una fila por foto
    video: np.ndarray  # de qué video es cada foto
    producto: np.ndarray  # por video, su columna en `modelo.productos`; la última es «no se ve»
    categoria: np.ndarray  # por video
    rifador: np.ndarray  # por video

    def de(self, videos: np.ndarray) -> "Ejemplos":
        suyas = np.flatnonzero(np.isin(self.video, videos))
        lugar = np.full(len(self.producto), -1)
        lugar[videos] = np.arange(len(videos))
        return Ejemplos(
            self.fotos[suyas],
            lugar[self.video[suyas]],
            self.producto[videos],
            self.categoria[videos],
            self.rifador[videos],
        )


def _caben(categorias: np.ndarray) -> np.ndarray:
    """Por fila, qué columnas compiten: las de su categoría y «no se ve»."""
    suyas = np.array([p.categoria for p in catalogo.visibles()])
    return np.concatenate([categorias[:, None] == suyas, np.ones((len(categorias), 1), bool)], axis=1)


def _reparto(puntos: np.ndarray, caben: np.ndarray) -> np.ndarray:
    x = np.where(caben, puntos, -np.inf)
    p = np.exp(x - x.max(axis=1, keepdims=True))
    return p / p.sum(axis=1, keepdims=True)


def aprender(ej: Ejemplos) -> np.ndarray:
    """El ajuste: una fila por número de la foto y una columna por producto."""
    x = ej.fotos * modelo.ESCALA
    base = modelo.productos(ej.fotos) * modelo.FUERZA
    caben = _caben(ej.categoria)[ej.video]
    verdad = np.eye(base.shape[1], dtype=np.float32)[ej.producto[ej.video]]
    peso = (1 / np.bincount(ej.video, minlength=len(ej.producto))[ej.video]).astype(np.float32)[:, None]
    ajuste = np.zeros((x.shape[1], base.shape[1]), np.float32)
    antes, paso = ajuste, 1.0 / (modelo.ESCALA**2 / 2 + FRENO * modelo.ESCALA**2)
    for n in range(VUELTAS):
        aqui = ajuste + n / (n + 3) * (ajuste - antes)
        g = x.T @ ((_reparto(base + x @ aqui, caben) - verdad) * peso) / len(ej.producto)
        antes, ajuste = ajuste, (aqui - paso * (g + FRENO * modelo.ESCALA**2 * aqui / 100)).astype(np.float32)
    return ajuste


def _responde(ej: Ejemplos, ajuste: np.ndarray | None) -> tuple[np.ndarray, np.ndarray]:
    """Por video: si acertó, y si se equivocó estando seguro. Como en `reconocer`, las fotos pesan como su promedio."""
    puntos = modelo.productos(ej.fotos) * modelo.FUERZA
    if ajuste is not None:
        puntos = puntos + ej.fotos * modelo.ESCALA @ ajuste
    cuantas = np.bincount(ej.video, minlength=len(ej.producto))
    juntos = np.zeros((len(ej.producto), puntos.shape[1]))
    np.add.at(juntos, ej.video, puntos)
    p = _reparto(juntos / cuantas[:, None], _caben(ej.categoria))
    bien = p.argmax(axis=1) == ej.producto
    return bien, ~bien & (p.max(axis=1) >= SEGURO)


def _por_suerte(gana: int, pierde: int) -> float:
    """Qué tan fácil sería ganar tantas veces lanzando una moneda."""
    n = gana + pierde
    return sum(comb(n, k) for k in range(gana, n + 1)) / 2**n


@lru_cache(maxsize=1)
def _fijo() -> Ejemplos:
    with np.load(modelo.MODELOS / "examen.npz", allow_pickle=False) as z:
        codigos = [str(c) for c in z["productos"]]
        fotos, cuales = copias.abrir(z["e"].tobytes(), modelo.LARGO), z["y"]
    columnas = {p.codigo: i for i, p in enumerate(catalogo.visibles())}
    sirven = np.flatnonzero([codigos[y] in columnas for y in cuales])
    producto = np.array([columnas[codigos[cuales[i]]] for i in sirven])
    categoria = np.array([catalogo.visibles()[i].categoria for i in producto])
    return Ejemplos(fotos[sirven], np.arange(len(sirven)), producto, categoria, np.arange(len(sirven)))


@dataclass(frozen=True)
class Nota:
    videos: int
    nota: float  # de cada video revisado, cuántos acierta con lo aprendido
    nota_de_hoy: float
    fijo: float  # en el examen fijo
    fijo_de_hoy: float
    sirve: bool


def examinar(ej: Ejemplos, ajuste: np.ndarray) -> Nota:
    rifadores = np.unique(ej.rifador)
    grupo = np.random.default_rng(0).permutation(len(rifadores)) % GRUPOS
    de = grupo[np.searchsorted(rifadores, ej.rifador)]
    con, mal = np.zeros(len(de), bool), np.zeros(len(de), bool)
    hoy, mal_hoy = _responde(ej, None)
    for g in range(GRUPOS):
        suyos = np.flatnonzero(de == g)
        if len(suyos):
            con[suyos], mal[suyos] = _responde(ej.de(suyos), aprender(ej.de(np.flatnonzero(de != g))))
    fijo, fijo_mal = _responde(_fijo(), ajuste)
    fijo_hoy, fijo_mal_hoy = _responde(_fijo(), None)
    sirve = (
        len(de) >= MINIMO_VIDEOS
        and len(rifadores) >= MINIMO_RIFADORES
        and _por_suerte(int((con & ~hoy).sum()), int((hoy & ~con).sum())) < SUERTE
        and mal.sum() <= mal_hoy.sum()
        and fijo.sum() >= fijo_hoy.sum()
        and fijo_mal.sum() <= fijo_mal_hoy.sum()
    )
    return Nota(len(de), float(con.mean()), float(hoy.mean()), float(fijo.mean()), float(fijo_hoy.mean()), bool(sirve))


def traer(db: Session) -> Ejemplos | None:
    """Los videos donde una persona dijo qué producto es, o dijo que el premio no sale. Solo los de un premio: en un
    combo no se sabe de cuál es cada foto."""
    uno = select(PremioRifa.rifa_id).group_by(PremioRifa.rifa_id).having(func.count() == 1)
    filas = db.execute(
        select(
            VideoContenido.vector_cuadros,
            PremioDetalle.producto,
            VideoPremio.estado,
            VideoPremio.desde,
            VideoPremio.hasta,
            Video.duracion_segundos,
            Rifa.rifador_id,
        )
        .join(Video, Video.id == VideoContenido.video_id)
        .join(Rifa, Rifa.id == Video.rifa_id)
        .join(PremioRifa, PremioRifa.rifa_id == Rifa.id)
        .join(PremioDetalle, PremioDetalle.premio_id == PremioRifa.id)
        .join(VideoPremio, (VideoPremio.video_id == Video.id) & (VideoPremio.premio_id == PremioRifa.id))
        .where(
            PremioRifa.rifa_id.in_(uno),
            VideoContenido.vector_cuadros.is_not(None),
            PremioDetalle.producto.in_([p.codigo for p in catalogo.visibles()]),
            or_(
                VideoPremio.estado.in_((_E.CONFIRMADO, _E.NO_APARECE)),
                PremioDetalle.producto_origen == Origen.PERSONA,
            ),
        )
        .order_by(Video.recibido_en.desc())
        .limit(MAXIMO_VIDEOS)
    ).all()
    columnas = {p.codigo: i for i, p in enumerate(catalogo.visibles())}
    fotos: list[np.ndarray] = []
    datos: list[tuple[int, str, uuid.UUID]] = []
    for vector, producto, estado, desde, hasta, duracion, rifador in filas:
        e = copias.abrir(vector, modelo.LARGO)
        sale = estado != _E.NO_APARECE
        if sale and desde is not None and hasta is not None:
            segundos = (np.arange(len(e)) + 0.5) * duracion / len(e)
            dentro = (segundos >= desde) & (segundos <= hasta)
            e = e[dentro] if dentro.any() else e
        fotos.append(e[np.unique(np.linspace(0, len(e) - 1, FOTOS).round().astype(int))])
        datos.append((columnas[producto] if sale else len(columnas), catalogo.PRODUCTO[producto].categoria, rifador))
    if not datos:
        return None
    return Ejemplos(
        np.concatenate(fotos),
        np.repeat(np.arange(len(fotos)), [len(f) for f in fotos]),
        np.array([d[0] for d in datos]),
        np.array([d[1] for d in datos]),
        np.array([d[2].int % 2**62 for d in datos]),
    )


_ULTIMO = select(func.max(AjusteVision.aprendido_en))


def aprender_de_noche(db: Session) -> int:
    """Una vez cada noche, y solo si hay algo nuevo que aprender."""
    return noche.intentar(db, "correcciones", lambda: _toca(db), lambda: _aprender_y_guardar(db))


def _toca(db: Session) -> bool:
    ultima = db.scalar(_ULTIMO)
    if ultima is not None and reloj.ahora() - ultima < timedelta(hours=20):
        return False
    revisados = or_(VideoPremio.revisado_en > ultima, PremioDetalle.actualizado_en > ultima) if ultima else None
    consulta = (
        select(func.count())
        .select_from(VideoPremio)
        .join(PremioDetalle, PremioDetalle.premio_id == VideoPremio.premio_id)
        .where(or_(VideoPremio.revisado_por.is_not(None), PremioDetalle.producto_origen == Origen.PERSONA))
    )
    nuevos = db.scalar(consulta if revisados is None else consulta.where(revisados)) or 0
    todos = nuevos if revisados is None else db.scalar(consulta) or 0
    return bool(nuevos) and todos >= MINIMO_VIDEOS


def _aprender_y_guardar(db: Session) -> bool:
    ultimo, leido_en = db.scalar(_ULTIMO), reloj.ahora()
    ej = traer(db)
    db.commit()  # la cuenta puede durar más de lo que la base deja quieta una transacción
    if ej is None:
        return False
    fila = _calificado(ej, leido_en)
    noche.turno(db, "correcciones")
    if db.scalar(_ULTIMO) != ultimo:
        return False  # otra copia ya guardó el de esta noche
    db.add(fila)
    db.execute(delete(AjusteVision).where(AjusteVision.aprendido_en < leido_en - GUARDAR))
    db.commit()
    return True


def _calificado(ej: Ejemplos, leido_en: datetime) -> AjusteVision:
    """`leido_en`: lo que se corrija mientras se calcula queda para la otra noche."""
    ajuste = aprender(ej)
    nota = examinar(ej, ajuste)
    return AjusteVision(
        aprendido_en=leido_en,
        version=modelo.VERSION,
        ajuste=ajuste.astype(np.float16).tobytes(),
        sirve=nota.sirve,
        nota=nota.nota,
        nota_de_hoy=nota.nota_de_hoy,
        examen_fijo=nota.fijo,
        examen_fijo_de_hoy=nota.fijo_de_hoy,
        videos=nota.videos,
    )


def listo(db: Session) -> np.ndarray | None:
    """El último, si está encendido, pasó los exámenes y es de este modelo. Si no, None: la capa de siempre."""
    if comun.parametro(db, "soc_revisor_usa_correcciones") is not True:
        return None
    fila = db.scalar(select(AjusteVision).order_by(AjusteVision.aprendido_en.desc()).limit(1))
    if fila is None or not fila.sirve or fila.version != modelo.VERSION:
        return None
    return np.frombuffer(fila.ajuste, np.float16).reshape(modelo.LARGO, -1).astype(np.float32)
