"""Probar otros pesos de Descubrir con una parte de las personas y compararlas con las demás."""

import uuid
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.catalogo.modelos import Parametro
from app.modulos.social_contenido import gustos, orden, prueba_orden
from app.modulos.social_contenido.modelos import Guardado, PersonaPruebaOrden, PruebaOrden, Vista
from tests.fabricas import cabeceras, crear_admin, crear_rifador, crear_usuario
from tests.social_contenido.ayudas import rifa_en_venta, video_directo

HOY = {"gusto": 35, "cierra_pronto": 15, "interesa": 15, "nueva": 15, "siguiendo": 10, "variedad": 10}
OTROS = {"gusto": 20, "cierra_pronto": 40, "interesa": 10, "nueva": 10, "siguiendo": 10, "variedad": 10}
MOTIVO = {"motivo_codigo": "comite_producto", "motivo_detalle": "Lo decidió el comité del lunes."}


def _pedir(cliente: Any, db: Any, pesos: dict[str, int] = OTROS) -> tuple[Any, str, str]:
    _, ta = crear_admin(db)
    _, tb = crear_admin(db, "Julián", "Torres")
    return cliente.post("/admin/descubrir/prueba", headers=cabeceras(ta), json={**MOTIVO, **pesos}), ta, tb


def _empezar(cliente: Any, db: Any, parte_pb: int = 500) -> tuple[PruebaOrden, str, str]:
    db.get(Parametro, "soc_prueba_orden_parte_pb").valor = parte_pb
    db.commit()
    r, ta, tb = _pedir(cliente, db)
    assert r.status_code == 202, r.text
    r = cliente.post(f"/admin/aprobaciones/{r.json()['aprobacion']}/aprobacion", headers=cabeceras(tb), json={})
    assert r.status_code == 200, r.text
    db.expire_all()
    return db.scalars(select(PruebaOrden)).one(), ta, tb


def _videos(db: Any, n: int = 3) -> list[Any]:
    salen = []
    for i in range(n):
        rifa = rifa_en_venta(db, crear_rifador(db)[0], categoria="Motos", con_numeros=False)
        rifa.cierre_ventas_en = reloj.ahora() + timedelta(days=2 + i * 20)
        db.commit()
        salen.append(video_directo(db, rifa, publicado_en=reloj.ahora() - timedelta(days=5)))
    return salen


def _feed(cliente: Any, token: str | None, extra: str = "") -> dict[str, Any]:
    r = cliente.get(f"/descubrir{extra}", headers=cabeceras(token) if token else {})
    assert r.status_code == 200, r.text
    return r.json()


def test_la_parte_es_del_tamano_que_se_pidio_y_no_cambia() -> None:
    prueba, gente = uuid.uuid4(), [uuid.uuid4() for _ in range(20_000)]
    dentro = [u for u in gente if prueba_orden.le_toca(prueba, u, 500)]
    assert 850 < len(dentro) < 1_150  # el 5 % de 20.000 son 1.000
    assert dentro == [u for u in gente if prueba_orden.le_toca(prueba, u, 500)]
    assert set(dentro) != {
        u for u in gente if prueba_orden.le_toca(uuid.uuid4(), u, 500)
    }  # cada prueba, otras personas


def test_la_piden_y_la_aprueban_dos_personas(cliente, db) -> None:
    mal, _, _ = _pedir(cliente, db, {**OTROS, "gusto": 50})
    assert mal.status_code == 422 and mal.json()["error"]["codigo"] == "PESOS_NO_SUMAN_100"
    assert _pedir(cliente, db, HOY)[0].json()["error"]["codigo"] == "SIN_CAMBIOS"
    prueba, ta, _ = _empezar(cliente, db)
    antes = cliente.get("/admin/descubrir", headers=cabeceras(ta)).json()
    assert antes["para_probar"] == {"parte_pb": 500, "dias": 14}
    assert prueba.parte_pb == 500 and prueba.pesos == OTROS and prueba.pesos_de_hoy == HOY
    assert prueba.termina_en - prueba.empezo_en == timedelta(days=14)
    panel = cliente.get("/admin/descubrir", headers=cabeceras(ta)).json()
    # Los pesos de todos siguen iguales.
    assert {p["clave"]: p["valor"] for p in panel["pesos"]} == HOY
    assert panel["prueba"]["estado"] == "activa" and panel["prueba"]["parte_pb"] == 500
    otra = cliente.post(
        "/admin/descubrir/prueba", headers=cabeceras(ta), json={**MOTIVO, **OTROS, "gusto": 10, "nueva": 20}
    )
    assert otra.status_code == 409 and otra.json()["error"]["codigo"] == "PRUEBA_EN_CURSO"


def test_a_quien_le_toca_ve_el_otro_orden_y_la_regla_lo_dice(cliente, db) -> None:
    _videos(db)
    laura, token = crear_usuario(db)
    otra, token_otra = crear_usuario(db)
    prueba, _, _ = _empezar(cliente, db, 10_000)
    con = _feed(cliente, token)
    assert "cierran pronto (40)" in con["regla"] and con["items"][0]["puntaje_partes"]["cierra_pronto"] == 40
    codigo = con["items"][0]["codigo"]
    assert "(40)" in cliente.get(f"/videos/{codigo}/por-que", headers=cabeceras(token)).json()["regla"]
    # Si la parte cambia, quien ya entró sigue igual; quien llega después va con las demás.
    prueba.parte_pb = 0
    db.commit()
    assert "(40)" in _feed(cliente, token)["regla"] and "(15)" in _feed(cliente, token_otra)["regla"]
    grupos = dict(db.execute(select(PersonaPruebaOrden.usuario_id, PersonaPruebaOrden.con_otros)).all())
    assert grupos == {laura.id: True, otra.id: False}


def test_sin_cuenta_o_sin_aprender_no_entra(cliente, db) -> None:
    _videos(db)
    _, token = crear_usuario(db)
    cliente.patch("/cuenta/gustos", headers=cabeceras(token), json={"aprender": False})
    _empezar(cliente, db, 10_000)
    assert "(15)" in _feed(cliente, None)["regla"] and "(15)" in _feed(cliente, token)["regla"]
    assert db.scalar(select(func.count()).select_from(PersonaPruebaOrden)) == 0


def test_la_lista_que_ya_empezo_sigue_con_sus_pesos(cliente, db) -> None:
    videos = _videos(db, 4)
    _, token = crear_usuario(db)
    _, ta, _ = _empezar(cliente, db, 10_000)
    uno = _feed(cliente, token, "?limite=2")
    r = cliente.post("/admin/descubrir/prueba/fin", headers=cabeceras(ta))
    assert r.status_code == 200 and r.json()["estado"] == "terminada", r.text
    dos = _feed(cliente, token, f"?limite=2&cursor={uno['siguiente_cursor']}")
    assert "(40)" in dos["regla"]
    salieron = [i["codigo"] for i in uno["items"] + dos["items"]]
    assert sorted(salieron) == sorted(v.codigo for v in videos)
    assert "(15)" in _feed(cliente, token)["regla"]  # al volver a abrir, los de todos


def _gente(db: Any, prueba: PruebaOrden, video: Any, con_otros: bool, n: int, completos: int, guardan: int) -> None:
    ahora = reloj.ahora()
    for i in range(n):
        u, _ = crear_usuario(db)
        db.add(PersonaPruebaOrden(prueba_id=prueba.id, usuario_id=u.id, con_otros=con_otros, entro_en=ahora))
        db.add(Vista(usuario_id=u.id, video_id=video.id, vista_en=ahora, segundos=600 if i < completos else 5))
        if i < guardan:
            db.add(Guardado(usuario_id=u.id, video_id=video.id, guardado_en=ahora))
    db.commit()


def test_compara_sin_exagerar_y_al_terminar_no_queda_quien_estuvo(cliente, db) -> None:
    video = _videos(db, 1)[0]
    prueba, ta, _ = _empezar(cliente, db)
    # Lo que alguien vio antes de entrar a la prueba no cuenta.
    vieja, _ = crear_usuario(db)
    db.add(Vista(usuario_id=vieja.id, video_id=video.id, vista_en=reloj.ahora() - timedelta(days=1), segundos=600))
    db.add(PersonaPruebaOrden(prueba_id=prueba.id, usuario_id=vieja.id, con_otros=True, entro_en=reloj.ahora()))
    db.commit()
    _gente(db, prueba, video, True, 20, completos=20, guardan=4)
    pocas = cliente.get("/admin/descubrir", headers=cabeceras(ta)).json()["prueba"]
    assert pocas["personas"] == {"hoy": 0, "prueba": 21}
    assert {m["lectura"] for m in pocas["medidas"]} == {"faltan_datos"}

    _gente(db, prueba, video, True, 100, completos=80, guardan=11)
    _gente(db, prueba, video, False, 120, completos=40, guardan=14)
    r = cliente.post("/admin/descubrir/prueba/fin", headers=cabeceras(ta)).json()
    medidas = {m["clave"]: m for m in r["medidas"]}
    assert medidas["hasta_el_final"]["lectura"] == "mejor"
    assert (medidas["hasta_el_final"]["hoy_pb"], medidas["hasta_el_final"]["prueba_pb"]) == (3_333, 8_333)
    assert medidas["guardaron"]["lectura"] == "igual"  # 12,4 % y 11,7 %: no alcanza para decir que cambió
    assert db.scalar(select(func.count()).select_from(PersonaPruebaOrden)) == 0
    # El resultado queda para consultarlo.
    assert cliente.get("/admin/descubrir", headers=cabeceras(ta)).json()["prueba"]["medidas"] == r["medidas"]
    assert cliente.post("/admin/descubrir/prueba/fin", headers=cabeceras(ta)).status_code == 409


@pytest.mark.parametrize("caso", ["tiempo", "cambio_de_pesos"])
def test_se_termina_sola(cliente, db, caso) -> None:
    prueba, ta, tb = _empezar(cliente, db)
    assert prueba_orden.cerrar(db) == 0
    if caso == "tiempo":
        prueba.termina_en = reloj.ahora() - timedelta(minutes=1)
        db.commit()
        assert prueba_orden.cerrar(db) == 1
    else:
        nuevos = {**HOY, "gusto": 30, "variedad": 15}
        r = cliente.post("/admin/descubrir/pesos", headers=cabeceras(ta), json={**MOTIVO, **nuevos})
        ap = r.json()["aprobacion"]
        assert cliente.post(f"/admin/aprobaciones/{ap}/aprobacion", headers=cabeceras(tb), json={}).status_code == 200
    db.expire_all()
    assert db.scalars(select(PruebaOrden)).one().motivo_fin == caso
    assert orden.pesos_para(db, None) == pytest.approx(orden.pesos(db))


def test_al_eliminar_la_cuenta_sale_de_la_prueba(cliente, db) -> None:
    _videos(db, 1)
    laura, token = crear_usuario(db)
    _empezar(cliente, db)
    _feed(cliente, token)
    gustos.al_eliminar_cuenta(db, {"usuario_id": str(laura.id)})
    db.commit()
    assert db.scalar(select(func.count()).select_from(PersonaPruebaOrden)) == 0


def test_solo_quien_puede_la_propone_o_la_termina(cliente, db) -> None:
    _, token = crear_usuario(db)
    for ruta in ("/admin/descubrir/prueba", "/admin/descubrir/prueba/fin"):
        assert cliente.post(ruta, headers=cabeceras(token), json={**MOTIVO, **OTROS}).status_code == 403
