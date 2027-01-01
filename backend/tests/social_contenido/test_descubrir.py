"""C17 y C18: orden del feed con datos conocidos, cursor, vistos, territorio, bloqueos, guardados y compartidos."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.archivos.modelos import Archivo
from app.modulos.rifas.modelos import RifaLugar
from app.modulos.social_contenido.modelos import Descarte, EstadoVideo, Seguimiento, Vista
from tests.fabricas import cabeceras, crear_rifador, crear_usuario, sesion_para
from tests.social_contenido.ayudas import rifa_en_venta, video_directo


def _escenario_feed(db):  # type: ignore[no-untyped-def]
    """Cuatro videos con puntajes conocidos para Laura (interés «motos», sigue a R2)."""
    ahora = reloj.ahora()
    r1, _ = crear_rifador(db, nombre_titular="Motos del Valle S.A.S.")
    r2, _ = crear_rifador(db, nombre_titular="Hogar Bogotá S.A.S.")
    r3, _ = crear_rifador(db, nombre_titular="Motos Norte S.A.S.")
    laura, token = crear_usuario(db)
    laura.intereses = ["motos"]
    db.add(Seguimiento(seguidor_id=laura.id, seguido_id=r2.id))
    db.commit()

    def rifa(rifador, categoria, dias):  # type: ignore[no-untyped-def]
        x = rifa_en_venta(db, rifador, categoria=categoria, con_numeros=False)
        x.fecha_sorteo = ahora + timedelta(days=dias)
        x.cierre_ventas_en = x.fecha_sorteo - timedelta(hours=1)
        db.commit()
        return x

    # le gusta 35 × 0,6321 = 22,12 · cierra en 6,96 días 15 × 23,04/27 = 12,80 · nueva 15 · variedad 10 → 59,92
    va = video_directo(db, rifa(r1, "Motos", 7), publicado_en=ahora - timedelta(hours=1))
    # nada suyo, pero sigue a R2: 10 · cambia de rifador y de categoría: 10 → 20
    vb = video_directo(db, rifa(r2, "Hogar y muebles", 60), publicado_en=ahora - timedelta(days=14))
    # nada suyo; cambia solo de categoría: 5
    vc = video_directo(db, rifa(r1, "Celulares", 33.5), publicado_en=ahora - timedelta(days=7))
    # le gusta 22,12 · cambia solo de rifador 5 → 27,12
    vd = video_directo(db, rifa(r3, "Motos", 100), publicado_en=ahora - timedelta(days=30))
    return laura, token, (va, vb, vc, vd), (r1, r2, r3)


def test_orden_del_feed_con_datos_conocidos(cliente, db) -> None:
    _, token, (va, vb, vc, vd), _ = _escenario_feed(db)
    r = cliente.get("/descubrir", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    assert [i["codigo"] for i in items] == [va.codigo, vd.codigo, vb.codigo, vc.codigo]
    esperados = [59.92, 27.12, 20, 5]
    for item, esperado in zip(items, esperados, strict=True):
        assert item["puntaje"] == pytest.approx(esperado, abs=0.01), item["codigo"]
    assert items[0]["puntaje_partes"] == pytest.approx(
        {"gusto": 22.12, "cierra_pronto": 12.80, "interesa": 0, "nueva": 15, "siguiendo": 0, "variedad": 10}, abs=0.01
    )
    assert items[0]["por_que"][0] == "Porque te gustan las motos"
    assert items[2]["puntaje_partes"]["siguiendo"] == 10
    assert items[2]["por_que"] == [f"Sigues a {items[2]['rifador']['nombre']}"]


def test_el_cursor_recorre_todo_sin_repetir_ni_saltar(cliente, db) -> None:
    _, token, (va, vb, vc, vd), _ = _escenario_feed(db)
    vistos: list[str] = []
    url = "/descubrir?limite=1"
    for _ in range(6):
        pag = cliente.get(url, headers=cabeceras(token)).json()
        vistos += [i["codigo"] for i in pag["items"]]
        if not pag["hay_mas"]:
            break
        url = f"/descubrir?limite=1&cursor={pag['siguiente_cursor']}"
    assert vistos == [va.codigo, vd.codigo, vb.codigo, vc.codigo]
    # El cursor de un listado no sirve para otro.
    otro = cliente.get(
        f"/descubrir?pestana=siguiendo&cursor={pag['siguiente_cursor'] or 'x.y'}", headers=cabeceras(token)
    )
    assert otro.status_code == 422


def test_sin_sesion_ordena_por_cierre_novedad_y_variedad(cliente, db) -> None:
    _, _, (va, vb, vc, vd), _ = _escenario_feed(db)
    items = cliente.get("/descubrir").json()["items"]
    codigos = [i["codigo"] for i in items]
    assert codigos[:2] == [va.codigo, vb.codigo]
    assert set(codigos[2:]) == {vc.codigo, vd.codigo}  # empatados: cuál va antes cambia
    assert items[0]["puntaje"] == pytest.approx(37.80, abs=0.01)
    assert items[0]["rifador"]["lo_sigo"] is False


def test_lo_visto_se_repite_despues_de_lo_nuevo_y_lo_descartado_no(cliente, db) -> None:
    laura, token, (va, vb, vc, vd), _ = _escenario_feed(db)
    h = cabeceras(token)

    def feed() -> list[str]:
        return [i["codigo"] for i in cliente.get("/descubrir", headers=h).json()["items"]]

    for _ in range(2):  # idempotente
        r = cliente.post(f"/videos/{va.codigo}/vistas", headers=h, json={"segundos": 12})
        assert r.status_code == 200 and r.json()["vistas"] == 1
    assert cliente.put(f"/videos/{vd.codigo}/no-me-interesa", headers=h).status_code == 200
    # El que ya vio era el primero: ahora sale después de los que no ha visto.
    assert feed() == [vb.codigo, vc.codigo, va.codigo]
    assert db.scalar(select(Vista.segundos).where(Vista.usuario_id == laura.id)) == 12
    assert db.scalar(select(Descarte.video_id).where(Descarte.usuario_id == laura.id)) == vd.id
    for v in (vb, vc):
        cliente.post(f"/videos/{v.codigo}/vistas", headers=h)
    # Con todo visto vuelve el orden de siempre, y sigue sin salir el descartado.
    assert feed()[0] == va.codigo and set(feed()) == {va.codigo, vb.codigo, vc.codigo}


def test_lo_visto_tambien_se_recorre_por_paginas_sin_repetir(cliente, db) -> None:
    _, token, videos, _ = _escenario_feed(db)
    h = cabeceras(token)
    for v in videos[:2]:
        cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": 20})
    salen, url = [], "/descubrir?limite=1"
    for _ in range(6):
        pag = cliente.get(url, headers=h).json()
        salen += [i["codigo"] for i in pag["items"]]
        if not pag["hay_mas"]:
            break
        url = f"/descubrir?limite=1&cursor={pag['siguiente_cursor']}"
    assert len(salen) == 4 and set(salen) == {v.codigo for v in videos}
    assert set(salen[:2]) == {v.codigo for v in videos[2:]}


def test_pestana_siguiendo(cliente, db) -> None:
    _laura, token, (_va, vb, _vc, _vd), (_r1, _r2, _r3) = _escenario_feed(db)
    items = cliente.get("/descubrir?pestana=siguiendo", headers=cabeceras(token)).json()["items"]
    assert [i["codigo"] for i in items] == [vb.codigo]
    assert items[0]["rifador"]["lo_sigo"] is True
    _, t_nuevo = crear_usuario(db)
    vacio = cliente.get("/descubrir?pestana=siguiendo", headers=cabeceras(t_nuevo)).json()
    assert vacio["vacio"]["titulo"] == "Aún no sigues a ningún rifador"
    assert cliente.get("/descubrir?pestana=siguiendo").status_code == 401


def test_territorio_autorizado(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    v = video_directo(db, rifa)
    rifa.tipo_lugar = "departamento"
    db.add(RifaLugar(rifa_id=rifa.id, codigo="05"))
    db.commit()
    _, token = crear_usuario(db, municipio=None)
    assert cliente.get("/descubrir", headers=cabeceras(token)).json()["items"] == []  # no se sabe dónde está
    assert len(cliente.get("/descubrir?departamento=05", headers=cabeceras(token)).json()["items"]) == 1
    assert len(cliente.get("/descubrir?municipio=05001", headers=cabeceras(token)).json()["items"]) == 1
    assert cliente.get("/descubrir?departamento=11", headers=cabeceras(token)).json()["items"] == []
    # Con `todas` sale, marcada; y un video abierto por su enlace se ve desde cualquier lugar.
    fuera = cliente.get("/descubrir?departamento=11&todas=true", headers=cabeceras(token)).json()["items"]
    assert [i["rifa"]["puede_comprar_aqui"] for i in fuera] == [False]
    assert fuera[0]["rifa"]["lugar"]["texto"] == "Antioquia"
    lejos = cliente.get(f"/videos/{v.codigo}?departamento=11", headers=cabeceras(token))
    assert lejos.status_code == 200 and lejos.json()["rifa"]["puede_comprar_aqui"] is False
    cerca = cliente.get(f"/videos/{v.codigo}?departamento=05", headers=cabeceras(token))
    assert cerca.json()["rifa"]["puede_comprar_aqui"] is True
    assert cliente.get("/descubrir?departamento=Antioquia").status_code == 422
    # Sin decir dónde está, cuenta el municipio de su registro (Medellín).
    _, registrada = crear_usuario(db)
    assert len(cliente.get("/descubrir", headers=cabeceras(registrada)).json()["items"]) == 1
    guardar = cliente.put(f"/videos/{v.codigo}/guardado", headers=cabeceras(registrada))
    assert guardar.status_code == 200
    assert len(cliente.get("/cuenta/guardados", headers=cabeceras(registrada)).json()["items"]) == 1
    de_lejos = "/cuenta/guardados?municipio=11001"
    assert cliente.get(de_lejos, headers=cabeceras(registrada)).json()["items"] == []
    assert len(cliente.get(f"{de_lejos}&todas=true", headers=cabeceras(registrada)).json()["items"]) == 1


def test_videos_de_quien_me_bloqueo_o_bloquee_no_salen(cliente, db) -> None:
    laura, token, (va, vb, vc, _vd), (r1, _r2, r3) = _escenario_feed(db)
    t_r1 = sesion_para(db, r1)
    assert cliente.put(f"/bloqueos/{laura.codigo}", headers=cabeceras(t_r1)).status_code == 200
    codigos = [i["codigo"] for i in cliente.get("/descubrir", headers=cabeceras(token)).json()["items"]]
    assert va.codigo not in codigos and vc.codigo not in codigos
    assert cliente.get(f"/videos/{va.codigo}", headers=cabeceras(token)).status_code == 404
    # Laura bloquea a R3: tampoco ve sus videos.
    assert cliente.put(f"/bloqueos/{r3.codigo}", headers=cabeceras(token)).status_code == 200
    codigos = [i["codigo"] for i in cliente.get("/descubrir", headers=cabeceras(token)).json()["items"]]
    assert codigos == [vb.codigo]


def test_guardar_compartir_y_mis_guardados(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    v = video_directo(db, rifa)
    _, token = crear_usuario(db)
    for _ in range(2):
        assert cliente.put(f"/videos/{v.codigo}/guardado", headers=cabeceras(token)).json()["guardado"] is True
    assert cliente.get(f"/videos/{v.codigo}", headers=cabeceras(token)).json()["guardado"] is True
    guardados = cliente.get("/cuenta/guardados", headers=cabeceras(token)).json()
    assert [i["codigo"] for i in guardados["items"]] == [v.codigo]
    c = cliente.post(f"/videos/{v.codigo}/compartidos").json()
    assert c["texto"].startswith("Mira esta rifa en Clover: Moto Yamaha MT-03 2027. Boleto: $ 80.000. Sorteo:")
    assert c["enlace"] == f"/rifas/{rifa.codigo}"
    assert cliente.delete(f"/videos/{v.codigo}/guardado", headers=cabeceras(token)).json()["guardado"] is False
    assert cliente.get("/cuenta/guardados", headers=cabeceras(token)).json()["items"] == []
    assert cliente.put(f"/videos/{v.codigo}/guardado").status_code == 401


def test_guardar_una_rifa_con_o_sin_video(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    sin_video = rifa_en_venta(db, rifador, con_numeros=False)
    con_video = rifa_en_venta(db, rifador, con_numeros=False)
    v = video_directo(db, con_video)
    _, token = crear_usuario(db)
    h = cabeceras(token)
    mias = lambda: cliente.get("/cuenta/rifas-guardadas", headers=h).json()["items"]  # noqa: E731
    videos = lambda: [i["codigo"] for i in cliente.get("/cuenta/guardados", headers=h).json()["items"]]  # noqa: E731
    for _ in range(2):
        assert cliente.put(f"/rifas/{sin_video.codigo}/guardada", headers=h).json()["guardada"] is True
    assert mias() == [sin_video.codigo]
    # Guardar la rifa guarda su video y al revés: es la misma marca en el catálogo y en Descubrir.
    cliente.put(f"/rifas/{con_video.codigo}/guardada", headers=h)
    assert videos() == [v.codigo] and cliente.get(f"/videos/{v.codigo}", headers=h).json()["guardado"] is True
    cliente.delete(f"/videos/{v.codigo}/guardado", headers=h)
    assert mias() == [sin_video.codigo]
    cliente.put(f"/videos/{v.codigo}/guardado", headers=h)
    assert set(mias()) == {sin_video.codigo, con_video.codigo}
    assert cliente.delete(f"/rifas/{con_video.codigo}/guardada", headers=h).json()["guardada"] is False
    assert videos() == [] and mias() == [sin_video.codigo]
    assert cliente.put(f"/rifas/{sin_video.codigo}/guardada").status_code == 401
    assert cliente.put("/rifas/RF-99999/guardada", headers=h).status_code == 404


def test_contenido_del_video_con_rango(cliente, db) -> None:
    from tests.social_contenido.ayudas import MP4, enviar_video, escenario, moderador

    _, t_rif, rifa = escenario(db)
    v = enviar_video(cliente, t_rif, rifa)
    _, t_mod = moderador(db)
    cliente.post(f"/admin/videos/{v['codigo']}/aprobacion", headers=cabeceras(t_mod))
    completo = cliente.get(f"/videos/{v['codigo']}/contenido")
    assert completo.status_code == 200 and completo.content == MP4
    assert completo.headers["content-type"] == "video/mp4" and completo.headers["accept-ranges"] == "bytes"
    parte = cliente.get(f"/videos/{v['codigo']}/contenido", headers={"Range": "bytes=4-11"})
    assert parte.status_code == 206 and parte.content == MP4[4:12]
    assert parte.headers["content-range"] == f"bytes 4-11/{len(MP4)}"
    assert cliente.get(f"/videos/{v['codigo']}/contenido", headers={"Range": "bytes=9999-"}).status_code == 416
    # Si el archivo se perdió del almacén, 404 y no un error del servidor.
    db.scalar(select(Archivo).where(Archivo.proposito == "video_contenido")).ruta_interna = f"2026/01/01/{'0' * 32}.mp4"
    db.commit()
    assert cliente.get(f"/videos/{v['codigo']}/contenido").status_code == 404


def test_opciones_de_intereses(cliente, db) -> None:
    usuario, token = crear_usuario(db)
    usuario.intereses = ["motos", "celulares"]
    db.commit()
    r = cliente.get("/descubrir/intereses", headers=cabeceras(token)).json()
    elegidas = {o["nombre"] for o in r["opciones"] if o["elegida"]}
    assert elegidas == {"Motos", "Tecnología"}
    assert r["elegidas_texto"] == "2 elegidas"
    assert r["opciones"][0]["nombre"] == "Motos"
    assert cliente.get("/descubrir/intereses").json()["elegidas"] == 0


def test_un_video_en_revision_o_rechazado_no_se_ve_aunque_su_rifa_este_en_venta(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    for estado in (EstadoVideo.EN_REVISION, EstadoVideo.RECHAZADO, EstadoVideo.RETIRADO):
        v = video_directo(db, rifa, estado=estado)
        assert cliente.get(f"/videos/{v.codigo}").status_code == 404
    assert cliente.get("/descubrir").json()["items"] == []
