"""R20, R21 y reglas de la capa social sobre videos: rifa en venta, revisión previa, retiro al cerrar ventas."""

from datetime import timedelta

from sqlalchemy import select, text

from app.core import reloj
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.social_contenido import videos
from app.modulos.social_contenido.modelos import EstadoVideo, OrigenRetiro, Video, Vista
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, vender
from tests.social_contenido.ayudas import (
    PNG,
    datos_video,
    enviar_video,
    escenario,
    moderador,
    subir_archivo,
    video_directo,
)


def test_subir_video_queda_en_revision_con_autorizacion_de_la_rifa(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa)
    assert v["estado"] == "en_revision"
    assert v["codigo"].startswith("VD-")
    assert v["rifa"]["autorizacion"] == "Res. 0000 de 2026"
    assert v["titulo"] == "Enviamos tu video a revisión"
    assert v["metricas"] is None  # sin cifras hasta que se publique
    fila = db.scalar(select(Video).where(Video.codigo == v["codigo"]))
    assert fila.vence_en - fila.recibido_en == timedelta(hours=24)


def test_un_video_sin_aprobar_no_se_ve_ni_en_el_feed_ni_en_el_detalle(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa)
    _, t_comp = crear_usuario(db)
    assert cliente.get(f"/videos/{v['codigo']}", headers=cabeceras(t_comp)).status_code == 404
    assert cliente.get(f"/videos/{v['codigo']}/contenido", headers=cabeceras(t_comp)).status_code == 404
    assert cliente.get("/descubrir", headers=cabeceras(t_comp)).json()["items"] == []
    # El dueño sí ve su archivo (vista previa de R21).
    assert cliente.get(f"/videos/{v['codigo']}/contenido", headers=cabeceras(token)).status_code == 200


def test_no_se_sube_video_de_rifa_que_no_esta_en_venta(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    for estado in (EstadoRifa.AUTORIZADA, EstadoRifa.VENTAS_CERRADAS, EstadoRifa.EN_REVISION):
        rifa = crear_rifa(db, rifador, estado=estado, cantidad=100)
        ref = subir_archivo(cliente, token)
        r = cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref))
        assert r.status_code == 409, estado
        assert r.json()["error"]["codigo"] == "RIFA_NO_EN_VENTA"


def test_no_se_sube_video_de_rifa_ajena(cliente, db) -> None:
    _, _, rifa = escenario(db)
    _, token_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    ref = subir_archivo(cliente, token_otro)
    r = cliente.post("/rifador/videos", headers=cabeceras(token_otro), json=datos_video(rifa, ref))
    assert r.status_code == 404


def test_validaciones_del_archivo_y_del_texto(cliente, db) -> None:
    _, token, rifa = escenario(db)
    ref = subir_archivo(cliente, token)
    casos = [
        ({"ancho": 1920, "alto": 1080}, "VIDEO_HORIZONTAL"),
        ({"duracion_segundos": 102}, "VIDEO_LARGO"),
        ({"duracion_segundos": 9}, "VIDEO_CORTO"),
        ({"texto": "Escríbeme al 300 123 4567 y te cuento"}, "TEXTO_VIDEO_INVALIDO_CON_CONTACTO"),
        ({"texto": "Compra en www.mirifa.com"}, "TEXTO_VIDEO_INVALIDO_CON_CONTACTO"),
        ({"texto": "x" * 151}, "TEXTO_VIDEO_INVALIDO"),
        ({"archivo_ref": "moto.mp4"}, "ARCHIVO_INVALIDO"),
    ]
    for cambio, codigo in casos:
        r = cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref, **cambio))
        assert r.status_code == 422, (cambio, r.text)
        assert r.json()["error"]["codigo"] == codigo, cambio
    assert (
        "01:42"
        in cliente.post(
            "/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref, duracion_segundos=102)
        ).json()["error"]["mensaje"]
    )
    # Un archivo de otro propósito (foto) no sirve como video.
    foto = subir_archivo(cliente, token, PNG, proposito="foto_premio", nombre="f.png")
    r = cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, foto))
    assert r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"


def test_el_mismo_archivo_no_se_envia_dos_veces(cliente, db) -> None:
    _, token, rifa = escenario(db)
    ref = subir_archivo(cliente, token)
    assert cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref)).status_code == 201
    r = cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "VIDEO_YA_ENVIADO"


def test_revision_previa_marca_promesas_y_escasez_falsa_y_sube_el_riesgo(cliente, db) -> None:
    _, token, rifa = escenario(db)
    r = cliente.post(
        "/rifador/videos/revision-previa",
        headers=cabeceras(token),
        json={
            "rifa_codigo": rifa.codigo,
            "texto": "Aquí gana seguro el que se anima. ¡Últimos boletos!",
            "duracion_segundos": 28,
            "ancho": 1080,
            "alto": 1920,
        },
    )
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    estados = {c["clave"]: c["estado"] for c in cuerpo["chequeos"]}
    assert estados["sin_promesas"] == "no_cumple"
    assert estados["sin_escasez_falsa"] == "no_cumple"  # quedan 100 de 100: no es verdad
    assert estados["fecha_y_precio"] == "no_cumple"
    assert estados["sin_efectivo"] == "no_aplica"
    assert cuerpo["titulo"] == "Revisión previa: 3 cosas por revisar"
    assert "puede equivocarse" in cuerpo["pie"]
    assert db.scalar(select(Video.id)) is None  # no guarda nada
    v = enviar_video(cliente, token, rifa, texto="Aquí gana seguro el que se anima.")
    assert db.scalar(select(Video.riesgo).where(Video.codigo == v["codigo"])) == "alto"


def test_ultimos_boletos_es_valido_si_es_verdad(cliente, db) -> None:
    _rifador, token, rifa = escenario(db)
    comprador, _ = crear_usuario(db)
    vender(db, rifa, list(range(95)), comprador)  # quedan 5 de 100 (5 %)
    r = cliente.post(
        "/rifador/videos/revision-previa",
        headers=cabeceras(token),
        json={
            "rifa_codigo": rifa.codigo,
            "texto": "Últimos boletos de la moto. Sorteo con la Lotería de Medellín.",
            "duracion_segundos": 28,
            "ancho": 1080,
            "alto": 1920,
        },
    )
    estados = {c["clave"]: c["estado"] for c in r.json()["chequeos"]}
    assert estados["sin_escasez_falsa"] == "cumple"


def test_aprobado_se_ve_y_al_cerrar_ventas_se_retira_solo_por_el_evento(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa)
    _, t_mod = moderador(db)
    assert cliente.post(f"/admin/videos/{v['codigo']}/aprobacion", headers=cabeceras(t_mod)).status_code == 200
    _, t_comp = crear_usuario(db)
    feed = cliente.get("/descubrir", headers=cabeceras(t_comp)).json()
    assert [i["codigo"] for i in feed["items"]] == [v["codigo"]]
    assert feed["items"][0]["autorizacion"] == "Res. 0000 de 2026"
    # Cierre de ventas por el núcleo: publica rifa.estado_cambiado y este módulo retira el video.
    db.refresh(rifa)
    ciclo.cambiar_estado(db, rifa, EstadoRifa.VENTAS_CERRADAS, motivo="prueba")
    db.commit()
    db.expire_all()
    fila = db.scalar(select(Video).where(Video.codigo == v["codigo"]))
    assert fila.estado == EstadoVideo.RETIRADO
    assert fila.retiro_origen == OrigenRetiro.SISTEMA
    assert cliente.get(f"/videos/{v['codigo']}", headers=cabeceras(t_comp)).status_code == 404
    r21 = cliente.get(f"/rifador/videos/{v['codigo']}", headers=cabeceras(token)).json()
    assert r21["estado_texto"] == "Retirado"
    assert "cerraron las ventas" in r21["motivo"]


def test_aunque_falle_el_evento_la_lectura_no_muestra_y_el_trabajo_retira(cliente, db) -> None:
    _, _, rifa = escenario(db)
    v = video_directo(db, rifa)
    _, t_comp = crear_usuario(db)
    assert len(cliente.get("/descubrir", headers=cabeceras(t_comp)).json()["items"]) == 1
    # La rifa cambia de estado sin pasar por el ciclo (sin evento).
    db.execute(text("UPDATE rifas SET estado = 'ventas_cerradas' WHERE id = :i"), {"i": rifa.id})
    db.commit()
    assert cliente.get("/descubrir", headers=cabeceras(t_comp)).json()["items"] == []
    assert cliente.get(f"/videos/{v.codigo}", headers=cabeceras(t_comp)).status_code == 404
    assert videos.retirar_videos_sin_venta(db) == 1
    db.expire_all()
    assert db.get(Video, v.id).estado == EstadoVideo.RETIRADO
    assert videos.retirar_videos_sin_venta(db) == 0  # idempotente


def test_el_rifador_retira_su_video_o_cancela_el_envio(cliente, db) -> None:
    _, token, rifa = escenario(db)
    en_rev = enviar_video(cliente, token, rifa)
    publicado = video_directo(db, rifa)
    r = cliente.post(f"/rifador/videos/{en_rev['codigo']}/retiro", headers=cabeceras(token))
    assert r.status_code == 200 and r.json()["mensaje"] == "Cancelamos el envío."
    assert r.json()["motivo"].startswith("Cancelaste el envío")
    r = cliente.post(f"/rifador/videos/{publicado.codigo}/retiro", headers=cabeceras(token))
    assert r.json()["mensaje"] == "Retiramos el video." and r.json()["motivo"].startswith("Lo retiraste")
    assert cliente.post(f"/rifador/videos/{publicado.codigo}/retiro", headers=cabeceras(token)).status_code == 409
    _, otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    assert cliente.post(f"/rifador/videos/{en_rev['codigo']}/retiro", headers=cabeceras(otro)).status_code == 404


def test_mis_videos_con_estados_conteos_metricas_y_cursor(cliente, db) -> None:
    _rifador, token, rifa = escenario(db)
    ahora = reloj.ahora()
    publicados = [video_directo(db, rifa, recibido_en=ahora - timedelta(minutes=10 - i)) for i in range(3)]
    video_directo(db, rifa, estado=EstadoVideo.EN_REVISION, recibido_en=ahora)
    comprador, _ = crear_usuario(db)
    db.add(Vista(usuario_id=comprador.id, video_id=publicados[0].id, vista_en=ahora - timedelta(hours=1)))
    db.commit()
    vender(db, rifa, [1, 2], comprador)
    pag1 = cliente.get("/rifador/videos?limite=2", headers=cabeceras(token)).json()
    assert pag1["conteos"] == {"todos": 4, "en_revision": 1, "publicado": 3, "rechazado": 0, "retirado": 0}
    assert pag1["hay_mas"] is True and len(pag1["items"]) == 2
    assert pag1["items"][0]["estado"] == "en_revision"  # más reciente primero
    pag2 = cliente.get(f"/rifador/videos?limite=2&cursor={pag1['siguiente_cursor']}", headers=cabeceras(token)).json()
    codigos = [i["codigo"] for i in pag1["items"] + pag2["items"]]
    assert len(codigos) == len(set(codigos)) == 4 and pag2["hay_mas"] is False
    primero = next(i for i in pag1["items"] + pag2["items"] if i["codigo"] == publicados[0].codigo)
    assert primero["metricas"]["vistas"] == 1
    assert primero["metricas"]["boletos_vendidos"] == 2
    assert pag1["resumen_mes"]["boletos_vendidos"] == 2
    filtrado = cliente.get("/rifador/videos?estado=rechazado", headers=cabeceras(token)).json()
    assert filtrado["items"] == [] and filtrado["vacio"]["titulo"] == "No tienes videos rechazados."
    assert cliente.get("/rifador/videos?cursor=inventado.123", headers=cabeceras(token)).status_code == 422


def test_atribucion_de_ventas_al_ultimo_video_visto_en_24_horas(cliente, db) -> None:
    _, _token, rifa = escenario(db)
    ahora = reloj.ahora()
    v1 = video_directo(db, rifa)
    v2 = video_directo(db, rifa)
    a, _ = crear_usuario(db)
    b, _ = crear_usuario(db)
    db.add_all(
        [
            Vista(usuario_id=a.id, video_id=v1.id, vista_en=ahora - timedelta(hours=3)),
            Vista(usuario_id=a.id, video_id=v2.id, vista_en=ahora - timedelta(hours=1)),  # el último se lleva la venta
            Vista(usuario_id=b.id, video_id=v1.id, vista_en=ahora - timedelta(hours=30)),  # fuera de las 24 horas
        ]
    )
    db.commit()
    vender(db, rifa, [7], a)
    vender(db, rifa, [8], b)
    met = videos.metricas(db, [v1.id, v2.id])
    assert met[v1.id]["boletos_vendidos"] == 0
    assert met[v2.id]["boletos_vendidos"] == 1
    assert met[v1.id]["vistas"] == 2


def test_solo_rifadores_suben_videos(cliente, db) -> None:
    _, _, rifa = escenario(db)
    _, t_comp = crear_usuario(db)
    r = cliente.post("/rifador/videos", headers=cabeceras(t_comp), json=datos_video(rifa, "ARC-X"))
    assert r.status_code == 403
    assert cliente.get("/rifador/videos").status_code == 401


def test_reglas_y_rifas_en_venta_para_el_selector(cliente, db) -> None:
    _, token, rifa = escenario(db)
    r = cliente.get("/rifador/videos/reglas", headers=cabeceras(token)).json()
    assert [x["codigo"] for x in r["rifas_en_venta"]] == [rifa.codigo]
    assert r["limites"]["duracion_maxima"] == 60
    assert r["sin_rifas_en_venta"] is None
    _, otro = crear_rifador(db, nombre_titular="Sin Rifas S.A.S.")
    assert cliente.get("/rifador/videos/reglas", headers=cabeceras(otro)).json()["sin_rifas_en_venta"]


def test_el_titulo_del_video_es_opcional_y_pasa_los_mismos_filtros(cliente, db):
    _rifador, token, rifa = escenario(db)
    sin = enviar_video(cliente, token, rifa, titulo_video="  ")
    assert sin["titulo_video"] is None
    con = enviar_video(cliente, token, rifa, titulo_video="  La Yamaha   por dentro ")
    assert con["titulo_video"] == "La Yamaha por dentro"
    ref = subir_archivo(cliente, token)
    for titulo, codigo in (
        ("Escríbeme al 300 123 4567", "TITULO_VIDEO_INVALIDO_CON_CONTACTO"),
        ("x" * 81, "TITULO_VIDEO_INVALIDO"),
    ):
        r = cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref, titulo_video=titulo))
        assert r.status_code == 422 and r.json()["error"]["codigo"] == codigo, r.text
    # Una promesa en el título cuenta igual que en el texto.
    r = cliente.post(
        "/rifador/videos/revision-previa",
        headers=cabeceras(token),
        json=datos_video(rifa, ref, titulo_video="Ganas seguro"),
    )
    assert {c["clave"]: c["estado"] for c in r.json()["chequeos"]}["sin_promesas"] == "no_cumple"
    _, t = moderador(db)
    panel = cliente.get(f"/admin/videos/{con['codigo']}", headers=cabeceras(t)).json()
    assert "La Yamaha por dentro" in str(panel)
