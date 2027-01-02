"""«Lo que te gusta»: qué aprende Descubrir de cada persona, cómo lo explica y cómo se borra.

Usa solo lo que la persona hace con los videos y las rifas (ver, pasar rápido, guardar, compartir, preguntar, abrir una
rifa, apartar números, comprar sí o no, «No me interesa») y lo que elige. Nunca usa cuánto gasta, cómo paga, sus
mensajes, sus documentos ni su ubicación exacta, y repetir lo mismo no suma: cada video o rifa cuenta una vez por cada
tipo de señal.

- Una señal pesa la mitad cada 22 días y a los 90 se borra.
- Pasar al siguiente video en menos de 3 segundos baja un poco ese tema. Todos los que pase rápido juntos restan como
  mucho `TOPE_RAPIDO`, la mitad de lo que suma elegirlo; si después lo ve bien, deja de restar.
- Con `DISTINTOS` rifas que le gustaron de una categoría también aprende cómo se ven (`Gusto.parecido`): el promedio de
  sus videos en números. Con eso, entre dos motos sale primero la que se parece a las que le gustan (`orden.py`).
- Lo mismo con para qué sirve el premio («para trabajar»), según lo que se dice en el video (`escucha/temas.py`). Cuenta
  solo si la persona alcanzó a oírlo, y solo con `soc_feed_temas_y_estrenos` encendido: apagado, ni se aprende.
- «No me interesa» por el precio o por ser combo no baja la categoría: baja las rifas con el boleto igual o más caro
  que lo que descartó, o los combos (`Gusto.precio_desde` y `Gusto.sin_combos`). Es lo que dijo, no cuánto gasta.
- Con «Aprender de lo que hago» apagado no se guarda nada nuevo ni se usa lo aprendido: queda para si vuelve.
- «Borrar lo aprendido» quita las señales y las propuestas; lo elegido se queda.
- Si vio 3 videos distintos de algo que no ha elegido, se le pregunta si quiere ver más: una propuesta al día. Con «Sí»
  queda elegido; con «No» no se le baja nada y no se le vuelve a preguntar en 90 días.
"""

import base64
import math
import uuid
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

import numpy as np
from sqlalchemy import and_, case, delete, func, literal, not_, or_, select, union, union_all, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import CategoriaPremio
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import EstadoRifa, PremioRifa, Rifa
from app.modulos.social_contenido import comun
from app.modulos.social_contenido.escucha import temas
from app.modulos.social_contenido.modelos import (
    Descarte,
    EstadoReconocimiento,
    GustoPersona,
    ListaDescubrir,
    PersonaPruebaOrden,
    Pregunta,
    PremioDetalle,
    PropuestaGusto,
    PruebaOrden,
    PulsoRifa,
    SenalGusto,
    TipoSenal,
    Video,
    VideoContenido,
    VideoPremio,
    Vista,
)
from app.modulos.social_contenido.vision import catalogo as vision
from app.modulos.social_contenido.vision import copias, modelo

DIAS_SENAL = 90
MEDIA_VIDA_DIAS = 22.5
ESCALA = 8.0  # los puntos de una categoría elegida; con ellos el gusto queda en 63 %
FUERZA = {
    TipoSenal.GUARDADO: 4.0,
    TipoSenal.COMPARTIDO: 4.0,
    TipoSenal.PREGUNTA: 4.0,
    TipoSenal.COMPRA: 5.0,
    TipoSenal.RESERVA: 2.5,
    TipoSenal.RIFA: 1.5,
    TipoSenal.DESCARTE: -6.0,
}
VISTA_COMPLETA, VISTA_PARCIAL, VISTA_RAPIDA = 3.0, 1.0, -1.0
SEGUNDOS_RAPIDO = 3
TOPE_RAPIDO = 4.0  # lo más que restan juntos los videos que pasó rápido, por categoría
AJUSTES = {"mas": "Mostrarme más", "normal": "Así está bien", "menos": "Mostrarme menos", "nunca": "No mostrarme"}
HORAS_LISTA = 6
MINUTOS_PULSO = 15

_FEMENINAS = {"motos", "bicicletas-y-deporte", "herramientas"}
_FRASES = {
    "vivienda": "Porque te gusta la vivienda",
    "bicicletas-y-deporte": "Porque te gustan las bicicletas y el deporte",
    "computadores-y-tecnologia": "Porque te gustan los computadores y la tecnología",
    "hogar-y-muebles": "Porque te gustan las cosas para el hogar",
}


# Así se completa «Has visto …, ¿quieres ver más?» y «Te mostraremos más …».
VARIOS = {
    "motos": ("varias motos", "motos"),
    "carros": ("varios carros", "carros"),
    "celulares": ("varios celulares", "celulares"),
    "computadores-y-tecnologia": ("varios videos de tecnología", "tecnología"),
    "electrodomesticos": ("varios electrodomésticos", "electrodomésticos"),
    "hogar-y-muebles": ("varias cosas para el hogar", "cosas para el hogar"),
    "bicicletas-y-deporte": ("varios videos de bicicletas y deporte", "bicicletas y deporte"),
    "instrumentos-musicales": ("varios instrumentos musicales", "instrumentos musicales"),
    "videojuegos": ("varios videojuegos", "videojuegos"),
    "herramientas": ("varias herramientas", "herramientas"),
    "viajes": ("varios viajes", "viajes"),
    "vivienda": ("varias viviendas", "viviendas"),
}
DISTINTOS = 3  # videos o rifas diferentes para decir que le gusta un producto, una marca o un tipo de video
PROPONER_CON = 3  # videos distintos…
PROPONER_DIAS = 14  # …en estos días
CALLAR_DIAS = {"no": 90, "si": 90, "ignorada": 14, None: 14}


def frase(codigo: str, nombre: str) -> str:
    articulo = "las" if codigo in _FEMENINAS else "los"
    return _FRASES.get(codigo, f"Porque te gustan {articulo} {nombre.lower()}")


@dataclass
class Gusto:
    """Lo que se usa para ordenar: de 0 a 1 por categoría."""

    pesos: dict[str, float] = field(default_factory=dict)
    detalle: dict[str, dict[str, float]] = field(default_factory=dict)  # de −0,5 a 1; las claves, en `GustoPersona`
    parecido: dict[str, np.ndarray] = field(default_factory=dict)  # por categoría, cómo se ve lo que le gusta
    nunca: set[str] = field(default_factory=set)
    menos: set[str] = field(default_factory=set)
    aprende: bool = True
    cierran_pronto: bool = True
    nuevas: bool = True
    distinto: bool = True
    precio_desde: int | None = None  # dijo que un boleto de este precio es caro
    sin_combos: bool = False
    aprendido_en: datetime | None = None  # la última vez que cambió por lo que hizo; None si no aprendemos de ella

    @property
    def conocido(self) -> bool:
        return any(p >= 0.25 for p in self.pesos.values())


def elegidas(db: Session, intereses: list[str] | None) -> set[str]:
    """Códigos de categoría de lo que eligió (puede haber elegido un grupo entero)."""
    claves = {str(i).strip().lower() for i in intereses or []}
    if not claves:
        return set()
    return {
        c.codigo
        for c in catalogo.categorias(db, solo_usables=False)
        if claves & {c.codigo, c.grupo, c.nombre.lower(), c.grupo_nombre.lower()}
    }


def _peso(puntos: float, elegida: bool, ajuste: str | None) -> float:
    puntos += ESCALA if elegida else 0.0
    if ajuste == "mas":
        puntos = max(puntos, ESCALA) * 1.5
    elif ajuste == "menos":
        puntos *= 0.35
    elif ajuste == "nunca":
        return 0.0
    return round(1 - math.exp(-puntos / ESCALA), 4) if puntos > 0 else 0.0


def armar(aprendido: dict[str, float], de_elegidas: set[str], ajustes: dict[str, str]) -> dict[str, float]:
    todas = set(aprendido) | de_elegidas | set(ajustes)
    pesos = {c: _peso(aprendido.get(c, 0.0), c in de_elegidas, ajustes.get(c)) for c in todas}
    return {c: p for c, p in pesos.items() if p > 0}


def fila_de(db: Session, usuario_id: uuid.UUID, crear: bool = False) -> GustoPersona:
    """La fila de la persona, bloqueada si se va a cambiar. Sin guardar si no existe y no se pide crearla."""
    if crear:
        db.execute(insert(GustoPersona).values(usuario_id=usuario_id).on_conflict_do_nothing())
        fila = db.get(GustoPersona, usuario_id, with_for_update=True, populate_existing=True)
        assert fila is not None
        return fila
    return db.get(GustoPersona, usuario_id) or GustoPersona(
        usuario_id=usuario_id,
        aprender=True,
        cierran_pronto=True,
        nuevas=True,
        distinto=True,
        ajustes={},
        aprendido={},
        detalle={},
        detalle_fuera=[],
        parecido={},
        pendiente=False,
    )


def recalcular(db: Session, fila: GustoPersona, hasta: datetime | None = None) -> None:
    """`hasta`: con lo que había hecho hasta ese momento, y como contaba entonces."""
    ahora = hasta or reloj.ahora()
    dias = func.extract("epoch", literal(ahora) - SenalGusto.en) / 86400
    puntos = SenalGusto.fuerza * func.power(0.5, dias / MEDIA_VIDA_DIAS)
    rapida = and_(SenalGusto.tipo == str(TipoSenal.VISTA), SenalGusto.fuerza < 0)
    filas = db.execute(
        select(
            SenalGusto.categoria,
            func.coalesce(func.sum(puntos).filter(not_(rapida)), 0)
            + func.greatest(func.coalesce(func.sum(puntos).filter(rapida), 0), -TOPE_RAPIDO),
        )
        .where(*_suyas(fila, ahora, hasta))
        .group_by(SenalGusto.categoria)
    )
    fila.aprendido = {c: round(float(p), 3) for c, p in filas}
    fila.detalle = _detalle(db, fila, ahora, hasta)
    fila.parecido = _parecido(db, fila, ahora, hasta)
    fila.calculado_en = ahora
    fila.pendiente = False


def _suyas(fila: GustoPersona, ahora: datetime, hasta: datetime | None) -> list[Any]:
    suyas = [SenalGusto.usuario_id == fila.usuario_id, SenalGusto.en >= ahora - timedelta(days=DIAS_SENAL)]
    return suyas if hasta is None else [*suyas, SenalGusto.en < hasta]


def _detalle(
    db: Session, fila: GustoPersona, ahora: datetime, hasta: datetime | None = None
) -> dict[str, dict[str, float]]:
    """Qué productos, marcas, tipos de video y temas le gustan, sacado de las mismas señales. Solo desde `DISTINTOS`
    videos o rifas diferentes: con menos, sería adivinar."""
    dias = func.extract("epoch", literal(ahora) - SenalGusto.en) / 86400
    suyas = (
        select(
            SenalGusto.objeto_id,
            SenalGusto.categoria,
            func.coalesce(Video.rifa_id, SenalGusto.objeto_id).label("rifa_id"),
            Video.id.label("video_id"),
            (SenalGusto.fuerza * func.power(0.5, dias / MEDIA_VIDA_DIAS)).label("puntos"),
        )
        .outerjoin(Video, Video.id == SenalGusto.objeto_id)
        .where(*_suyas(fila, ahora, hasta))
        .cte("suyas")
    )
    categoria = func.lower(PremioRifa.categoria)
    de_premio = [
        select(literal(tipo).label("tipo"), columna.label("codigo"), suyas.c.objeto_id, suyas.c.puntos)
        .select_from(suyas)
        .join(PremioRifa, PremioRifa.rifa_id == suyas.c.rifa_id)
        .join(
            CategoriaPremio, or_(func.lower(CategoriaPremio.nombre) == categoria, CategoriaPremio.codigo == categoria)
        )
        .join(PremioDetalle, PremioDetalle.premio_id == PremioRifa.id)
        .where(CategoriaPremio.codigo == suyas.c.categoria, columna.is_not(None))
        for tipo, columna in (("producto", PremioDetalle.producto), ("marca", PremioDetalle.marca))
    ]
    # Un combo deja una señal por categoría: el tipo de video se cuenta una sola vez.
    de_video = (
        select(literal("formato"), VideoContenido.formato, suyas.c.objeto_id, func.max(suyas.c.puntos).label("puntos"))
        .select_from(suyas)
        .join(VideoContenido, VideoContenido.video_id == suyas.c.video_id)
        .where(VideoContenido.formato.is_not(None), VideoContenido.formato != "otro")
        .group_by(VideoContenido.formato, suyas.c.objeto_id)
    )
    todo = union_all(*de_premio, de_video).subquery()
    filas = [
        tuple(f)
        for f in db.execute(
            select(todo.c.tipo, todo.c.codigo, func.sum(todo.c.puntos))
            .group_by(todo.c.tipo, todo.c.codigo)
            .having(func.count(todo.c.objeto_id.distinct()) >= DISTINTOS)
        )
    ]
    if comun.temas_y_estrenos(db):
        # Lo que se dice: solo los videos donde la persona alcanzó a oírlo.
        oidos: dict[str, list[float]] = {}
        for de_que, vio, puntos in db.execute(
            select(VideoContenido.temas, Vista.segundos, func.max(suyas.c.puntos))
            .select_from(suyas)
            .join(VideoContenido, VideoContenido.video_id == suyas.c.video_id)
            .join(Vista, and_(Vista.video_id == suyas.c.video_id, Vista.usuario_id == fila.usuario_id))
            .where(VideoContenido.temas != {})
            .group_by(suyas.c.video_id, VideoContenido.temas, Vista.segundos)
        ):
            for codigo, empieza in de_que.items():
                if vio >= empieza and codigo in temas.TEMAS:
                    oidos.setdefault(codigo, []).append(float(puntos))
        filas += [("tema", c, sum(p)) for c, p in oidos.items() if len(p) >= DISTINTOS]
    salida: dict[str, dict[str, float]] = {}
    for tipo, codigo, puntos in filas:
        if f"{tipo}:{codigo}" not in fila.detalle_fuera:
            p = float(puntos)
            peso = 1 - math.exp(-p / ESCALA) if p > 0 else max(-0.5, p / ESCALA)
            salida.setdefault(tipo, {})[codigo] = round(peso, 4)
    return salida


def _parecido(db: Session, fila: GustoPersona, ahora: datetime, hasta: datetime | None = None) -> dict[str, str]:
    """Por categoría, el promedio de los videos de las rifas que le gustaron. Los combos no cuentan: no se sabe cuál de
    los premios le gustó."""
    dias = func.extract("epoch", literal(ahora) - SenalGusto.en) / 86400
    rifa_id = func.coalesce(Video.rifa_id, SenalGusto.objeto_id)
    un_premio = select(PremioRifa.rifa_id).group_by(PremioRifa.rifa_id).having(func.count() == 1)
    puntos: dict[str, dict[uuid.UUID, float]] = {}
    for categoria, rifa, suma in db.execute(
        select(SenalGusto.categoria, rifa_id, func.sum(SenalGusto.fuerza * func.power(0.5, dias / MEDIA_VIDA_DIAS)))
        .outerjoin(Video, Video.id == SenalGusto.objeto_id)
        .where(*_suyas(fila, ahora, hasta), rifa_id.in_(un_premio))
        .group_by(SenalGusto.categoria, rifa_id)
    ):
        if suma > 0:
            puntos.setdefault(categoria, {})[rifa] = float(suma)
    puntos = {c: r for c, r in puntos.items() if len(r) >= DISTINTOS}
    if not puntos:
        return {}
    videos: dict[uuid.UUID, list[bytes]] = {}
    for rifa, vector in db.execute(
        select(Video.rifa_id, VideoContenido.vector)
        .join(VideoContenido, VideoContenido.video_id == Video.id)
        .where(Video.rifa_id.in_({r for suyas in puntos.values() for r in suyas}), VideoContenido.vector.is_not(None))
    ):
        videos.setdefault(rifa, []).append(vector)
    salida = {}
    for categoria, suyas in puntos.items():
        vistas = [
            (p, copias.abrir(b"".join(videos[r]), modelo.LARGO).mean(axis=0)) for r, p in suyas.items() if r in videos
        ]
        if len(vistas) >= DISTINTOS:
            promedio = np.sum([p * v for p, v in vistas], axis=0)
            salida[categoria] = base64.b64encode(copias.empacar(promedio)).decode()
    return salida


def _descartes(db: Session, usuario_id: uuid.UUID, hasta: datetime | None = None) -> tuple[int | None, bool]:
    """Desde qué precio dijo que el boleto es caro, y si dijo que no le interesan los combos."""
    precio, combo = db.execute(
        select(
            func.min(Rifa.precio_boleto).filter(Descarte.motivo == "precio"),
            func.count().filter(Descarte.motivo == "combo"),
        )
        .select_from(Descarte)
        .join(Video, Video.id == Descarte.video_id)
        .join(Rifa, Rifa.id == Video.rifa_id)
        .where(
            Descarte.usuario_id == usuario_id,
            Descarte.motivo.is_not(None),
            Descarte.creado_en >= (hasta or reloj.ahora()) - timedelta(days=DIAS_SENAL),
            *([Descarte.creado_en < hasta] if hasta else []),
        )
    ).one()
    return precio, combo > 0


def de(db: Session, usuario: Usuario | None) -> Gusto:
    """El gusto al día. Recalcula si hubo algo nuevo; quien llama hace commit."""
    if usuario is None:
        return Gusto()
    fila = fila_de(db, usuario.id)
    if fila.pendiente and fila.aprender:
        fila = fila_de(db, usuario.id, crear=True)
        recalcular(db, fila)
    return _gusto(db, usuario, fila)


def de_entonces(db: Session, usuario: Usuario, hasta: datetime) -> Gusto:
    """El gusto con lo que había hecho hasta ese momento, sin guardar nada: con él se examina el orden de hoy. Lo que
    eligió o apagó va como está ahora: no queda guardado desde cuándo."""
    suya = fila_de(db, usuario.id)
    campos = ("usuario_id", "aprender", "cierran_pronto", "nuevas", "distinto", "ajustes", "detalle_fuera")
    fila = GustoPersona(**{c: getattr(suya, c) for c in campos}, aprendido={}, detalle={}, parecido={})
    if fila.aprender:
        recalcular(db, fila, hasta)
    return _gusto(db, usuario, fila, hasta)


def _sin_lo_apagado(db: Session, detalle: dict[str, dict[str, float]]) -> dict[str, dict[str, float]]:
    return detalle if comun.temas_y_estrenos(db) else {t: d for t, d in detalle.items() if t != "tema"}


def _gusto(db: Session, usuario: Usuario, fila: GustoPersona, hasta: datetime | None = None) -> Gusto:
    precio_desde, sin_combos = _descartes(db, usuario.id, hasta) if fila.aprender else (None, False)
    return Gusto(
        pesos=armar(fila.aprendido if fila.aprender else {}, elegidas(db, usuario.intereses), fila.ajustes),
        detalle=_sin_lo_apagado(db, fila.detalle) if fila.aprender else {},
        parecido={c: copias.abrir(base64.b64decode(v), modelo.LARGO)[0] for c, v in fila.parecido.items()}
        if fila.aprender
        else {},
        nunca={c for c, a in fila.ajustes.items() if a == "nunca"},
        menos={c for c, a in fila.ajustes.items() if a == "menos"},
        aprende=fila.aprender,
        cierran_pronto=fila.cierran_pronto,
        nuevas=fila.nuevas,
        distinto=fila.distinto,
        precio_desde=precio_desde,
        sin_combos=sin_combos,
        aprendido_en=fila.calculado_en if fila.aprender else None,
    )


# ---- Señales ---------------------------------------------------------------------------------------------------


def _anotar(
    db: Session, usuario_id: uuid.UUID, tipo: TipoSenal, objeto_id: uuid.UUID, por_categoria: dict[str, float]
) -> None:
    """Sin commit. Repetir la misma señal solo cambia algo si ahora vio más."""
    if not por_categoria or not fila_de(db, usuario_id).aprender:
        return
    ahora = reloj.ahora()
    q = insert(SenalGusto).values(
        [
            {
                "usuario_id": usuario_id,
                "tipo": str(tipo),
                "objeto_id": objeto_id,
                "categoria": c,
                "fuerza": f,
                "en": ahora,
            }
            for c, f in sorted(por_categoria.items())
        ]
    )
    q = q.on_conflict_do_update(
        index_elements=["usuario_id", "tipo", "objeto_id", "categoria"],
        set_={"fuerza": q.excluded.fuerza},
        where=SenalGusto.fuerza < q.excluded.fuerza,
    )
    if db.execute(q.returning(SenalGusto.categoria)).first() is None:
        return
    db.execute(
        insert(GustoPersona)
        .values(usuario_id=usuario_id, pendiente=True)
        .on_conflict_do_update(index_elements=["usuario_id"], set_={"pendiente": True})
    )


def _categorias(db: Session, rifa_id: uuid.UUID) -> dict[uuid.UUID, str]:
    codigos = premios.codigos_categoria(db)
    filas = db.execute(select(PremioRifa.id, PremioRifa.categoria).where(PremioRifa.rifa_id == rifa_id))
    return {i: codigos[c.lower()] for i, c in filas if c and c.lower() in codigos}


def es_rapida(video: Video, segundos: int, salida: str | None) -> bool:
    """Pasó al siguiente enseguida. Si no sabemos cómo salió (una app vieja), no es rechazo."""
    return salida == "deslizo" and segundos < SEGUNDOS_RAPIDO and segundos < video.duracion_segundos * 0.4


def partes(db: Session, videos: Iterable[uuid.UUID]) -> dict[uuid.UUID, dict[uuid.UUID, tuple[int, int]]]:
    """De cada video, desde y hasta qué segundo sale cada premio. Solo lo que se sabe: lo que falta por confirmar no."""
    salida: dict[uuid.UUID, dict[uuid.UUID, tuple[int, int]]] = {}
    for p in db.scalars(select(VideoPremio).where(VideoPremio.video_id.in_(set(videos)))):
        if p.desde is not None and p.hasta is not None and p.estado != EstadoReconocimiento.POR_CONFIRMAR:
            salida.setdefault(p.video_id, {})[p.premio_id] = (p.desde, p.hasta)
    return salida


def al_ver(
    db: Session,
    usuario_id: uuid.UUID,
    video: Video,
    segundos: int,
    rapida: bool = False,
    premio_id: uuid.UUID | None = None,
) -> None:
    """De un combo cuenta solo la parte de cada premio que la persona vio, o el que estaba saliendo cuando lo pasó.
    `premio_id`: saltó a ese premio, así que los de antes no los vio."""
    salen = partes(db, [video.id]).get(video.id, {})
    fuerzas: dict[str, float] = {}
    suyas = _categorias(db, video.rifa_id)
    if premio_id in suyas:
        suyas = {premio_id: suyas[premio_id]}
    if rapida:
        saliendo = {suyas[i] for i, (desde, hasta) in salen.items() if i in suyas and desde <= segundos < hasta}
        cuales = saliendo or set(suyas.values())
        fuerzas = {c: VISTA_RAPIDA / len(cuales) for c in cuales}
        suyas = {}
    for suyo, categoria in suyas.items():
        desde, hasta = salen.get(suyo) or (0, video.duracion_segundos)
        parte = (min(segundos, hasta) - desde) / max(hasta - desde, 1)
        fuerza = VISTA_COMPLETA if parte >= 0.9 else VISTA_PARCIAL if parte >= 0.4 else 0.0
        if fuerza:
            fuerzas[categoria] = max(fuerza, fuerzas.get(categoria, 0.0))
    _anotar(db, usuario_id, TipoSenal.VISTA, video.id, fuerzas)


def al_hacer(
    db: Session,
    usuario_id: uuid.UUID,
    tipo: TipoSenal,
    objeto_id: uuid.UUID,
    rifa_id: uuid.UUID,
    premio_id: uuid.UUID | None = None,
) -> None:
    """Guardar, compartir, preguntar, comprar o descartar. Con `premio_id`, solo cuenta para ese premio del combo."""
    por_premio = _categorias(db, rifa_id)
    quedan = [c for i, c in por_premio.items() if premio_id is None or i == premio_id]
    # Descartar un combo entero baja un poco cada categoría, no todas como si fueran una rifa aparte.
    fuerza = FUERZA[tipo] / (len(set(quedan)) if tipo == TipoSenal.DESCARTE and quedan else 1)
    _anotar(db, usuario_id, tipo, objeto_id, {c: fuerza for c in quedan})


def quitar(db: Session, usuario_id: uuid.UUID, tipo: TipoSenal, objeto_id: uuid.UUID) -> None:
    """Quitó el guardado o deshizo «No me interesa»: deja de contar."""
    borradas = db.execute(
        delete(SenalGusto).where(
            SenalGusto.usuario_id == usuario_id, SenalGusto.tipo == str(tipo), SenalGusto.objeto_id == objeto_id
        )
    ).rowcount
    if borradas:
        fila_de(db, usuario_id, crear=True).pendiente = True


def al_preguntar(db: Session, datos: dict[str, Any]) -> None:
    rifa_id = uuid.UUID(str(datos["rifa_id"]))
    al_hacer(db, uuid.UUID(str(datos["autor_id"])), TipoSenal.PREGUNTA, rifa_id, rifa_id)


def al_pagar(db: Session, datos: dict[str, Any]) -> None:
    """Solo mira que compró en esa rifa: el valor y la cantidad de boletos no se leen."""
    if datos.get("tipo") != "compra_boletos" or datos.get("hacia") != "aprobado" or not datos.get("pagador_id"):
        return
    quien, rifa_id = uuid.UUID(str(datos["pagador_id"])), uuid.UUID(str(datos["rifa_id"]))
    al_hacer(db, quien, TipoSenal.COMPRA, rifa_id, rifa_id)
    quitar(db, quien, TipoSenal.RESERVA, rifa_id)


def al_reservar(db: Session, datos: dict[str, Any]) -> None:
    """Solo mira que apartó en esa rifa: cuáles números y cuántos no se leen."""
    rifa_id = uuid.UUID(str(datos["rifa_id"]))
    al_hacer(db, uuid.UUID(str(datos["usuario_id"])), TipoSenal.RESERVA, rifa_id, rifa_id)


def al_abrir_rifa(db: Session, datos: dict[str, Any]) -> None:
    quien, rifa_id = uuid.UUID(str(datos["usuario_id"])), uuid.UUID(str(datos["rifa_id"]))
    # Quien rifa abre la suya a cada rato: eso no dice qué le gusta.
    if db.scalar(select(Rifa.rifador_id).where(Rifa.id == rifa_id)) != quien:
        al_hacer(db, quien, TipoSenal.RIFA, rifa_id, rifa_id)


def al_eliminar_cuenta(db: Session, datos: dict[str, Any]) -> None:
    usuario_id = uuid.UUID(str(datos["usuario_id"]))
    for tabla in (SenalGusto, GustoPersona, ListaDescubrir, PropuestaGusto, PersonaPruebaOrden):
        db.execute(delete(tabla).where(tabla.usuario_id == usuario_id))
    _olvidar_motivos(db, usuario_id)


def _salir_de_la_prueba(db: Session, usuario_id: uuid.UUID) -> None:
    """De la de lo aprendido de todos: sin lo que vio, le sale el orden de siempre y ya no se puede contar."""
    de_lo_aprendido = select(PruebaOrden.id).where(PruebaOrden.red_id.is_not(None))
    db.execute(
        delete(PersonaPruebaOrden).where(
            PersonaPruebaOrden.usuario_id == usuario_id, PersonaPruebaOrden.prueba_id.in_(de_lo_aprendido)
        )
    )


def _olvidar_motivos(db: Session, usuario_id: uuid.UUID) -> None:
    """Los videos descartados siguen sin salir; se olvida por qué."""
    db.execute(update(Descarte).where(Descarte.usuario_id == usuario_id).values(motivo=None))


# ---- Propuestas ------------------------------------------------------------------------------------------------


def proponer(
    db: Session, usuario: Usuario, rifas: Iterable[uuid.UUID], condiciones: list[Any]
) -> dict[str, str] | None:
    """Si acaba de ver el tercero de un tema que no ha elegido, la pregunta. `rifas`: las de los videos que acaba de
    ver; `condiciones`: los videos que puede ver. Sin commit."""
    fila = fila_de(db, usuario.id)
    suyas = {c for r in set(rifas) for c in _categorias(db, r).values() if c in VARIOS and c not in fila.ajustes}
    if not fila.aprender or not suyas:
        return None
    ahora = reloj.ahora()
    ya = {p.categoria: p for p in db.scalars(select(PropuestaGusto).where(PropuestaGusto.usuario_id == usuario.id))}
    hoy = ahora.astimezone(reloj.ZONA_NEGOCIO).date()
    if any(p.propuesta_en.astimezone(reloj.ZONA_NEGOCIO).date() == hoy for p in ya.values()):
        return None
    for c, p in ya.items():
        if ahora - p.propuesta_en < timedelta(days=CALLAR_DIAS[p.respuesta]):
            suyas.discard(c)
    suyas -= elegidas(db, usuario.intereses)
    if not suyas:
        return None
    vistos = db.execute(
        select(SenalGusto.categoria, func.count())
        .where(
            SenalGusto.usuario_id == usuario.id,
            SenalGusto.tipo == str(TipoSenal.VISTA),
            SenalGusto.fuerza > 0,
            SenalGusto.categoria.in_(suyas),
            SenalGusto.en >= ahora - timedelta(days=PROPONER_DIAS),
        )
        .group_by(SenalGusto.categoria)
        .having(func.count() >= PROPONER_CON)
        .order_by(func.count().desc(), SenalGusto.categoria)
    ).all()
    vista = select(Vista.video_id).where(Vista.usuario_id == usuario.id)
    codigos = premios.codigos_categoria(db)
    for categoria, _ in vistos:
        nombres_ = [n for n, c in codigos.items() if c == categoria]
        queda = (
            select(Video.id)
            .join(Rifa, Rifa.id == Video.rifa_id)
            .join(PremioRifa, PremioRifa.rifa_id == Rifa.id)
            .where(*condiciones, Video.id.not_in(vista), func.lower(PremioRifa.categoria).in_(nombres_))
            .limit(1)
        )
        if db.scalar(queda) is None:
            continue
        nueva = {"propuesta_en": ahora, "respuesta": None, "respondida_en": None}
        db.execute(
            insert(PropuestaGusto)
            .values(usuario_id=usuario.id, categoria=categoria, **nueva)
            .on_conflict_do_update(index_elements=["usuario_id", "categoria"], set_=nueva)
        )
        return {
            "categoria": categoria,
            "nombre": nombres(db, [categoria])[categoria],
            "texto": f"Has visto {VARIOS[categoria][0]}, ¿quieres ver más?",
        }
    return None


def responder_propuesta(db: Session, usuario: Usuario, categoria: str, respuesta: str) -> dict[str, Any]:
    codigo = catalogo.categoria(db, categoria, para_crear=False).codigo
    fila = db.get(PropuestaGusto, (usuario.id, codigo), with_for_update=True)
    if fila is None:
        raise NoEncontrado("No tienes una propuesta de esa categoría.", "PROPUESTA_NO_ENCONTRADA")
    # Ya contestó: que la tarjeta se cierre después no cambia lo que dijo.
    if not (respuesta == "ignorada" and fila.respuesta):
        fila.respuesta, fila.respondida_en = respuesta, reloj.ahora()
    db.commit()
    if respuesta == "si":
        ajustar(db, usuario, codigo, None, True)
        mensaje = f"Listo. Te mostraremos más {VARIOS[codigo][1]}."
    else:
        mensaje = "Listo. Todo sigue como estaba."
    return {"categoria": codigo, "respuesta": respuesta, "mensaje": mensaje}


# ---- Trabajos --------------------------------------------------------------------------------------------------


def aprender(db: Session, maximo: int = 500) -> int:
    """De noche: borra lo de hace más de 90 días y pone al día los gustos, para que lo viejo vaya pesando menos.
    A toda hora limpia las listas que ya nadie está bajando."""
    ahora = reloj.ahora()
    db.execute(delete(ListaDescubrir).where(ListaDescubrir.creada_en < ahora - timedelta(hours=HORAS_LISTA)))
    n = 0
    if 2 <= ahora.astimezone(reloj.ZONA_NEGOCIO).hour < 5:
        db.execute(delete(SenalGusto).where(SenalGusto.en < ahora - timedelta(days=DIAS_SENAL)))
        filas = db.scalars(
            select(GustoPersona)
            .where(GustoPersona.aprender.is_(True), GustoPersona.calculado_en < ahora - timedelta(hours=20))
            .order_by(GustoPersona.calculado_en)
            .limit(maximo)
            .with_for_update(skip_locked=True)
        ).all()
        for fila in filas:
            recalcular(db, fila)
        n = len(filas)
    db.commit()
    return n


def tomar_pulso(db: Session) -> int:
    """Cuánta gente distinta compró o preguntó en cada rifa en venta en los últimos días. Una persona cuenta una vez,
    compre uno o cien boletos; quien rifa no cuenta en lo suyo."""
    ahora = reloj.ahora()
    ultimo = db.scalar(select(func.max(PulsoRifa.calculado_en)))
    if ultimo is not None and ahora - ultimo < timedelta(minutes=MINUTOS_PULSO):
        return 0
    desde = ahora - timedelta(days=int(comun.parametro(db, "soc_feed_interes_dias")))
    gente = union(
        select(Boleto.rifa_id, Boleto.titular_id.label("persona")).where(
            Boleto.emitido_en >= desde, Boleto.estado != EstadoBoleto.ANULADO
        ),
        select(Pregunta.rifa_id, Pregunta.autor_id).where(Pregunta.creada_en >= desde, Pregunta.oculta.is_(False)),
    ).subquery()
    filas = db.execute(
        select(gente.c.rifa_id, func.count())
        .join(Rifa, Rifa.id == gente.c.rifa_id)
        .where(Rifa.estado == EstadoRifa.EN_VENTA, gente.c.persona != Rifa.rifador_id)
        .group_by(gente.c.rifa_id)
    ).all()
    tope = math.log1p(max((n for _, n in filas), default=0))
    db.execute(delete(PulsoRifa))
    if filas:
        db.execute(
            insert(PulsoRifa),
            [
                {"rifa_id": i, "personas": n, "interes": round(math.log1p(n) / tope, 4), "calculado_en": ahora}
                for i, n in filas
            ],
        )
    db.commit()
    return len(filas)


# ---- «Lo que te gusta» -----------------------------------------------------------------------------------------

_NIVELES = ((0.75, "mucho", "Mucho"), (0.5, "bastante", "Bastante"), (0.25, "algo", "Algo"), (0.0, "poco", "Poco"))
_USAMOS = [
    "Los videos que ves, guardas o compartes, y los que pasas rápido",
    "Qué productos, marcas y tipos de video ves, y cómo se ven",
    "Lo que marcas con «No me interesa» y por qué",
    "Las rifas que abres y en las que preguntas, apartas números o participas",
    "Lo que eliges aquí",
    "Los rifadores que sigues",
    "Tu ciudad o departamento, para mostrarte lo que puedes comprar",
]
NO_USAMOS = [
    "Tus mensajes",
    "Cuánto gastas ni cuántos boletos compras",
    "Cómo pagas",
    "Tus documentos ni tu cara",
    "Tu ubicación exacta",
]


def usamos(db: Session) -> list[str]:
    lo_que_se_dice = "Para qué sirve el premio, según lo que se dice en los videos que ves"
    return [*_USAMOS[:2], lo_que_se_dice, *_USAMOS[2:]] if comun.temas_y_estrenos(db) else _USAMOS


def _contar(n: int, uno: str, varios: str) -> str:
    return uno if n == 1 else varios.format(n=n)


def _motivo(cuentas: dict[str, int], elegida: bool, ajuste: str | None) -> str:
    partes = []
    if n := cuentas.get("completa", 0):
        partes.append(_contar(n, "viste 1 video hasta el final", "viste {n} videos hasta el final"))
    if n := cuentas.get(TipoSenal.GUARDADO, 0):
        partes.append(_contar(n, "guardaste 1", "guardaste {n}"))
    if n := cuentas.get(TipoSenal.COMPARTIDO, 0):
        partes.append(_contar(n, "compartiste 1", "compartiste {n}"))
    if n := cuentas.get(TipoSenal.PREGUNTA, 0):
        partes.append(_contar(n, "preguntaste en 1 rifa", "preguntaste en {n} rifas"))
    if n := cuentas.get(TipoSenal.COMPRA, 0):
        partes.append(_contar(n, "participaste en 1 rifa", "participaste en {n} rifas"))
    if n := cuentas.get(TipoSenal.RESERVA, 0):
        partes.append(_contar(n, "apartaste números en 1 rifa", "apartaste números en {n} rifas"))
    if n := cuentas.get(TipoSenal.RIFA, 0):
        partes.append(_contar(n, "abriste 1 rifa", "abriste {n} rifas"))
    if partes:
        texto = premios.unir(partes)
        return texto[0].upper() + texto[1:]
    if elegida:
        return "Lo elegiste tú"
    if cuentas.get("rapida") and not cuentas.get("parcial"):
        return "Pasas rápido estos videos"
    if ajuste == "mas":
        return "Pediste ver más"
    if cuentas.get(TipoSenal.DESCARTE):
        return "Dijiste «No me interesa»"
    return "Viste algunos videos" if cuentas.get("parcial") else "Lo ajustaste tú"


def _positivos(fila: GustoPersona, tipo: str) -> list[str]:
    suyos = fila.detalle.get(tipo, {}) if fila.aprender else {}
    return sorted((c for c, p in suyos.items() if p > 0), key=lambda c: (-suyos[c], c))


def _detalles(fila: GustoPersona, categoria: str) -> list[dict[str, str]]:
    """Los productos y las marcas de esa categoría que se le han aprendido. Cada uno se puede quitar."""
    aceptados = {p.codigo for p in vision.productos_de(categoria, con_vecinos=True)}
    productos = [vision.PRODUCTO[c] for c in _positivos(fila, "producto") if c in aceptados]
    # Con unos audífonos puestos en Celulares, su marca también sale ahí para poder quitarla.
    suyas = {categoria, *(p.categoria for p in productos)}
    marcas = [vision.MARCA[c] for c in _positivos(fila, "marca") if c in vision.MARCA]
    return [{"tipo": "producto", "codigo": p.codigo, "nombre": p.nombre} for p in productos][:4] + [
        {"tipo": "marca", "codigo": m.codigo, "nombre": m.nombre} for m in marcas if suyas & set(m.categorias)
    ][:4]


def _contenidos(fila: GustoPersona) -> list[dict[str, str]]:
    return [
        {"tipo": "formato", "codigo": c, "nombre": vision.FORMATO[c].nombre}
        for c in _positivos(fila, "formato")
        if c in vision.FORMATO
    ]


def _temas(fila: GustoPersona) -> list[dict[str, str]]:
    return [
        {"tipo": "tema", "codigo": c, "nombre": temas.TEMAS[c]} for c in _positivos(fila, "tema") if c in temas.TEMAS
    ]


def cuantos_hasta_el_final(
    db: Session, usuario_id: uuid.UUID, categoria: str | None, tema: str | None
) -> dict[str, int]:
    """Lo que explica «Por qué te sale este video»: cuántos como este vio enteros. Con los códigos."""
    desde = reloj.ahora() - timedelta(days=DIAS_SENAL)
    salida: dict[str, int] = {}
    if categoria:
        salida["categoria"] = db.scalar(
            select(func.count()).where(
                SenalGusto.usuario_id == usuario_id,
                SenalGusto.tipo == str(TipoSenal.VISTA),
                SenalGusto.categoria == categoria,
                SenalGusto.fuerza >= VISTA_COMPLETA,
                SenalGusto.en >= desde,
            )
        )
    if tema:
        borrado = select(GustoPersona.borrado_en).where(GustoPersona.usuario_id == usuario_id).scalar_subquery()
        salida["tema"] = db.scalar(
            select(func.count())
            .select_from(Vista)
            .join(Video, Video.id == Vista.video_id)
            .join(VideoContenido, VideoContenido.video_id == Vista.video_id)
            .where(
                Vista.usuario_id == usuario_id,
                Vista.vista_en >= func.greatest(desde, func.coalesce(borrado, desde)),
                Vista.segundos >= Video.duracion_segundos * 0.9,
                VideoContenido.temas.has_key(tema),
            )
        )
    return salida


def quitar_detalle(db: Session, usuario: Usuario, tipo: str, codigo: str) -> dict[str, Any]:
    """La persona dijo que ese producto, marca, tipo de video o tema no: no se vuelve a aprender si no borra todo."""
    lista = {"producto": vision.PRODUCTO, "marca": vision.MARCA, "formato": vision.FORMATO, "tema": temas.TEMAS}[tipo]
    if codigo not in lista:
        raise NoEncontrado("No encontramos eso en lo que te gusta.", "DETALLE_NO_ENCONTRADO")
    fila = fila_de(db, usuario.id, crear=True)
    fila.detalle_fuera = sorted({*fila.detalle_fuera, f"{tipo}:{codigo}"})
    fila.detalle = {t: {c: p for c, p in d.items() if (t, c) != (tipo, codigo)} for t, d in fila.detalle.items()}
    db.commit()
    return ver(db, usuario)


def ver(db: Session, usuario: Usuario) -> dict[str, Any]:
    fila = fila_de(db, usuario.id)
    if fila.pendiente and fila.aprender:
        fila = fila_de(db, usuario.id, crear=True)
        recalcular(db, fila)
        db.commit()
    mias = elegidas(db, usuario.intereses)
    aprendido = fila.aprendido if fila.aprender else {}
    pesos = armar(aprendido, mias, fila.ajustes)
    cuentas: dict[str, dict[str, int]] = {}
    if fila.aprender:
        como = case(
            (SenalGusto.fuerza >= VISTA_COMPLETA, "completa"), (SenalGusto.fuerza > 0, "parcial"), else_="rapida"
        )
        for c, tipo, vista, n in db.execute(
            select(SenalGusto.categoria, SenalGusto.tipo, como, func.count())
            .where(
                SenalGusto.usuario_id == usuario.id,
                SenalGusto.en >= reloj.ahora() - timedelta(days=DIAS_SENAL),
            )
            .group_by(SenalGusto.categoria, SenalGusto.tipo, como)
        ):
            suyas = cuentas.setdefault(c, {})
            clave = vista if tipo == TipoSenal.VISTA else tipo
            suyas[clave] = suyas.get(clave, 0) + n
    catalogo_ = {c.codigo: c for c in catalogo.categorias(db, solo_usables=False)}
    items = []
    for codigo in set(pesos) | set(fila.ajustes) | mias:
        c = catalogo_.get(codigo)
        if c is None:
            continue
        ajuste = fila.ajustes.get(codigo)
        peso = pesos.get(codigo, 0.0)
        nivel, texto = next((n, t) for m, n, t in _NIVELES if peso >= m)
        if ajuste == "nunca":
            nivel, texto = "nunca", "No te mostramos"
        items.append(
            {
                "codigo": codigo,
                "nombre": c.nombre,
                "nivel": nivel,
                "nivel_texto": texto,
                "motivo": _motivo(cuentas.get(codigo, {}), codigo in mias, ajuste),
                "elegida": codigo in mias,
                "ajuste": ajuste or "normal",
                "detalles": _detalles(fila, codigo) if ajuste != "nunca" else [],
                "orden": (-peso, c.orden),
            }
        )
    items.sort(key=lambda x: x.pop("orden"))
    precio_desde, sin_combos = _descartes(db, usuario.id) if fila.aprender else (None, False)
    menos = []
    if precio_desde is not None:
        menos.append({"motivo": "precio", "texto": f"Rifas con boletos de {formato_pesos(precio_desde)} o más"})
    if sin_combos:
        menos.append({"motivo": "combo", "texto": "Rifas con varios premios"})
    mostradas = {x["codigo"] for x in items}
    return {
        "aprender": fila.aprender,
        "aprender_texto": "Aprendemos de lo que haces en Descubrir."
        if fila.aprender
        else "Solo usamos lo que elegiste, a quién sigues, tu ciudad y las fechas. Lo que habíamos aprendido queda "
        "guardado por si vuelves a encenderlo.",
        "categorias": items,
        "contenidos": _contenidos(fila),
        "temas": _temas(fila) if comun.temas_y_estrenos(db) else [],
        "agregar": [
            {"codigo": c.codigo, "nombre": c.nombre}
            for c in catalogo.categorias(db, solo_usables=True)
            if c.codigo not in mostradas
        ],
        "ajustes": [{"valor": v, "texto": t} for v, t in AJUSTES.items()],
        "mostrar": {
            "cierran_pronto": fila.cierran_pronto,
            "nuevas": fila.nuevas,
            "distinto": fila.distinto,
        },
        "usamos": usamos(db),
        "no_usamos": NO_USAMOS,
        "mostramos_menos": menos,
        "hay_aprendido": bool(cuentas) or bool(fila.aprendido) or bool(menos),
        "borrado_en": comun.en_bogota(fila.borrado_en),
        "vacio": None
        if items
        else {
            "titulo": "Empezamos de cero",
            "texto": "Elige lo que te gusta o mira videos en Descubrir. Con eso ordenamos lo que ves.",
        },
    }


def ajustar(db: Session, usuario: Usuario, categoria: str, ajuste: str | None, elegida: bool | None) -> dict[str, Any]:
    from app.modulos.acceso import cuenta

    codigo = catalogo.categoria(db, categoria, para_crear=False).codigo
    if ajuste is None and elegida is None:
        raise ErrorClover("SIN_CAMBIOS", "Elige qué quieres cambiar.", 422)
    if elegida is not None:
        mias = elegidas(db, usuario.intereses)
        nuevas = mias | {codigo} if elegida else mias - {codigo}
        if nuevas != mias:
            db.refresh(usuario, with_for_update=True)
            usuario.intereses = cuenta.normalizar_intereses(db, sorted(nuevas)) or None
    fila = fila_de(db, usuario.id, crear=True)
    ajustes = {c: a for c, a in fila.ajustes.items() if c != codigo or ajuste is None}
    if ajuste and ajuste != "normal":
        ajustes[codigo] = ajuste
    elif elegida:
        ajustes.pop(codigo, None)  # volvió a elegir algo que había pedido no ver
    fila.ajustes = ajustes
    db.commit()
    return ver(db, usuario)


def preferencias(db: Session, usuario: Usuario, cambios: dict[str, bool | None]) -> dict[str, Any]:
    fila = fila_de(db, usuario.id, crear=True)
    for campo, valor in cambios.items():
        if valor is not None:
            setattr(fila, campo, valor)
    if cambios.get("aprender"):
        fila.pendiente = True
    elif cambios.get("aprender") is False:
        _salir_de_la_prueba(db, usuario.id)
    db.commit()
    return ver(db, usuario)


def borrar(db: Session, usuario: Usuario) -> dict[str, Any]:
    fila = fila_de(db, usuario.id, crear=True)
    db.execute(delete(SenalGusto).where(SenalGusto.usuario_id == usuario.id))
    db.execute(delete(ListaDescubrir).where(ListaDescubrir.usuario_id == usuario.id))
    db.execute(delete(PropuestaGusto).where(PropuestaGusto.usuario_id == usuario.id))
    _olvidar_motivos(db, usuario.id)
    _salir_de_la_prueba(db, usuario.id)
    fila.aprendido, fila.detalle, fila.detalle_fuera, fila.parecido, fila.pendiente = {}, {}, [], {}, False
    fila.borrado_en = reloj.ahora()
    db.commit()
    return {**ver(db, usuario), "mensaje": "Listo. Borramos lo que habíamos aprendido. Lo que elegiste sigue igual."}


def nombres(db: Session, codigos: Iterable[str]) -> dict[str, str]:
    quiero = set(codigos)
    return {c.codigo: c.nombre for c in catalogo.categorias(db, solo_usables=False) if c.codigo in quiero}
