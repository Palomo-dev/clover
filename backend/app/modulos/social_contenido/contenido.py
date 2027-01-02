"""Qué producto, qué marca y qué tipo de contenido tiene cada video, qué dice y si muestra algo que no puede salir, con
los reconocedores propios de `vision/` y `escucha/`.

Son dos trabajos de fondo; abrir Descubrir nunca espera por ellos:

- `declarar_pendientes`: lee lo que el rifador escribió en cada premio. Vuelve a leer si el texto cambia.
- `reconocer_videos`: mira cada video. Primero los que esperan revisión. Los publicados que se miraron con una versión
  anterior del reconocedor siguen valiendo; se vuelven a mirar de noche, de a uno y solo si nada más espera.

Lo que dijo una persona no se toca; lo declarado manda sobre lo que se ve, y lo que se ve solo se usa desde
`soc_reconocer_minimo_pb`. Lo demás queda sugerido para que alguien lo confirme. No aprueba ni rechaza videos: lo que ve
se lo pasa al semáforo (`para_el_semaforo`).
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import timedelta
from functools import partial
from typing import Any, BinaryIO

import numpy as np
import structlog
from sqlalchemy import and_, func, literal, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.analisis import CLARO_PB, AnalisisEnCurso, AnalisisNoDisponible, AnalisisVideo, PremioVisto
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import Archivo
from app.modulos.catalogo.modelos import Loteria
from app.modulos.catalogo.servicio import parametro
from app.modulos.identidad import imagen
from app.modulos.identidad.imagen import Foto
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import EstadoPremio, EvidenciaRifa, PremioRifa, Rifa, TipoEvidencia
from app.modulos.social_contenido import comun, conversion, correcciones, cruce, tarjetas
from app.modulos.social_contenido.adaptador_video import PENDIENTE, servicio_video
from app.modulos.social_contenido.escucha import dicho, temas, voz
from app.modulos.social_contenido.modelos import (
    EstadoReconocimiento,
    EstadoVideo,
    Origen,
    PremioDetalle,
    Video,
    VideoContenido,
    VideoPremio,
)
from app.modulos.social_contenido.vision import (
    catalogo,
    copias,
    cuadros,
    cuidado,
    fotos_premio,
    modelo,
    qr,
    reconocer,
    texto,
)
from app.trabajos import sigue

log = structlog.get_logger("clover.contenido")
# Tres interruptores apagados de fábrica deciden si lo nuevo cuenta para dar por seguro un premio: el parecido con las
# fotos aprobadas, lo aprendido de las correcciones y buscar la foto más nítida. Apagados, solo cuenta lo que se ve en
# la foto entera de cada momento.
CON_FOTOS = "soc_revisor_usa_fotos_aprobadas"
NITIDA = "soc_revisor_foto_nitida"
SIRVE_DESDE = 5  # lo que vio esta versión todavía se entiende
NOCHE = range(1, 5)  # horas de Colombia en que se vuelven a mirar los publicados
INTENTOS = 3
ESPERA = timedelta(hours=1)
SUGERIR_PB = 5000  # con menos, ni siquiera vale la pena preguntarle a alguien
SIN_PROMESAS_PB = 9900  # lo que se leyó completo
COMPARAR, CERCANOS, ABRIR = 20_000, 50, 3  # videos de otros: de cuántos se mira el promedio, las fotos y el archivo
_E = EstadoReconocimiento


def _huella() -> Any:
    return func.md5(
        func.concat_ws(
            "|", PremioRifa.categoria, func.coalesce(PremioRifa.nombre, ""), func.coalesce(PremioRifa.descripcion, "")
        )
    )


def _declarar(db: Session, condicion: Any, maximo: int) -> int:
    """Sin commit."""
    filas = db.execute(
        select(PremioRifa.id, PremioRifa.categoria, PremioRifa.nombre, PremioRifa.descripcion, _huella())
        .outerjoin(PremioDetalle, PremioDetalle.premio_id == PremioRifa.id)
        .where(condicion, or_(PremioDetalle.premio_id.is_(None), PremioDetalle.huella != _huella()))
        .order_by(PremioRifa.id)
        .limit(maximo)
    ).all()
    codigos = premios.codigos_categoria(db)
    ahora = reloj.ahora()
    for ident, categoria, nombre, descripcion, huella in filas:
        producto, marca = texto.leer(codigos.get((categoria or "").lower()), nombre, descripcion)
        db.execute(
            insert(PremioDetalle)
            .values(premio_id=ident, huella=huella, actualizado_en=ahora)
            .on_conflict_do_nothing(index_elements=["premio_id"])
        )
        fila = db.get(PremioDetalle, ident, with_for_update=True, populate_existing=True)
        assert fila is not None
        fila.huella, fila.actualizado_en = huella, ahora
        # Cambió el texto: lo que se vio en los videos puede ser de otro premio y se vuelve a mirar.
        if fila.producto_origen != Origen.PERSONA:
            fila.producto, fila.producto_pb = producto, None
            fila.producto_origen = Origen.DECLARADO if producto else None
            fila.sugerido = None
        if fila.marca_origen != Origen.PERSONA:
            fila.marca, fila.marca_pb, fila.marca_origen = marca, None, Origen.DECLARADO if marca else None
    db.flush()
    return len(filas)


def declarar_pendientes(db: Session, maximo: int = 500) -> int:
    """Trabajo: los premios de las rifas que tienen algún video publicado."""
    con_video = select(Video.rifa_id).where(Video.estado == EstadoVideo.PUBLICADO)
    n = _declarar(db, PremioRifa.rifa_id.in_(con_video), maximo)
    db.commit()
    return n


def _abrir(db: Session, video: Video) -> BinaryIO:
    return servicio_video().abrir(db, video.archivo_ref)[1]


@dataclass(frozen=True)
class Mirado:
    visto: reconocer.Visto
    cuidado: cuidado.Cuidado
    segundos: tuple[int, ...]  # de cada foto que vio `cuidado`
    oido: voz.Oido | None  # None: trae sonido y no se pudo oír
    codigos: tuple[int, ...] = ()  # en qué segundos muestra un código QR que no es de Clover
    fotos: tuple[Foto, ...] = ()  # las del producto, y las mismas en números: para ver si es copiado
    e: np.ndarray | None = None
    segundos_e: tuple[float, ...] = ()  # de cada fila de `e`


def _mirar(flujo: BinaryIO, duracion: int, esperados: list[reconocer.Premio], nitida: bool = False) -> Mirado:
    with conversion.copiar(flujo) as ruta:
        fotos = cuadros.leer(ruta, cuadros.PARA_CUIDAR, nitida)
        e = modelo.convertir([c.foto for c in fotos])
        try:
            oido = voz.escuchar(ruta)
        except conversion.VideoNoSirve:
            oido = None
        # El producto se reconoce con las mismas fotos con que se midió; las demás buscan lo que no puede salir.
        suyas = _del_producto(fotos)
        dice = " ".join(p.texto for p in oido.palabras) if oido is not None and oido.habla else ""
        visto = reconocer.mirar(
            [fotos[i] for i in suyas], duracion, esperados, e[suyas], fotos, dice, e, partial(cuadros.en, ruta)
        )
        revisado = cuidado.mirar([c.foto for c in fotos], e, "cara_video")
        codigos = sorted({int(c.segundo) for c in fotos if qr.ajeno(c.foto)})
    segundos = tuple(int(c.segundo) for c in fotos)
    return Mirado(
        visto,
        revisado,
        segundos,
        oido,
        tuple(codigos),
        tuple(fotos[i].foto for i in suyas),
        e[suyas],
        tuple(fotos[i].segundo for i in suyas),
    )


def _del_producto(fotos: list[cuadros.Cuadro]) -> list[int]:
    return [i for i, c in enumerate(fotos) if c.lugar % 3 == 1] or list(range(len(fotos)))


def _fotos_aprobadas(db: Session, rifa_id: uuid.UUID) -> dict[str, list[Archivo]]:
    """Por premio, las primeras fotos que ya aprobó una persona. Sueltas de la sesión: se abren sin transacción."""
    lista = list(
        db.scalars(select(PremioRifa).where(PremioRifa.rifa_id == rifa_id, PremioRifa.estado == EstadoPremio.APROBADO))
    )
    evidencias = list(
        db.scalars(
            select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa_id, EvidenciaRifa.tipo == TipoEvidencia.FOTO)
        )
    )
    refs = {str(i): r[: fotos_premio.FOTOS] for i, r in premios.fotos_publicas(db, lista, evidencias).items() if r}
    todas = [r for suyas in refs.values() for r in suyas]
    de = {a.referencia: a for a in db.scalars(select(Archivo).where(Archivo.referencia.in_(todas)))} if todas else {}
    for a in de.values():
        db.expunge(a)
    return {i: [de[r] for r in suyas if r in de] for i, suyas in refs.items()}


def _comparar(
    mirado: Mirado, duracion: int, aprobadas: dict[str, list[Archivo]], esperados: list[reconocer.Premio]
) -> None:
    """Si el video muestra lo mismo que las fotos aprobadas. No le gana al reconocedor: si él ve otro producto, el
    parecido no cuenta."""
    if mirado.e is None:
        return
    numeros = {}
    for premio_id, suyas in aprobadas.items():
        abiertas = []
        for a in suyas:
            try:
                with archivos.abrir(a) as f:
                    abiertas.append(imagen.reducir(imagen.abrir(f.read(), ("JPEG", "PNG", "WEBP")), cuadros.LADO))
            except (ErrorClover, OSError):  # una foto que ya no abre no deja sin mirar el video
                continue
        if abiertas:
            numeros[premio_id] = modelo.convertir(abiertas)
    if not numeros:
        return
    mirado.visto.fotos = parecidas(mirado.e, mirado.segundos_e, duracion, numeros, esperados, mirado.visto.contrario)


def parecidas(
    e: np.ndarray,
    segundos: Sequence[float],
    duracion: int,
    aprobadas: dict[str, np.ndarray],
    esperados: list[reconocer.Premio],
    contrario: dict[str, reconocer.Hallazgo],
) -> dict[str, tuple[int, int, int]]:
    """Por premio, lo de `fotos_premio.comparar`, con seguridad cero si el reconocedor ve en el video un producto y en
    las fotos aprobadas otro. Anota en `contrario` el que ve."""
    categoria = {p.id: p.categoria for p in esperados}
    ve = modelo.productos(e)
    algo = {}
    for i, fotos in aprobadas.items():
        suyo, _ = reconocer.que_es(modelo.productos(fotos), categoria.get(i))
        sale, algo[i] = reconocer.que_es(ve, categoria.get(i))
        solo = bool(reconocer.columnas(categoria.get(i))) and list(categoria.values()).count(categoria.get(i)) == 1
        if not solo:  # en un combo, lo que más sale puede ser otro premio: solo las fotos que se parecen a este
            donde = fotos_premio.parecido(e, fotos) >= fotos_premio.SE_VE
            sale = reconocer.que_es(ve[donde], categoria.get(i))[0] if donde.any() else None
        if suyo is None or sale is None or suyo.codigo == sale.codigo:
            continue
        if min(suyo.seguridad_pb, sale.seguridad_pb) >= reconocer.CONTRADICE_PB:
            contrario.setdefault(i, sale)
    iguales = fotos_premio.comparar(e, np.array(segundos), duracion, aprobadas, algo)
    return {i: (d, h, 0 if i in contrario else pb) for i, (d, h, pb) in iguales.items()}


def _copiado_de(db: Session, video: Video, mirado: Mirado) -> str | None:
    """El código del video de OTRO rifador que ya mostraba lo mismo. Termina la transacción antes de abrir archivos."""
    if mirado.e is None:
        return None
    promedio = copias.abrir(copias.empacar(mirado.e.mean(axis=0)), modelo.LARGO)[0]
    antes = db.execute(
        select(VideoContenido.video_id, VideoContenido.vector)
        .join(Video, Video.id == VideoContenido.video_id)
        .where(
            VideoContenido.vector.is_not(None),
            Video.rifador_id != video.rifador_id,
            Video.recibido_en < video.recibido_en,
        )
        .order_by(Video.recibido_en.desc())
        .limit(COMPARAR)
    ).all()
    if not antes:
        return None
    parecidos = np.concatenate([copias.abrir(v, modelo.LARGO) for _, v in antes]) @ promedio
    cerca = [antes[i][0] for i in np.argsort(-parecidos)[:CERCANOS]]
    otros = db.execute(
        select(Video, VideoContenido.vector_cuadros)
        .join(VideoContenido, VideoContenido.video_id == Video.id)
        .where(Video.id.in_(cerca), VideoContenido.vector_cuadros.is_not(None))
    ).all()
    nitida = comun.parametro(db, NITIDA) is True
    dudosos = [(v, p) for v, c in otros if (p := copias.parejas(mirado.e, copias.abrir(c, modelo.LARGO)))]
    for otro, cuales in sorted(dudosos, key=lambda x: -len(x[1]))[:ABRIR]:
        codigo = otro.codigo
        try:
            with _abrir(db, otro) as flujo:
                db.commit()
                fotos = cuadros.sacar(flujo, cuadros.PARA_CUIDAR, nitida)
        except (ErrorClover, cuadros.VideoNoAbre, OSError):  # el otro ya no está o no abre: no hay con qué comparar
            db.rollback()
            continue
        suyas = [fotos[i].foto for i in _del_producto(fotos)]
        if copias.es_copia(mirado.fotos, suyas, [(i, j) for i, j in cuales if j < len(suyas)]):
            return codigo
    return None


def _por_mirar(db: Session, ya: set[uuid.UUID]) -> uuid.UUID | None:
    """El siguiente: lo que espera a una persona, lo publicado que nadie ha mirado y, de noche, lo de otra versión."""
    ahora = reloj.ahora()
    publicado = Video.estado == EstadoVideo.PUBLICADO
    viejo = and_(VideoContenido.version >= SIRVE_DESDE, VideoContenido.version < modelo.VERSION)
    de_noche = ahora.astimezone(reloj.ZONA_NEGOCIO).hour in NOCHE
    return db.scalar(
        select(Video.id)
        .outerjoin(VideoContenido, VideoContenido.video_id == Video.id)
        .where(
            Video.estado.in_((EstadoVideo.EN_REVISION, EstadoVideo.PUBLICADO)),
            func.coalesce(Video.fuente["conversion"].astext, "") != PENDIENTE,  # se mira el que se va a publicar
            Video.id.not_in(ya),
            or_(
                VideoContenido.video_id.is_(None),
                VideoContenido.version < SIRVE_DESDE,
                and_(viejo, or_(~publicado, literal(de_noche))),
                and_(
                    VideoContenido.estado == "fallo",
                    VideoContenido.intentos < INTENTOS,
                    VideoContenido.analizado_en < ahora - ESPERA,
                ),
            ),
        )
        .order_by(publicado, func.coalesce(viejo, False), Video.publicado_en.desc(), Video.recibido_en)
        .limit(1)
    )


def reconocer_videos(db: Session, maximo: int = 5) -> int:
    """Trabajo: cada video tarda alrededor de un minuto. Van de a pocos y sin tener nada bloqueado mientras se mira. Se
    escoge uno a la vez: el que llega mientras tanto pasa adelante de los publicados."""
    n = 0
    ya: set[uuid.UUID] = set()
    while len(ya) < maximo and sigue() and (ident := _por_mirar(db, ya)) is not None:
        ya.add(ident)
        ajuste, nitida = correcciones.listo(db), comun.parametro(db, NITIDA) is True
        video = db.get(Video, ident)
        if video is None:
            continue
        _declarar(db, PremioRifa.rifa_id == video.rifa_id, 10)
        esperados = _esperados(db, video.rifa_id)
        aprobadas = _fotos_aprobadas(db, video.rifa_id)
        duracion, codigo = video.duracion_segundos, video.codigo
        mirado, copia = None, None
        try:
            with _abrir(db, video) as flujo, modelo.con_ajuste(ajuste):
                db.commit()
                mirado = _mirar(flujo, duracion, esperados, nitida)
            _comparar(mirado, duracion, aprobadas, esperados)
            copia = _copiado_de(db, video, mirado)
        except (ErrorClover, cuadros.VideoNoAbre, conversion.VideoNoSirve, OSError) as e:
            db.rollback()
            log.warning("video_sin_reconocer", video=codigo, motivo=type(e).__name__)
        except Exception:  # un video raro no puede dejar sin mirar a los que siguen
            db.rollback()
            mirado = None
            log.exception("reconocer_fallido", video=codigo)
        _guardar(db, ident, mirado, copia)
        eventos.publicar(db, "video.reconocido", {"video_id": str(ident), "video_codigo": codigo})
        db.commit()
        n += mirado is not None
    return n


def _esperados(db: Session, rifa_id: uuid.UUID) -> list[reconocer.Premio]:
    codigos = premios.codigos_categoria(db)
    filas = db.execute(
        select(PremioRifa.id, PremioRifa.categoria, PremioDetalle.producto)
        .outerjoin(PremioDetalle, PremioDetalle.premio_id == PremioRifa.id)
        .where(PremioRifa.rifa_id == rifa_id)
        .order_by(PremioRifa.orden)
    )
    # Un televisor puesto en tecnología se mira como televisor, no contra los computadores.
    return [
        reconocer.Premio(
            str(i), catalogo.PRODUCTO[p].categoria if p in catalogo.PRODUCTO else codigos.get((c or "").lower()), p
        )
        for i, c, p in filas
    ]


def _de_que_habla(frases: list[tuple[int, str]]) -> list[list[Any]]:
    """Para qué dice que sirve el premio, con los segundos. Solo lo usa Descubrir."""
    return [[t.codigo, t.seguridad_pb, list(t.segundos)] for t in temas.de_frases(frases)]


def _guardar(db: Session, video_id: uuid.UUID, mirado: Mirado | None, copia: str | None = None) -> None:
    ahora = reloj.ahora()
    db.execute(
        insert(VideoContenido)
        .values(video_id=video_id, estado="fallo", version=modelo.VERSION, intentos=0)
        .on_conflict_do_nothing(index_elements=["video_id"])
    )
    fila = db.get(VideoContenido, video_id, with_for_update=True, populate_existing=True)
    video = db.get(Video, video_id)
    assert fila is not None and video is not None
    fila.intentos = 1 if fila.version < modelo.VERSION else fila.intentos + 1
    fila.version, fila.analizado_en = modelo.VERSION, ahora
    if mirado is None:
        # Si ya se había mirado y está publicado, lo de antes sigue valiendo.
        if video.estado != EstadoVideo.PUBLICADO or "hallados" not in (fila.visto or {}):
            fila.estado = "fallo"
        return
    visto, revisado, oido = mirado.visto, mirado.cuidado, mirado.oido
    palabras = oido.palabras if oido is not None and oido.habla else ()
    hallados = dicho.en_voz(palabras)
    letreros = dicho.letreros(visto.pantalla)
    lineas = dicho.renglones(palabras, hallados)
    frases = [(x["inicio"], "".join(t["texto"] for t in x["trozos"])) for x in lineas]
    minimo = int(comun.parametro(db, "soc_reconocer_minimo_pb"))
    fila.estado = "listo"
    de_que = _de_que_habla([*frases, *((x["inicio"], x["texto"]) for x in letreros)])
    fila.temas = {codigo: min(segundos, default=0) for codigo, _, segundos in de_que}
    fila.visto = {
        "cuadros": visto.cuadros,
        "formato": [visto.formato.codigo, visto.formato.seguridad_pb],
        "otros": [[h.codigo, h.seguridad_pb, list(h.segundos)] for h in visto.otros],
        "adultos_pb": revisado.solo_adultos_pb,
        "sano_pb": revisado.sin_violencia_pb,
        **{
            que: sorted({mirado.segundos[i] for i in donde})
            for que, donde in (("menor", revisado.menores), ("desnudo", revisado.desnudos), ("arma", revisado.armas))
        },
        "codigos": list(mirado.codigos),
        "copia": copia,
        "seguras": {i: _sin_dudas(visto, i, x[2]) for i, x in visto.partes.items()},
        "un_momento": sorted(visto.un_momento),
        "fotos": {i: list(x) for i, x in visto.fotos.items()},
        "contrario": {i: h.codigo for i, h in visto.contrario.items()},
        "voz": None if oido is None else {"habla": oido.habla, "claro_pb": oido.claro_pb},
        "temas": de_que,
        "hallados": [[h.tipo, h.frase, h.segundo] for h in hallados],
        "leidos": [[h.tipo, h.frase, x["inicio"]] for x in letreros for h in dicho.en_texto(x["texto"])],
    }
    if mirado.e is not None:
        fila.vector, fila.vector_cuadros = copias.empacar(mirado.e.mean(axis=0)), copias.empacar(mirado.e)
    video.analisis = {
        "transcripcion": " ".join(p.texto for p in palabras),
        "texto_en_pantalla": visto.letreros,
        "lineas": lineas,
        "letreros": letreros,
        "analizado_en": ahora.isoformat(),
    }
    if fila.formato_origen != Origen.PERSONA:
        seguro = visto.formato.seguridad_pb >= minimo
        fila.formato = visto.formato.codigo if seguro else None
        fila.formato_origen = Origen.RECONOCIDO if seguro else None
    con_fotos = comun.parametro(db, CON_FOTOS) is True
    for premio_id in db.scalars(select(PremioRifa.id).where(PremioRifa.rifa_id == video.rifa_id)).all():
        _anotar_premio(db, video, premio_id, visto, minimo, _segura(fila.visto, str(premio_id), con_fotos, 0))


def _sin_dudas(visto: reconocer.Visto, premio_id: str, seguridad: int) -> int:
    """Cero si se ve otro producto; con tope si el premio sale en un solo momento."""
    if premio_id in visto.contrario:
        return 0
    segura = visto.seguras.get(premio_id, seguridad)
    return min(segura, reconocer.UN_MOMENTO_PB) if premio_id in visto.un_momento else segura


def _segura(v: dict[str, Any], premio_id: str, con_fotos: bool, antes: int) -> int:
    """Con cuánto se puede dar por seguro el premio sin que lo mire nadie. `antes`: lo que dijo una versión anterior,
    que no lo separaba."""
    if "seguras" not in v:
        return antes
    parecido = v["fotos"].get(premio_id, (0, 0, 0))[2] if con_fotos else 0
    return max(v["seguras"].get(premio_id, 0), parecido)


def _anotar_premio(
    db: Session, video: Video, premio_id: uuid.UUID, visto: reconocer.Visto, minimo: int, segura: int
) -> None:
    detalle = db.get(PremioDetalle, premio_id, with_for_update=True, populate_existing=True)
    producto, marca = visto.productos.get(str(premio_id)), visto.marcas.get(str(premio_id))
    if detalle is not None:
        # Lo que solo se vio de cerca se sugiere, no se anota solo.
        libre = detalle.producto_origen in (None, Origen.RECONOCIDO) and str(premio_id) not in visto.de_cerca
        if producto is not None and libre and producto.seguridad_pb >= max(minimo, detalle.producto_pb or 0):
            detalle.producto, detalle.producto_pb = producto.codigo, producto.seguridad_pb
            detalle.producto_origen, detalle.sugerido = Origen.RECONOCIDO, None
        elif producto is not None and producto.codigo != detalle.producto:
            contradice = detalle.producto is not None
            if detalle.producto_origen != Origen.PERSONA and producto.seguridad_pb >= (
                minimo if contradice else SUGERIR_PB
            ):
                detalle.sugerido = {
                    "producto": producto.codigo,
                    "seguridad_pb": producto.seguridad_pb,
                    "contradice": contradice,
                    "video": video.codigo,
                }
        if (
            marca is not None
            and detalle.marca_origen in (None, Origen.RECONOCIDO)
            and marca.seguridad_pb >= max(minimo, detalle.marca_pb or 0)
        ):
            detalle.marca, detalle.marca_pb, detalle.marca_origen = marca.codigo, marca.seguridad_pb, Origen.RECONOCIDO
        detalle.actualizado_en = reloj.ahora()
    fila = db.get(VideoPremio, (video.id, premio_id), with_for_update=True)
    if fila is not None and fila.estado in (_E.CONFIRMADO, _E.NO_APARECE):
        return
    if fila is None:
        fila = VideoPremio(video_id=video.id, premio_id=premio_id)
        db.add(fila)
    partes, fotos = (x.get(str(premio_id)) for x in (visto.partes, visto.fotos))
    # Los segundos, de quien lo vio más claro. Cuánto se cree lo dice `_segura`.
    donde = fotos if partes is None or (fotos is not None and fotos[2] > partes[2]) else partes
    fila.desde, fila.hasta = donde[:2] if donde is not None else (None, None)
    fila.seguridad_pb = segura
    fila.estado = _E.RECONOCIDO if segura >= minimo else _E.POR_CONFIRMAR


def como_van(db: Session, video: Video) -> dict[uuid.UUID, VideoPremio]:
    """Lo guardado de cada premio, suelto de la sesión y con la seguridad de hoy: apagar o encender un interruptor vale
    también para lo que ya se miró. Lo que dijo una persona no cambia. Lo usan la ficha y el semáforo."""
    f = db.get(VideoContenido, video.id)
    con_fotos = comun.parametro(db, CON_FOTOS) is True
    minimo = comun.parametro(db, "soc_reconocer_minimo_pb")
    salida = {}
    for x in db.scalars(select(VideoPremio).where(VideoPremio.video_id == video.id)):
        seguridad, estado = x.seguridad_pb, x.estado
        if f is not None and "seguras" in (f.visto or {}) and estado not in (_E.CONFIRMADO, _E.NO_APARECE):
            seguridad = _segura(f.visto, str(x.premio_id), con_fotos, seguridad)
            estado = _E.RECONOCIDO if seguridad >= minimo else _E.POR_CONFIRMAR
        salida[x.premio_id] = VideoPremio(
            video_id=x.video_id,
            premio_id=x.premio_id,
            desde=x.desde,
            hasta=x.hasta,
            seguridad_pb=seguridad,
            estado=estado,
        )
    return salida


def para_el_semaforo(db: Session, video: Video) -> AnalisisVideo:
    """Lo que vio el reconocedor, con lo que no mide en None. `AnalisisEnCurso` si todavía no lo ha mirado. De uno ya
    publicado vale lo que vio la versión anterior."""
    f = db.get(VideoContenido, video.id)
    if f is None or f.version < (SIRVE_DESDE if video.estado == EstadoVideo.PUBLICADO else modelo.VERSION):
        raise AnalisisEnCurso(video.codigo)
    if f.estado != "listo":
        raise AnalisisNoDisponible(video.codigo)
    lista = db.scalars(select(PremioRifa.id).where(PremioRifa.rifa_id == video.rifa_id)).all()
    filas, con_fotos = como_van(db, video), comun.parametro(db, CON_FOTOS) is True
    vistos = tuple(
        PremioVisto(str(i), x.desde, x.hasta, x.seguridad_pb)
        for i in lista
        if (x := filas.get(i)) is not None and x.desde is not None and x.hasta is not None
    )
    detalles = de_premios(db, list(lista))
    raros = [catalogo.PRODUCTO[c].nombre for c in f.visto.get("contrario", {}).values() if c in catalogo.PRODUCTO]
    raros += [d["sugerido"]["producto_nombre"] for d in detalles.values() if d["sugerido"]]
    raros += [catalogo.PRODUCTO[c].nombre for c, *_ in f.visto.get("otros", []) if c in catalogo.PRODUCTO]
    con_ojos = {p.categoria for p in catalogo.visibles()}
    v, detalles = f.visto, _detalles(db, video, f.visto)
    minimo = comun.parametro(db, "soc_reconocer_minimo_pb")
    if lista and all(v.get("fotos", {}).get(str(i), (0, 0, 0))[2] >= minimo for i in lista):
        detalles["premio"] = "Se parece a sus fotos aprobadas."
    if v.get("un_momento"):
        detalles["premio"] = f"Solo se ve en un momento del video. {detalles.get('premio', '')}".strip()
    oyo = v.get("voz")
    habla = oyo is None or oyo["habla"]
    claro = oyo["claro_pb"] if oyo is not None else None
    sin_promesas = dicho.confianza(claro) if habla else SIN_PROMESAS_PB
    return AnalisisVideo(
        premios=vistos,
        voz_pb=claro,
        sin_promesas_pb=0 if "promesas_dichas" in detalles else sin_promesas,
        solo_adultos_pb=v.get("adultos_pb"),
        sin_violencia_pb=0 if any(h[0] == "odio" for h in (*v["hallados"], *v["leidos"])) else v.get("sano_pb"),
        habla=habla,
        detalles=detalles,
        transcripcion=(video.analisis or {}).get("transcripcion") or "",
        texto_en_pantalla=(video.analisis or {}).get("texto_en_pantalla") or "",
        se_ve=", ".join(dict.fromkeys(n[:1].lower() + n[1:] for n in raros)),
        # Lo que no está en el catálogo no se reconoce con los ojos, salvo por el parecido con sus fotos aprobadas.
        premios_medidos=all(
            p.categoria in con_ojos or (con_fotos and v.get("fotos", {}).get(p.id, (0, 0, 0))[2] > 0)
            for p in _esperados(db, video.rifa_id)
        ),
    )


def _en(segundos: Sequence[int]) -> str:
    """«en 0:03, 0:07 y 0:12»"""
    veces = [f"{s // 60}:{s % 60:02d}" for s in segundos[:4]]
    return "en " + (f"{', '.join(veces[:-1])} y {veces[-1]}" if len(veces) > 1 else veces[0])


def _distinto(db: Session, video: Video, rifa: Rifa) -> list[str]:
    """Lo que dice o muestra el video y no es lo de la rifa, tal como está hoy."""
    a = video.analisis or {}
    voces = [
        voz.Palabra(w, float(x["inicio"]), 1.0)
        for x in a.get("lineas") or []
        for w in "".join(t["texto"] for t in x["trozos"]).split()
    ]
    lista = premios.de_rifa(db, rifa.id)
    loterias = {c: n for c, n in db.execute(select(Loteria.codigo, Loteria.nombre))}
    de_la_rifa = cruce.DeLaRifa(
        nombres=tuple(p.nombre for p in lista if p.nombre),
        valores=tuple(v for v in (*(p.valor for p in lista), rifa.valor_premio) if v),
        precio=rifa.precio_boleto,
        fecha=f.date() if (f := reloj.en_zona(rifa.fecha_sorteo)) else None,
        loteria=loterias.get(rifa.loteria_codigo or ""),
        loterias=tuple(loterias.values()),
        moneda=rifa.moneda,
        subido=reloj.en_zona(video.recibido_en).date(),
        descripciones=tuple(x for x in (rifa.descripcion, *(p.descripcion for p in lista)) if x),
    )
    que = cruce.cruzar(voces, [(x["inicio"], x["texto"]) for x in a.get("letreros") or []], de_la_rifa)
    return [f"Dice «{x.dice}»{'' if x.segundo is None else f' {_en([x.segundo])}'} y la rifa es «{x.es}»." for x in que]


def _menor(claro: bool, cuando: str) -> str:
    if claro:
        return f"Parece que sale un menor de edad {cuando}."
    return f"No es claro que todos sean mayores de edad {cuando}. Míralo."


def _detalles(db: Session, video: Video, v: dict[str, Any]) -> dict[str, str]:
    """Lo que encontró, en palabras: para que quien revisa vaya directo a ese segundo."""
    rifa = db.get(Rifa, video.rifa_id)
    assert rifa is not None
    todos = [("Dice", *h) for h in v["hallados"]] + [("Muestra", *h) for h in v["leidos"]]
    muchos = any(tipo == "escasez" for _, tipo, *_ in todos) and tarjetas.quedan_muchos(db, rifa)[0]

    def frases(*tipos: str) -> list[str]:
        suyas = [(como, frase, s) for como, tipo, frase, s in todos if tipo in tipos]
        return [f"{como} «{frase}» {_en([s])}." for como, frase, s in suyas[:3]]

    claro = (v.get("sano_pb") or 0) <= CLARO_PB
    visto = [f"{n} {_en(v[k])}." for k, n in (("arma", "un arma"), ("desnudo", "un desnudo")) if v[k]]
    fuerte = [f"Parece que sale {x}" if claro else f"No es claro si sale {x} Míralo." for x in visto]
    codigo = [f"Muestra un código QR {_en(v['codigos'])}."] if v.get("codigos") else []
    salida = {
        "promesas_dichas": frases("promesa", *(["escasez"] if muchos else [])),
        "contacto_dicho": codigo + frases("contacto"),
        "distinto": _distinto(db, video, rifa),
        "copiado": [f"Se ve igual al video {v['copia']}, de otro rifador."] if v.get("copia") else [],
        "adultos": [_menor((v.get("adultos_pb") or 0) <= CLARO_PB, _en(v["menor"]))] if v["menor"] else [],
        "violencia": fuerte + frases("odio"),
    }
    return {k: " ".join(x) for k, x in salida.items() if x}


# ---- Panel -------------------------------------------------------------------------------------------------------


def de_premios(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
    """Por premio: producto, marca, de dónde salieron y lo que falta confirmar."""
    salida = {}
    for d in db.scalars(select(PremioDetalle).where(PremioDetalle.premio_id.in_(ids))):
        s = d.sugerido
        salida[d.premio_id] = {
            "producto": d.producto,
            "producto_nombre": catalogo.PRODUCTO[d.producto].nombre if d.producto in catalogo.PRODUCTO else None,
            "producto_origen": d.producto_origen,
            "producto_pb": d.producto_pb,
            "marca": d.marca,
            "marca_nombre": catalogo.MARCA[d.marca].nombre if d.marca in catalogo.MARCA else None,
            "marca_origen": d.marca_origen,
            "marca_pb": d.marca_pb,
            "sugerido": {
                "producto": s["producto"],
                "producto_nombre": catalogo.PRODUCTO[s["producto"]].nombre,
                "seguridad_pb": s["seguridad_pb"],
                "contradice": s["contradice"],
            }
            if s and s["producto"] in catalogo.PRODUCTO
            else None,
        }
    return salida


SIN_DETALLE: dict[str, Any] = {
    k: None
    for k in (
        *("producto", "producto_nombre", "producto_origen", "producto_pb"),
        *("marca", "marca_nombre", "marca_origen", "marca_pb", "sugerido"),
    )
}


def opciones(categoria: str | None) -> dict[str, list[dict[str, str]]]:
    return {
        "productos": [
            {"codigo": p.codigo, "nombre": p.nombre} for p in catalogo.productos_de(categoria, con_vecinos=True)
        ],
        "marcas": [
            {"codigo": m.codigo, "nombre": m.nombre}
            for m in sorted(catalogo.marcas_de(categoria), key=lambda m: m.nombre.lower())
        ],
    }


def lo_que_dice(db: Session, video: Video, rifa: Rifa) -> dict[str, Any]:
    """Lo que se oye y se lee, por segundos y con lo que hay que mirar marcado. Vacío si todavía no se ha analizado."""
    a = video.analisis or {}
    f = db.get(VideoContenido, video.id)
    lineas, letreros = a.get("lineas") or [], a.get("letreros") or []
    marcados = [t for x in lineas for t in x["trozos"]] + letreros
    if any(x["hallazgo"] == "escasez" for x in marcados) and not tarjetas.quedan_muchos(db, rifa)[0]:
        lineas = [
            {**x, "trozos": [{**t, "hallazgo": _si_no(t["hallazgo"], "escasez")} for t in x["trozos"]]} for x in lineas
        ]
        letreros = [{**x, "hallazgo": _si_no(x["hallazgo"], "escasez")} for x in letreros]
    oyo = ((f.visto if f else None) or {}).get("voz")
    minimo = parametro(db, "rev_videos_voz_pb", 8500)
    return {
        "voz": oyo and {**oyo, "se_entiende": not oyo["habla"] or oyo["claro_pb"] >= minimo},
        "transcripcion_lineas": lineas,
        "letreros": letreros,
    }


def _si_no(valor: str | None, cual: str) -> str | None:
    return None if valor == cual else valor


def del_video(db: Session, video: Video) -> dict[str, Any]:
    f = db.get(VideoContenido, video.id)
    visto = f.visto if f else {}
    parece, seguridad = visto.get("formato") or [None, None]
    return {
        "estado": f.estado if f else "sin_analizar",
        "formato": f.formato if f else None,
        "formato_nombre": catalogo.FORMATO[f.formato].nombre if f and f.formato in catalogo.FORMATO else None,
        "formato_origen": f.formato_origen if f else None,
        "formato_parece": parece if f and f.formato is None and parece != "otro" else None,
        "formato_pb": seguridad,
        "tambien_se_ve": [
            {"codigo": c, "nombre": catalogo.PRODUCTO[c].nombre, "seguridad_pb": pb, "segundos": s}
            for c, pb, s in visto.get("otros", [])
            if c in catalogo.PRODUCTO
        ],
        "formatos": [{"codigo": x.codigo, "nombre": x.nombre} for x in catalogo.FORMATOS],
        "analizado_en": comun.en_bogota(f.analizado_en) if f else None,
    }


def corregir(db: Session, actor: Usuario, video: Video, partes: list[dict[str, Any]], formato: str | None) -> list[str]:
    """Lo que dijo la persona del panel. `partes`: solo trae `producto` y `marca` si los mandó. Sin commit.
    Devuelve qué cambió, para la bitácora."""
    codigos = premios.codigos_categoria(db)
    cambios = []
    _declarar(db, PremioRifa.rifa_id == video.rifa_id, 10)
    for parte in partes:
        premio = db.get(PremioRifa, uuid.UUID(str(parte["premio_id"])))
        detalle = db.get(PremioDetalle, uuid.UUID(str(parte["premio_id"])), with_for_update=True)
        assert premio is not None and detalle is not None
        categoria = codigos.get((premio.categoria or "").lower())
        if "producto" in parte:
            p = parte["producto"]
            if p is not None and p not in {x.codigo for x in catalogo.productos_de(categoria, con_vecinos=True)}:
                raise ErrorClover("PRODUCTO_INVALIDO", "Ese producto no es de la categoría del premio.", 422)
            detalle.producto, detalle.producto_origen, detalle.producto_pb = p, Origen.PERSONA, None
            detalle.sugerido = None
            cambios.append(f"producto:{p}")
        if "marca" in parte:
            m = parte["marca"]
            if m is not None and m not in {x.codigo for x in catalogo.marcas_de(categoria)}:
                raise ErrorClover("MARCA_INVALIDA", "Esa marca no es de la categoría del premio.", 422)
            detalle.marca, detalle.marca_origen, detalle.marca_pb = m, Origen.PERSONA, None
            cambios.append(f"marca:{m}")
        detalle.revisado_por, detalle.actualizado_en = actor.id, reloj.ahora()
    if formato is not None:
        if formato not in catalogo.FORMATO:
            raise ErrorClover("TIPO_DE_VIDEO_INVALIDO", "Ese tipo de video no está en la lista.", 422)
        db.execute(
            insert(VideoContenido)
            .values(video_id=video.id, estado="listo", version=0, intentos=0)
            .on_conflict_do_nothing(index_elements=["video_id"])
        )
        fila = db.get(VideoContenido, video.id, with_for_update=True, populate_existing=True)
        assert fila is not None
        fila.formato, fila.formato_origen = formato, Origen.PERSONA
        cambios.append(f"formato:{formato}")
    db.flush()
    return cambios
