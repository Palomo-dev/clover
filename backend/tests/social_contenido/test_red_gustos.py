"""Aprender de todos qué pistas sirven, examinarse con lo que no estudió y no encenderse sola."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import numpy as np
import pytest
from sqlalchemy import delete, func, insert, select, update

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifas.modelos import PremioRifa
from app.modulos.social_contenido import gustos, orden, prueba_orden, red_gustos
from app.modulos.social_contenido.modelos import (
    GustoPersona,
    PersonaPruebaOrden,
    PremioDetalle,
    RedGustos,
    SenalGusto,
    VideoContenido,
    Vista,
)
from app.modulos.social_contenido.vision import copias, modelo
from tests.fabricas import crear_rifador, crear_usuario
from tests.social_contenido.ayudas import rifa_en_venta, video_directo

PESOS = {"gusto": 35, "cierra_pronto": 15, "interesa": 15, "nueva": 15, "siguiendo": 10, "variedad": 10}


CATEGORIAS = ("motos", "carros", "celulares", "viajes", "videojuegos", "herramientas")


def _mundo(db: Any, personas: int, semilla: int = 0, al_azar: bool = False) -> red_gustos.Datos:
    """Gente a la que le gusta una categoría y un tema, y lo de hoy no es lo de siempre. Va en la base, con las señales
    que deja cada vista: así el examen compara contra el orden de verdad."""
    r = np.random.default_rng(semilla)
    n = 120
    cat, tema = r.integers(6, size=n), r.integers(4, size=n)
    imagen = np.eye(6, modelo.LARGO)[cat]
    imagen[:, :6] += r.normal(0, 0.2, (n, 6))
    videos = _videos(db, [CATEGORIAS[c] for c in cat], [red_gustos.temas.CODIGOS[t] for t in tema])
    for v, e in zip(videos, imagen, strict=True):
        db.get(VideoContenido, v.id).vector = copias.empacar(e)
    filas = []
    for u in range(personas):
        gc, gt, vistos = r.normal(0, 1, 6), r.normal(0, 1.5, 4), r.permutation(n)
        for i, k in enumerate(vistos[:40]):
            z = gc[cat[k]] + gt[tema[k]] + r.normal(0, 0.7)
            parte = 1.0 if z > 0.6 else 0.5 if z > 0 else 0.0
            filas.append((u, k, i // 10 + i * 0.001, r.choice([0.0, 0.5, 1.0]) if al_azar else parte))
    gente = [Usuario(correo=f"mundo{u}@ejemplo.com") for u in range(personas)]
    db.add_all(gente)
    db.flush()
    vistas, senales = [], []
    for u, k, dia, parte in filas:
        suyo = {"usuario_id": gente[u].id}
        cuando = reloj.ahora() - timedelta(days=4 - dia)
        vistas.append(
            suyo | {"video_id": videos[k].id, "vista_en": cuando, "segundos": round(30 * parte), "rapida": parte == 0}
        )
        fuerza = {1.0: gustos.VISTA_COMPLETA, 0.5: gustos.VISTA_PARCIAL, 0.0: gustos.VISTA_RAPIDA}[float(parte)]
        senales.append(
            suyo
            | {
                "tipo": "vista",
                "objeto_id": videos[k].id,
                "categoria": CATEGORIAS[cat[k]],
                "fuerza": fuerza,
                "en": cuando,
            }
        )
    db.execute(insert(Vista), vistas)
    db.execute(insert(SenalGusto), senales)
    db.commit()
    return red_gustos.leer(db)


def test_aprende_y_le_gana_a_la_forma_de_hoy(db, con_lo_nuevo, monkeypatch) -> None:
    monkeypatch.setattr(red_gustos, "EXAMINADOS", red_gustos.MINIMO)
    d = _mundo(db, 200)
    videos, v = d.videos, d.v
    red = red_gustos.entrenar(videos, v.hasta(d.desde))
    examen = red_gustos.examinar(red, videos, v, d.casos)
    assert len(examen) == red_gustos.MINIMO
    assert red_gustos.le_gana(examen) and examen[:, 0].mean() > examen[:, 1].mean() + 0.03
    assert red.pesos[0, red_gustos.PISTAS.index("tema")] > 0.5
    otra = red_gustos.entrenar(videos, v.hasta(d.desde))
    assert np.array_equal(red.pesos, otra.pesos)  # con lo mismo, aprende lo mismo


def test_con_poca_gente_o_sin_ventaja_no_queda_lista() -> None:
    assert not red_gustos.le_gana(np.tile([0.9, 0.5], (red_gustos.MINIMO - 1, 1)))
    r = np.random.default_rng(0)
    assert not red_gustos.le_gana(np.stack([r.uniform(0, 1, 500)] * 2, axis=1))
    assert not red_gustos.le_gana(np.zeros((0, 2)))


def test_si_a_todos_les_gusta_al_azar_no_queda_lista(db, con_lo_nuevo, monkeypatch) -> None:
    monkeypatch.setattr(red_gustos, "EXAMINADOS", red_gustos.MINIMO)
    d = _mundo(db, 150, semilla=3, al_azar=True)
    fila = red_gustos.aprender(d)
    assert fila.personas >= red_gustos.MINIMO and not fila.sirve


def test_el_examen_compara_contra_como_ordena_de_verdad(db, con_lo_nuevo, monkeypatch) -> None:
    """Lo que el examen llama «hoy» son los puntos que Descubrir le dio a esa persona antes de ver esos videos, con
    producto, marca, tipo de video y tema."""
    usuario = crear_usuario(db)[0]
    vistos = _videos(db, ["Motos"] * 6, ["trabajar"] * 3 + ["viajar"] * 3)
    siguen = _videos(db, ["Motos"] * 4 + ["Viajes"], ["trabajar", "viajar", "trabajar", "viajar", None])
    for i, v in enumerate([*vistos, *siguen]):
        premio = db.scalar(select(PremioRifa.id).where(PremioRifa.rifa_id == v.rifa_id))
        db.merge(
            PremioDetalle(
                premio_id=premio,
                producto="moto-deportiva" if i in (0, 1, 2, 6, 7) else "moto-scooter",
                producto_origen="persona",
                marca="yamaha" if i in (0, 1, 2, 6) else "honda",
                marca_origen="persona",
                huella="x",
                actualizado_en=reloj.ahora(),
            )
        )
        db.get(VideoContenido, v.id).formato = "producto-en-uso" if i in (0, 1, 2, 7) else "persona-hablando"
    db.commit()
    ahora = reloj.ahora()

    def mira(video: Any, hace: timedelta, segundos: int) -> None:
        monkeypatch.setattr(reloj, "ahora", lambda: ahora - hace)
        db.add(Vista(usuario_id=usuario.id, video_id=video.id, vista_en=reloj.ahora(), segundos=segundos))
        gustos.al_ver(db, usuario.id, video, segundos, rapida=segundos < 3)
        db.commit()

    for i, v in enumerate(vistos):
        mira(v, timedelta(days=3, minutes=-i), 30 if i < 3 else 14)
    monkeypatch.setattr(reloj, "ahora", lambda: ahora - timedelta(hours=5))
    antes = {f.video_id: f.partes["gusto"] / PESOS["gusto"] for f in _ordena(db, usuario)}
    _, con, _ = orden.cuanto_le_gusta(db, gustos.de(db, usuario), list(antes))
    assert con == pytest.approx(list(antes.values()), abs=2e-4)  # entre los mismos, lo mismo con el parecido
    monkeypatch.setattr(orden, "PARA_COMPARAR", 1000)  # el parecido depende de con quiénes se compara
    antes = {f.video_id: f.partes["gusto"] / PESOS["gusto"] for f in _ordena(db, usuario)}
    assert len({round(antes[v.id], 3) for v in siguen}) == 5  # cada pista mueve algo
    for i, v in enumerate(siguen):
        mira(v, timedelta(hours=4, minutes=-i), 30 if i % 2 == 0 else 0)
    monkeypatch.setattr(reloj, "ahora", lambda: ahora)
    d = red_gustos.leer(db)
    [caso] = d.casos
    suyos = d.v.video[caso.sigue]
    assert len(suyos) == 4  # el primer tercio ya lo sabe: por eso los de antes y el caso no son idénticos
    monkeypatch.setattr(reloj, "ahora", lambda: ahora - timedelta(hours=4, minutes=-1, seconds=1))
    db.execute(delete(SenalGusto).where(SenalGusto.en > reloj.ahora()))
    db.execute(delete(Vista).where(Vista.vista_en > reloj.ahora()))
    db.execute(update(GustoPersona).values(pendiente=True))
    db.commit()
    db.expire_all()
    en_ese_momento = {f.video_id: f.partes["gusto"] / PESOS["gusto"] for f in _ordena(db, usuario)}
    assert caso.hoy[:4] == pytest.approx([en_ese_momento[v.id] for v in siguen[1:]], abs=2e-3)


def test_lo_de_este_rato_cuenta_solo_unas_horas() -> None:
    p, r = red_gustos.historia(np.array([1.0, 9.9, 9.95]), np.array([1.0, 0.0, 0.5]), 10.0)
    assert p[1, 0] == 0 and p[1, 2] > p[1, 1] > 0 and p[0, 0] > 0
    assert r.sum() == pytest.approx(0) and r[0] > 0 > r[1]


def _videos(db: Any, categorias: list[str], temas: list[str | None], dias: int = 5) -> list[Any]:
    salen = []
    for i, (categoria, tema) in enumerate(zip(categorias, temas, strict=True)):
        rifa = rifa_en_venta(db, crear_rifador(db)[0], categoria=categoria, con_numeros=False)
        rifa.cierre_ventas_en = reloj.ahora() + timedelta(days=60)
        db.commit()
        video = video_directo(db, rifa, publicado_en=reloj.ahora() - timedelta(days=dias, minutes=i))
        db.add(
            VideoContenido(
                video_id=video.id,
                estado="listo",
                version=modelo.VERSION,
                visto={},
                temas={tema: 1} if tema else {},
                vector=copias.empacar(np.random.default_rng(i).normal(size=modelo.LARGO)),
            )
        )
        salen.append(video)
    db.commit()
    return salen


def _ve(db: Any, usuario: Any, videos: list[Any], parte: float, hace: timedelta = timedelta(hours=1)) -> None:
    for i, v in enumerate(videos):
        db.add(
            Vista(
                usuario_id=usuario.id,
                video_id=v.id,
                vista_en=reloj.ahora() - hace + timedelta(seconds=i),
                segundos=round(v.duracion_segundos * parte),
                rapida=parte == 0,
            )
        )
    db.commit()


def _red(db: Any, sirve: bool = True, hace: timedelta = timedelta(0)) -> RedGustos:
    fila = RedGustos(
        entrenada_en=reloj.ahora() - hace,
        version=red_gustos.VERSION,
        media=np.zeros(modelo.LARGO, np.float16).tobytes(),
        pesos=[1.0, 0.0, 4.0, 0.0, 0.0, 0.0, 0.0],
        sirve=sirve,
        nota=0.7,
        nota_de_hoy=0.6,
        personas=200,
        vistas=9000,
    )
    db.add(fila)
    db.commit()
    return fila


def _prueba(db: Any, usuario: Any, con_red: bool) -> None:
    prueba = prueba_orden.empezar(db, PESOS | ({"red": 1} if con_red else {}), PESOS)
    db.add(PersonaPruebaOrden(prueba_id=prueba.id, usuario_id=usuario.id, con_otros=True, entro_en=reloj.ahora()))
    db.commit()


def _ordena(db: Any, usuario: Any) -> list[orden.Fila]:
    p = orden.pesos_para(db, usuario)
    filas, _, _ = orden.ordenar(
        db, gustos.de(db, usuario), orden.filtros_publicos(usuario.id), reloj.ahora(), visor_id=usuario.id, pesos_=p
    )
    return filas


@pytest.fixture
def con_lo_nuevo(db: Any) -> None:
    """Enciende lo que se dice en los videos y los estrenos: de fábrica están apagados."""
    db.get(Parametro, "soc_feed_temas_y_estrenos").valor = True
    db.commit()


@pytest.fixture
def escena(db: Any, con_lo_nuevo: None) -> dict[str, Any]:
    """Vio tres de trabajar (motos) y pasó tres de viajar. Quedan dos de otra categoría: uno de cada tema."""
    usuario = crear_usuario(db)[0]
    gustan = _videos(db, ["Motos"] * 3, ["trabajar"] * 3)
    no = _videos(db, ["Viajes"] * 3, ["viajar"] * 3)
    quedan = _videos(db, ["Celulares"] * 2, ["viajar", "trabajar"])
    _ve(db, usuario, gustan, 1.0)
    _ve(db, usuario, no, 0.0, timedelta(minutes=30))
    return {"usuario": usuario, "viajar": quedan[0], "trabajar": quedan[1]}


def test_solo_ordena_a_quien_le_toca_la_prueba(db, escena) -> None:
    usuario, quiere, no_quiere = escena["usuario"], escena["trabajar"].id, escena["viajar"].id
    _red(db)

    def gusto() -> tuple[float, float]:
        f = {x.video_id: x.partes["gusto"] for x in _ordena(db, usuario)}
        return f[quiere], f[no_quiere]

    assert gusto() == (0, 0)  # lista, pero apagada: la categoría no la conoce y nada cambia
    _prueba(db, usuario, con_red=True)
    si, no = gusto()
    assert si > no
    ids = [f.video_id for f in _ordena(db, usuario)]
    assert ids.index(quiere) < ids.index(no_quiere)
    db.add(GustoPersona(usuario_id=usuario.id, aprender=False))
    db.commit()
    assert gusto() == (0, 0)  # apagó «Aprender de lo que hago»


def test_la_prueba_de_solo_pesos_no_usa_la_red(db, escena) -> None:
    _red(db)
    _prueba(db, escena["usuario"], con_red=False)
    assert "red" not in orden.pesos_para(db, escena["usuario"])


def test_si_la_de_anoche_no_paso_el_examen_se_ordena_como_siempre(db, escena) -> None:
    _red(db, hace=timedelta(days=1))
    assert red_gustos.para(db, escena["usuario"].id, [escena["trabajar"].id], red_gustos.lista(db)) is not None
    _red(db, sirve=False)
    assert red_gustos.para(db, escena["usuario"].id, [escena["trabajar"].id], red_gustos.lista(db)) is None


def _gustan(db: Any, usuario: Any) -> dict[uuid.UUID, float]:
    return {f.video_id: f.partes["gusto"] for f in _ordena(db, usuario)}


def test_la_prueba_usa_lo_mismo_de_principio_a_fin(db, escena) -> None:
    """Otra noche puede aprender otra cosa, o perder el examen: la prueba que va sigue con la que empezó."""
    primera = _red(db, hace=timedelta(days=1))
    _prueba(db, escena["usuario"], con_red=True)
    prueba = prueba_orden.activa(db)
    assert prueba.red_id == primera.id
    antes = _gustan(db, escena["usuario"])
    otra = _red(db)
    otra.pesos = [-x for x in otra.pesos]
    db.commit()
    assert _gustan(db, escena["usuario"]) == antes
    _red(db, sirve=False, hace=-timedelta(minutes=1))
    assert _gustan(db, escena["usuario"]) == antes
    prueba_orden.terminar(db, prueba, "equipo")
    _red(db, hace=-timedelta(minutes=2))
    db.commit()
    assert prueba_orden.red_probada(db) is None
    _prueba(db, escena["usuario"], con_red=True)
    assert prueba_orden.activa(db).red_id == red_gustos.ultima(db).id != primera.id


@pytest.mark.parametrize("parte_pb", [0, 10_000])
def test_solo_cuenta_a_quien_le_cambia_el_orden(db, escena, parte_pb) -> None:
    """En los dos lados: quien todavía no ha visto cinco videos ve el orden de siempre, y no entra."""
    db.get(Parametro, "soc_prueba_orden_parte_pb").valor = parte_pb
    _red(db)
    prueba = prueba_orden.empezar(db, PESOS | {"red": 1}, PESOS)
    db.commit()
    nuevo, conocido, no_quiere = crear_usuario(db)[0], escena["usuario"], crear_usuario(db)[0]
    videos = _videos(db, ["Motos"] * 5, [None] * 5)
    _ve(db, nuevo, videos[:4], 1.0)
    _ve(db, no_quiere, videos, 1.0)
    gustos.preferencias(db, no_quiere, {"aprender": False})

    def dentro() -> dict[uuid.UUID, bool]:
        for u in (nuevo, conocido, no_quiere):
            orden.pesos_para(db, u, entrar=True)
        db.commit()
        return dict(db.execute(select(PersonaPruebaOrden.usuario_id, PersonaPruebaOrden.con_otros)).all())

    assert dentro() == {conocido.id: parte_pb > 0}
    _ve(db, nuevo, videos[4:], 1.0)
    assert dentro() == {conocido.id: parte_pb > 0, nuevo.id: parte_pb > 0}
    assert sum(prueba_orden._cifras(db, prueba)["personas"].values()) == 2
    gustos.preferencias(db, conocido, {"aprender": False})  # desde aquí le sale el orden de siempre
    gustos.borrar(db, nuevo)
    assert dentro() == {}


def test_lo_que_borro_ya_no_cuenta(db, escena) -> None:
    _red(db)
    db.add(GustoPersona(usuario_id=escena["usuario"].id, borrado_en=reloj.ahora()))
    db.commit()
    assert red_gustos.para(db, escena["usuario"].id, [escena["trabajar"].id], red_gustos.lista(db)) is None


def test_lo_que_pidio_ver_menos_no_sube(db, escena) -> None:
    usuario = escena["usuario"]
    _red(db)
    _prueba(db, usuario, con_red=True)
    gustos.ajustar(db, usuario, "celulares", "menos", None)
    assert all(f.partes["gusto"] == 0 for f in _ordena(db, usuario) if f.categoria == "celulares")


def test_entrena_una_vez_por_noche_y_solo_con_gente(db, monkeypatch) -> None:
    monkeypatch.setattr(red_gustos, "MINIMO", 3)
    videos = _videos(db, ["Motos", "Viajes"] * 4, ["trabajar", "viajar"] * 4)
    for _ in range(3):
        u = crear_usuario(db)[0]
        _ve(db, u, videos[:6], 1.0, timedelta(days=2))
        _ve(db, u, videos[6:], 0.5)
    noche = datetime(2027, 3, 1, 8, tzinfo=UTC)  # las 3 de la mañana en Bogotá
    db.execute(Vista.__table__.update().values(vista_en=Vista.vista_en + (noche - reloj.ahora())))
    db.commit()
    monkeypatch.setattr(reloj, "ahora", lambda: noche + timedelta(hours=6))
    assert red_gustos.entrenar_de_noche(db) == 0  # de día no
    monkeypatch.setattr(reloj, "ahora", lambda: noche)
    assert red_gustos.entrenar_de_noche(db) == 1 and red_gustos.entrenar_de_noche(db) == 0
    fila = db.scalars(select(RedGustos)).one()
    assert fila.vistas == 24 and not fila.sirve and len(fila.pesos) == 7
    assert red_gustos.lista(db) is None
    monkeypatch.setattr(red_gustos, "MINIMO", 100)
    monkeypatch.setattr(reloj, "ahora", lambda: noche + timedelta(days=1))
    assert red_gustos.entrenar_de_noche(db) == 0
    assert db.scalar(select(func.count()).select_from(RedGustos)) == 1


def test_un_tema_cuenta_solo_si_alcanzo_a_oirlo(db, con_lo_nuevo) -> None:
    """Dos personas dejan el mismo video a medias: una antes de que hable de viajes y la otra después."""
    _red(db)
    vistos = _videos(db, ["Motos"] * 5, [None] * 5)
    [habla] = _videos(db, ["Motos"], ["viajar"])
    contenido = db.get(VideoContenido, habla.id)
    contenido.temas = {"viajar": 10}
    [otro] = _videos(db, ["Hogar"], ["viajar"])
    notas = []
    for segundo in (4, 11):
        usuario = crear_usuario(db)[0]
        _ve(db, usuario, vistos, 1.0)
        db.add(Vista(usuario_id=usuario.id, video_id=habla.id, vista_en=reloj.ahora(), segundos=segundo))
        db.commit()
        notas.append(red_gustos.para(db, usuario.id, [otro.id], red_gustos.lista(db))[0])
    assert notas[0] == pytest.approx(0) and notas[1] < -0.1


def test_no_aprende_de_quien_no_quiere(db) -> None:
    videos = _videos(db, ["Motos"] * 2, [None] * 2)
    a, b = crear_usuario(db)[0], crear_usuario(db)[0]
    _ve(db, a, videos, 1.0)
    _ve(db, b, videos, 1.0)
    db.add(GustoPersona(usuario_id=b.id, aprender=False))
    db.commit()
    ids, v, gente = red_gustos._vistas(db)
    assert gente == [a.id] and set(ids) == {x.id for x in videos} and len(v.dia) == 2 and isinstance(ids[0], uuid.UUID)
