"""Aprender de todos qué pistas sirven, examinarse con lo que no estudió y no encenderse sola."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import numpy as np
import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.social_contenido import gustos, orden, prueba_orden, red_gustos
from app.modulos.social_contenido.modelos import (
    GustoPersona,
    PersonaPruebaOrden,
    RedGustos,
    VideoContenido,
    Vista,
)
from app.modulos.social_contenido.vision import copias, modelo
from tests.fabricas import crear_rifador, crear_usuario
from tests.social_contenido.ayudas import rifa_en_venta, video_directo

PESOS = {"gusto": 35, "cierra_pronto": 15, "interesa": 15, "nueva": 15, "siguiendo": 10, "variedad": 10}


def _mundo(personas: int, semilla: int = 0) -> tuple[red_gustos.Videos, red_gustos.Vistas]:
    """Gente a la que le gusta una categoría y un tema, y lo de hoy no es lo de siempre."""
    r = np.random.default_rng(semilla)
    n = 120
    cat, tema = r.integers(6, size=n), r.integers(4, size=n)
    imagen = np.eye(6)[cat] + r.normal(0, 0.2, (n, 6))
    videos = red_gustos.Videos(
        (imagen / np.linalg.norm(imagen, axis=1, keepdims=True)).astype(np.float32), np.eye(6)[cat], np.eye(4)[tema]
    )
    filas = []
    for u in range(personas):
        gc, gt, vistos = r.normal(0, 1, 6), r.normal(0, 1.5, 4), r.permutation(n)
        for i, k in enumerate(vistos[:40]):
            z = gc[cat[k]] + gt[tema[k]] + r.normal(0, 0.7)
            filas.append((u, k, i // 10 + i * 0.001, 1.0 if z > 0.6 else 0.5 if z > 0 else 0.0))
    f = np.array(filas)
    return videos, red_gustos.Vistas(f[:, 0].astype(int), f[:, 1].astype(int), f[:, 2], f[:, 3])


def test_aprende_y_le_gana_a_la_forma_de_hoy() -> None:
    videos, v = _mundo(200)
    red = red_gustos.entrenar(videos, v.hasta(3))
    examen = red_gustos.examinar(red, videos, v, 3)
    assert red_gustos.le_gana(examen) and examen[:, 0].mean() > examen[:, 1].mean() + 0.03
    assert red.pesos[0, red_gustos.PISTAS.index("tema")] > 0.5
    otra = red_gustos.entrenar(videos, v.hasta(3))
    assert np.array_equal(red.pesos, otra.pesos)  # con lo mismo, aprende lo mismo


def test_con_poca_gente_o_sin_ventaja_no_queda_lista() -> None:
    assert not red_gustos.le_gana(np.tile([0.9, 0.5], (red_gustos.MINIMO - 1, 1)))
    r = np.random.default_rng(0)
    assert not red_gustos.le_gana(np.stack([r.uniform(0, 1, 500)] * 2, axis=1))
    assert not red_gustos.le_gana(np.zeros((0, 2)))


def test_si_a_todos_les_gusta_al_azar_no_queda_lista() -> None:
    videos, v = _mundo(150)
    v.gusto = np.random.default_rng(3).choice([0.0, 0.5, 1.0], len(v.gusto))
    assert not red_gustos.le_gana(red_gustos.examinar(red_gustos.entrenar(videos, v.hasta(3)), videos, v, 3))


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
                visto={"temas": [[tema, 9500, [1]]] if tema else []},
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
def escena(db: Any) -> dict[str, Any]:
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
    assert red_gustos.para(db, escena["usuario"].id, [escena["trabajar"].id]) is not None
    _red(db, sirve=False)
    assert red_gustos.para(db, escena["usuario"].id, [escena["trabajar"].id]) is None


def test_lo_que_borro_ya_no_cuenta(db, escena) -> None:
    _red(db)
    db.add(GustoPersona(usuario_id=escena["usuario"].id, borrado_en=reloj.ahora()))
    db.commit()
    assert red_gustos.para(db, escena["usuario"].id, [escena["trabajar"].id]) is None


def test_lo_que_pidio_ver_menos_no_sube(db, escena) -> None:
    usuario = escena["usuario"]
    _red(db)
    _prueba(db, usuario, con_red=True)
    gustos.ajustar(db, usuario, "celulares", "menos", None)
    assert all(f.partes["gusto"] == 0 for f in _ordena(db, usuario) if f.categoria == "celulares")


def test_los_de_estreno_salen_en_su_puesto_y_dejan_de_serlo(db) -> None:
    usuario = crear_usuario(db)[0]
    viejos = _videos(db, ["Motos"] * 14, [None] * 14)
    [nuevo] = _videos(db, ["Hogar"], ["casa"], dias=0)
    filas = {f.video_id: f for f in _ordena(db, usuario)}
    assert [f.video_id for f in orden._de_estreno(db, list(filas.values()))] == [nuevo.id]
    fila = filas[nuevo.id]
    lista = orden._acomodar([f for f in filas.values()], [], 10, estrenos=[fila])
    assert len(lista) == len(viejos) + 1 and len({f.video_id for f in lista}) == len(lista)
    fila.base -= 100  # aunque por puntos fuera de último
    resto = [f for f in filas.values() if f is not fila]
    assert orden._acomodar([*resto, fila], [], 10, estrenos=[fila])[orden.PUESTO_ESTRENO] is fila
    for _ in range(orden.ESTRENO_VISTAS):
        db.add(Vista(usuario_id=crear_usuario(db)[0].id, video_id=nuevo.id, vista_en=reloj.ahora(), segundos=5))
    db.commit()
    assert orden._de_estreno(db, list(filas.values())) == []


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


def test_un_tema_cuenta_solo_si_alcanzo_a_oirlo(db) -> None:
    """Dos personas dejan el mismo video a medias: una antes de que hable de viajes y la otra después."""
    _red(db)
    vistos = _videos(db, ["Motos"] * 5, [None] * 5)
    [habla] = _videos(db, ["Motos"], ["viajar"])
    contenido = db.get(VideoContenido, habla.id)
    contenido.visto = {"temas": [["viajar", 9500, [10, 14]]]}
    [otro] = _videos(db, ["Hogar"], ["viajar"])
    notas = []
    for segundo in (4, 11):
        usuario = crear_usuario(db)[0]
        _ve(db, usuario, vistos, 1.0)
        db.add(Vista(usuario_id=usuario.id, video_id=habla.id, vista_en=reloj.ahora(), segundos=segundo))
        db.commit()
        notas.append(red_gustos.para(db, usuario.id, [otro.id])[0])
    assert notas[0] == pytest.approx(0) and notas[1] < -0.1


def test_no_aprende_de_quien_no_quiere(db) -> None:
    videos = _videos(db, ["Motos"] * 2, [None] * 2)
    a, b = crear_usuario(db)[0], crear_usuario(db)[0]
    _ve(db, a, videos, 1.0)
    _ve(db, b, videos, 1.0)
    db.add(GustoPersona(usuario_id=b.id, aprender=False))
    db.commit()
    ids, v = red_gustos._vistas(db)
    assert set(ids) == {x.id for x in videos} and len(v.dia) == 2 and isinstance(ids[0], uuid.UUID)
