"""«Para qué te gustan»: lo que se dice en los videos cuenta, se explica y se quita.
Y la prueba de lo aprendido de todos, desde el panel."""

from datetime import timedelta
from typing import Any

from sqlalchemy import select

from app.modulos.social_contenido import gustos, prueba_orden, red_gustos
from app.modulos.social_contenido.modelos import PruebaOrden, VideoContenido
from tests.fabricas import cabeceras, crear_admin, crear_usuario
from tests.social_contenido.test_prueba_orden import HOY, MOTIVO
from tests.social_contenido.test_red_gustos import _prueba, _red, _ve, _videos

TRABAJAR = {"tipo": "tema", "codigo": "trabajar", "nombre": "Para trabajar"}
PORQUE = "Porque te gustan los premios para trabajar"


def _mira(cliente: Any, h: dict[str, str], videos: list[Any], segundos: int = 30) -> None:
    for v in videos:
        r = cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": segundos})
        assert r.status_code in (200, 204), r.text


def _gustos(cliente: Any, h: dict[str, str]) -> dict[str, Any]:
    return cliente.get("/cuenta/gustos", headers=h).json()


def test_entre_dos_motos_sale_primero_la_que_sirve_para_lo_suyo_y_lo_explica(cliente, db) -> None:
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


def test_con_dos_videos_o_sin_alcanzar_a_oirlo_no_saca_conclusiones(cliente, db) -> None:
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


def test_quitar_un_tema_borrar_y_apagar(cliente, db) -> None:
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


def test_lo_que_quito_tampoco_lo_usa_lo_aprendido_de_todos(db) -> None:
    usuario = crear_usuario(db)[0]
    _red(db)
    _ve(db, usuario, _videos(db, ["Motos"] * 3, ["trabajar"] * 3), 1.0)
    _ve(db, usuario, _videos(db, ["Viajes"] * 3, ["viajar"] * 3), 0.0)
    si, no = _videos(db, ["Celulares"] * 2, ["trabajar", "viajar"])
    a, b = red_gustos.para(db, usuario.id, [si.id, no.id])
    assert a > b
    for tema in ("trabajar", "viajar"):
        gustos.quitar_detalle(db, usuario, "tema", tema)
    a, b = red_gustos.para(db, usuario.id, [si.id, no.id])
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
