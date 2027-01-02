"""Un video nuevo que casi nadie ha visto tiene su puesto, para que alguien lo vea el primer día. Apagado de fábrica."""

from datetime import timedelta
from typing import Any

import pytest

from app.core import reloj
from app.modulos.catalogo.modelos import Parametro
from app.modulos.social_contenido import gustos, orden
from app.modulos.social_contenido.modelos import Vista
from tests.fabricas import cabeceras, crear_usuario
from tests.social_contenido.test_red_gustos import _ve, _videos, con_lo_nuevo  # noqa: F401


def _ids(db: Any, usuario: Any | None, maximo: int = orden.MAXIMO) -> list[Any]:
    """La lista entera, por partes."""
    gusto = gustos.de(db, usuario)
    visor = usuario.id if usuario else None
    salen, corte, apartados, t0 = [], None, [], reloj.ahora()
    while True:
        filas, corte, apartados = orden.ordenar(
            db, gusto, orden.filtros_publicos(visor), t0, corte, apartados, maximo, visor_id=visor
        )
        salen += [f.video_id for f in filas]
        if corte is None:
            return salen


@pytest.fixture
def escena(db: Any) -> dict[str, Any]:
    """Catorce motos de hace unos días y un asador recién publicado. La persona solo ve motos."""
    usuario = crear_usuario(db)[0]
    gustos.ajustar(db, usuario, "motos", "mas", None)
    return {
        "usuario": usuario,
        "viejos": _videos(db, ["Motos"] * 24, [None] * 24),
        "nuevo": _videos(db, ["Hogar y muebles"], [None], dias=0)[0],
    }


def test_apagado_el_nuevo_sale_donde_dicen_sus_puntos(db, escena) -> None:
    ids = _ids(db, escena["usuario"])
    assert len(ids) == 25 and ids.index(escena["nuevo"].id) >= 9  # en el puesto de «algo distinto»


def test_sale_en_su_puesto_a_quien_conocemos_y_a_quien_no(db, escena, con_lo_nuevo) -> None:  # noqa: F811
    nuevo = escena["nuevo"].id
    for quien in (escena["usuario"], crear_usuario(db)[0], None):
        ids = _ids(db, quien)
        assert len(ids) == len(set(ids)) == 25
        assert ids.index(nuevo) <= orden.PUESTO_ESTRENO
    assert _ids(db, escena["usuario"]).index(nuevo) == orden.PUESTO_ESTRENO


def test_deja_de_ser_estreno_cuando_ya_lo_vieron(db, escena, con_lo_nuevo) -> None:  # noqa: F811
    nuevo, usuario = escena["nuevo"], escena["usuario"]
    for _ in range(orden.ESTRENO_VISTAS):
        db.add(Vista(usuario_id=crear_usuario(db)[0].id, video_id=nuevo.id, vista_en=reloj.ahora(), segundos=5))
    db.commit()
    assert _ids(db, usuario).index(nuevo.id) > orden.PUESTO_ESTRENO


def test_lo_que_ya_vio_no_es_estreno(db, escena, monkeypatch) -> None:
    _ve(db, escena["usuario"], [escena["nuevo"]], 1.0)
    ahora = reloj.ahora()
    monkeypatch.setattr(reloj, "ahora", lambda: ahora)
    apagado = _ids(db, escena["usuario"])
    db.get(Parametro, "soc_feed_temas_y_estrenos").valor = True
    db.commit()
    assert _ids(db, escena["usuario"]) == apagado


@pytest.mark.parametrize("que", ["nuevas", "distinto", "menos"])
def test_respeta_lo_que_la_persona_pidio(db, escena, con_lo_nuevo, que) -> None:  # noqa: F811
    usuario = escena["usuario"]
    if que == "menos":
        gustos.ajustar(db, usuario, "hogar-y-muebles", "menos", None)
    else:
        gustos.preferencias(db, usuario, {que: False})
    ids = _ids(db, usuario)
    assert ids.index(escena["nuevo"].id) > orden.PUESTO_ESTRENO


def test_con_muchos_videos_no_repite_ni_pierde_ninguno(db, con_lo_nuevo) -> None:  # noqa: F811
    """Una lista de varias partes: los estrenos vienen de más abajo y no vuelven a salir."""
    usuario = crear_usuario(db)[0]
    gustos.ajustar(db, usuario, "motos", "mas", None)
    viejos = _videos(db, ["Motos"] * 30, [None] * 30)
    nuevos = _videos(db, ["Viajes"] * 4, [None] * 4, dias=0)
    ids = _ids(db, usuario, maximo=12)
    assert sorted(ids) == sorted(v.id for v in [*viejos, *nuevos]) and len(ids) == 34
    primeros = {v.id for v in nuevos}
    assert ids[orden.PUESTO_ESTRENO] in primeros
    assert sum(i in primeros for i in ids[:20]) >= 2


def test_primero_el_que_menos_gente_ha_visto(cliente, db, con_lo_nuevo) -> None:  # noqa: F811
    _videos(db, ["Motos"] * 12, [None] * 12)
    visto, sin_ver = _videos(db, ["Viajes"] * 2, [None] * 2, dias=0)
    _ve(db, crear_usuario(db)[0], [visto], 1.0, timedelta(minutes=5))
    usuario, token = crear_usuario(db)
    gustos.ajustar(db, usuario, "motos", "mas", None)
    items = cliente.get("/descubrir", headers=cabeceras(token)).json()["items"]
    assert items[orden.PUESTO_ESTRENO]["codigo"] == sin_ver.codigo
