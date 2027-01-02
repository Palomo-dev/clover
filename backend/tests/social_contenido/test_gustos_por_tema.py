"""«Para qué te gustan»: lo que se dice en los videos cuenta, se explica y se quita.
Y la prueba de lo aprendido de todos, desde el panel."""

from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.catalogo.modelos import Parametro
from app.modulos.social_contenido import gustos, prueba_orden, red_gustos
from app.modulos.social_contenido.modelos import GustoPersona, PruebaOrden, VideoContenido
from tests.fabricas import cabeceras, crear_admin, crear_usuario
from tests.social_contenido.test_prueba_orden import HOY, MOTIVO
from tests.social_contenido.test_red_gustos import _prueba, _red, _ve, _videos

TRABAJAR = {"tipo": "tema", "codigo": "trabajar", "nombre": "Para trabajar"}
PORQUE = "Porque te gustan los premios para trabajar"


def _encender(db: Any, si: bool = True) -> None:
    db.get(Parametro, "soc_feed_temas_y_estrenos").valor = si
    db.commit()


@pytest.fixture
def con_lo_nuevo(db: Any) -> None:
    _encender(db)


def _mira(cliente: Any, h: dict[str, str], videos: list[Any], segundos: int = 30) -> None:
    for v in videos:
        r = cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": segundos})
        assert r.status_code in (200, 204), r.text


def _gustos(cliente: Any, h: dict[str, str]) -> dict[str, Any]:
    return cliente.get("/cuenta/gustos", headers=h).json()


def _como_se_ve(cliente: Any, db: Any, h: dict[str, str], videos: list[Any]) -> list[Any]:
    """Todo lo que la persona ve de Descubrir."""
    db.execute(GustoPersona.__table__.update().values(pendiente=True))
    db.commit()
    lista = cliente.get("/descubrir", headers=h).json()
    return [
        [(i["codigo"], i["puntaje_partes"], i["por_que"]) for i in lista["items"]],
        _gustos(cliente, h),
        [cliente.get(f"/videos/{v.codigo}/por-que", headers=h).json() for v in videos],
    ]


def test_apagado_lo_que_se_dice_no_cambia_nada_de_lo_que_ve_la_persona(cliente, db, monkeypatch) -> None:
    """De fábrica. El video sí guarda para qué sirve el premio, pero es como si no lo supiera."""
    _, token = crear_usuario(db)
    h = cabeceras(token)
    vistos = _videos(db, ["Motos"] * 3 + ["Viajes"] * 3, ["trabajar"] * 3 + ["viajar"] * 3)
    quedan = _videos(db, ["Motos"] * 2 + ["Viajes"] * 2, ["viajar", "trabajar"] * 2)
    nuevos = _videos(db, ["Hogar y muebles"] * 2, ["casa"] * 2, dias=0)
    todos = [*vistos, *quedan, *nuevos]
    _mira(cliente, h, vistos)
    ahora = reloj.ahora()
    monkeypatch.setattr(reloj, "ahora", lambda: ahora)  # entre casi iguales decide la suerte, que sale de la hora
    guardados = [db.get(VideoContenido, v.id).temas for v in todos]
    assert all(guardados)
    _encender(db)
    encendido = _como_se_ve(cliente, db, h, todos)  # y deja aprendido «para trabajar»
    _encender(db, False)
    db.execute(GustoPersona.__table__.update().values(pendiente=False))
    db.commit()
    assert _gustos(cliente, h)["temas"] == []  # lo que alcanzó a aprender tampoco sale
    apagado = _como_se_ve(cliente, db, h, todos)
    db.execute(VideoContenido.__table__.update().values(temas={}))
    db.commit()
    assert apagado == _como_se_ve(cliente, db, h, todos) and apagado != encendido
    assert apagado[1]["temas"] == [] and not any("lo que se dice" in x for x in apagado[1]["usamos"])
    assert all(x["detalles"] == {} for x in apagado[2])


def test_entre_dos_motos_sale_primero_la_que_sirve_para_lo_suyo_y_lo_explica(cliente, db, con_lo_nuevo) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    _mira(cliente, h, _videos(db, ["Motos"] * 3, ["trabajar"] * 3))
    otra, suya = _videos(db, ["Motos"] * 2, ["viajar", "trabajar"])
    items = cliente.get("/descubrir", headers=h).json()["items"][:2]
    assert [i["codigo"] for i in items] == [suya.codigo, otra.codigo]
    puntos = [i["puntaje_partes"]["gusto"] for i in items]
    assert puntos[0] > puntos[1] > 0
    assert items[0]["por_que"][:2] == [PORQUE, "Porque te gustan las motos"]
    assert items[1]["por_que"][0] == "Porque te gustan las motos"
    r = cliente.get(f"/videos/{suya.codigo}/por-que", headers=h).json()
    assert r["razones"][:2] == [PORQUE, "Porque te gustan las motos"]
    assert r["detalles"] == {
        PORQUE: "Viste 3 videos así hasta el final",
        "Porque te gustan las motos": "Viste 3 videos parecidos hasta el final",
    }
    g = _gustos(cliente, h)
    assert g["temas"] == [TRABAJAR] and any("lo que se dice en los videos" in x for x in g["usamos"])


def test_con_dos_videos_o_sin_alcanzar_a_oirlo_no_saca_conclusiones(cliente, db, con_lo_nuevo) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    _mira(cliente, h, _videos(db, ["Motos"] * 2, ["trabajar"] * 2))
    assert _gustos(cliente, h)["temas"] == []
    [tercero] = _videos(db, ["Motos"], ["trabajar"])
    db.get(VideoContenido, tercero.id).temas = {"trabajar": 25}
    db.commit()
    _mira(cliente, h, [tercero], 20)  # le gustó, pero se fue antes de que hablara de trabajar
    assert _gustos(cliente, h)["temas"] == []
    _mira(cliente, h, [tercero], 30)
    assert _gustos(cliente, h)["temas"] == [TRABAJAR]


def test_quitar_un_tema_borrar_y_apagar(cliente, db, con_lo_nuevo) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    _mira(cliente, h, _videos(db, ["Motos"] * 3, ["trabajar"] * 3))
    [suya] = _videos(db, ["Motos"], ["trabajar"])
    assert _gustos(cliente, h)["temas"] == [TRABAJAR]
    r = cliente.delete("/cuenta/gustos/detalles/tema/trabajar", headers=h)
    assert r.status_code == 200 and r.json()["temas"] == []
    _mira(cliente, h, _videos(db, ["Motos"], ["trabajar"]))  # no se vuelve a aprender
    assert _gustos(cliente, h)["temas"] == []
    assert PORQUE not in cliente.get(f"/videos/{suya.codigo}/por-que", headers=h).json()["razones"]
    assert cliente.delete("/cuenta/gustos/detalles/tema/plata", headers=h).status_code == 404
    cliente.delete("/cuenta/gustos", headers=h)
    _mira(cliente, h, _videos(db, ["Motos"] * 3, ["trabajar"] * 3))
    assert _gustos(cliente, h)["temas"] == [TRABAJAR]
    cliente.patch("/cuenta/gustos", headers=h, json={"aprender": False})
    assert _gustos(cliente, h)["temas"] == []
    r = cliente.get(f"/videos/{suya.codigo}/por-que", headers=h).json()
    assert PORQUE not in r["razones"] and r["detalles"] == {}


def test_lo_que_quito_tampoco_lo_usa_lo_aprendido_de_todos(db, con_lo_nuevo) -> None:
    usuario = crear_usuario(db)[0]
    _red(db)
    _ve(db, usuario, _videos(db, ["Motos"] * 3, ["trabajar"] * 3), 1.0)
    _ve(db, usuario, _videos(db, ["Viajes"] * 3, ["viajar"] * 3), 0.0)
    si, no = _videos(db, ["Celulares"] * 2, ["trabajar", "viajar"])
    a, b = red_gustos.para(db, usuario.id, [si.id, no.id], red_gustos.lista(db))
    assert a > b
    for tema in ("trabajar", "viajar"):
        gustos.quitar_detalle(db, usuario, "tema", tema)
    a, b = red_gustos.para(db, usuario.id, [si.id, no.id], red_gustos.lista(db))
    assert a == b


# ---- El panel ----------------------------------------------------------------------------------------------------


def _panel(cliente: Any, token: str) -> dict[str, Any]:
    return cliente.get("/admin/descubrir", headers=cabeceras(token)).json()


def test_sin_gente_dice_cuanta_falta(cliente, db) -> None:
    _, ta = crear_admin(db)
    _ve(db, crear_usuario(db)[0], _videos(db, ["Motos"] * 2, [None] * 2), 1.0)
    x = _panel(cliente, ta)["aprendido"]
    assert x == {"estado": "faltan_datos", "personas_ayer": 1, "minimo_personas": 100, "noches": []}
    _red(db, hace=timedelta(days=5))  # el último examen es viejo: no es el de anoche
    assert _panel(cliente, ta)["aprendido"]["estado"] == "faltan_datos"


def test_dice_como_le_fue_las_ultimas_noches(cliente, db) -> None:
    _, ta = crear_admin(db)
    for dias in range(4):
        _red(db, sirve=dias != 1, hace=timedelta(days=dias))
    x = _panel(cliente, ta)["aprendido"]
    assert x["estado"] == "listo" and [n["gana"] for n in x["noches"]] == [True, False, True]
    assert x["noches"][0]["hoy_pb"] == 6000 and x["noches"][0]["aprendido_pb"] == 7000
    _red(db, sirve=False, hace=-timedelta(minutes=1))
    assert _panel(cliente, ta)["aprendido"]["estado"] == "sin_mejora"


def test_la_piden_y_la_aprueban_dos_y_los_pesos_no_cambian(cliente, db) -> None:
    _, ta = crear_admin(db)
    _, tb = crear_admin(db, "Julián", "Torres")
    pedir = lambda: cliente.post("/admin/descubrir/aprendido", headers=cabeceras(ta), json=MOTIVO)  # noqa: E731
    r = pedir()
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "APRENDIDO_NO_LISTO"
    _red(db)
    r = pedir()
    assert r.status_code == 202, r.text
    ruta = f"/admin/aprobaciones/{r.json()['aprobacion']}/aprobacion"
    assert cliente.post(ruta, headers=cabeceras(ta), json={}).status_code in (403, 409)  # quien lo pide no lo aprueba
    assert cliente.post(ruta, headers=cabeceras(tb), json={}).status_code == 200
    db.expire_all()
    prueba = db.scalars(select(PruebaOrden)).one()
    assert prueba.pesos == {**HOY, "red": 1} and prueba.pesos_de_hoy == HOY and prueba.parte_pb == 500
    x = _panel(cliente, ta)
    assert x["prueba"]["con_lo_aprendido"] is True and x["prueba"]["pesos"] == HOY
    assert {p["clave"]: p["valor"] for p in x["pesos"]} == HOY
    assert pedir().json()["error"]["codigo"] == "PRUEBA_EN_CURSO"
    assert cliente.post("/admin/descubrir/prueba/fin", headers=cabeceras(ta)).status_code == 200
    assert prueba_orden.activa(db) is None


def test_si_pierde_el_examen_antes_de_aprobarla_no_empieza(cliente, db) -> None:
    _, ta = crear_admin(db)
    _, tb = crear_admin(db, "Julián", "Torres")
    _red(db, hace=timedelta(hours=1))
    ap = cliente.post("/admin/descubrir/aprendido", headers=cabeceras(ta), json=MOTIVO).json()["aprobacion"]
    _red(db, sirve=False)
    r = cliente.post(f"/admin/aprobaciones/{ap}/aprobacion", headers=cabeceras(tb), json={})
    assert r.status_code == 409 and prueba_orden.activa(db) is None


def test_sin_permiso_no_la_pide(cliente, db) -> None:
    _, token = crear_usuario(db)
    assert cliente.post("/admin/descubrir/aprendido", headers=cabeceras(token), json=MOTIVO).status_code == 403


def test_la_prueba_de_los_pesos_dice_que_no_es_la_de_lo_aprendido(cliente, db) -> None:
    _, ta = crear_admin(db)
    usuario = crear_usuario(db)[0]
    _prueba(db, usuario, con_red=False)
    assert _panel(cliente, ta)["prueba"]["con_lo_aprendido"] is False
