"""A13 · Moderación de videos: orden por riesgo, rechazo con motivo, aprobar con hallazgo, deshacer, toma y permisos."""

from datetime import timedelta

from sqlalchemy import select

from app.core import reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.social_contenido.modelos import EstadoVideo, Riesgo, Video
from tests.fabricas import cabeceras, crear_fiscalizador, crear_rifa, crear_usuario, ir_a
from tests.social_contenido.ayudas import enviar_video, escenario, moderador, video_directo

RECHAZO = {
    "motivos": ["promesas_ganar", "escasez_falsa"],
    "nota_rifador": "Quita «gana seguro» de la voz y del texto. Lo demás cumple las reglas.",
    "nota_interna": "Tercer video con promesas.",
}


def test_cola_ordenada_por_riesgo_y_luego_por_vencimiento_con_cursor(cliente, db) -> None:
    _, _, rifa = escenario(db)
    ahora = reloj.ahora()
    bajo_viejo = video_directo(
        db, rifa, EstadoVideo.EN_REVISION, riesgo=Riesgo.BAJO, recibido_en=ahora - timedelta(hours=20)
    )
    alto_nuevo = video_directo(
        db, rifa, EstadoVideo.EN_REVISION, riesgo=Riesgo.ALTO, recibido_en=ahora - timedelta(hours=1)
    )
    alto_viejo = video_directo(
        db, rifa, EstadoVideo.EN_REVISION, riesgo=Riesgo.ALTO, recibido_en=ahora - timedelta(hours=5)
    )
    medio = video_directo(
        db, rifa, EstadoVideo.EN_REVISION, riesgo=Riesgo.MEDIO, recibido_en=ahora - timedelta(hours=2)
    )
    video_directo(db, rifa)  # publicado: no está en «por revisar»
    _, t_mod = moderador(db)
    p1 = cliente.get("/admin/videos?limite=2", headers=cabeceras(t_mod)).json()
    p2 = cliente.get(f"/admin/videos?limite=2&cursor={p1['siguiente_cursor']}", headers=cabeceras(t_mod)).json()
    orden = [i["codigo"] for i in p1["items"] + p2["items"]]
    assert orden == [alto_viejo.codigo, alto_nuevo.codigo, medio.codigo, bajo_viejo.codigo]
    assert p2["hay_mas"] is False
    assert p1["resumen"]["por_revisar"] == 4 and p1["resumen"]["riesgo_alto"] == 2
    assert p1["resumen"]["texto"].startswith("4 por revisar · 2 riesgo alto · 1 riesgo medio · 1 riesgo bajo")
    solo_alto = cliente.get("/admin/videos?riesgo=alto", headers=cabeceras(t_mod)).json()["items"]
    assert {i["codigo"] for i in solo_alto} == {alto_viejo.codigo, alto_nuevo.codigo}
    todos = cliente.get("/admin/videos?pestana=todos", headers=cabeceras(t_mod)).json()["items"]
    assert len(todos) == 5


def test_filtro_por_chequeo_y_busqueda(cliente, db) -> None:
    _, token, rifa = escenario(db)
    con_promesa = enviar_video(cliente, token, rifa, texto="Aquí gana seguro el que se anima. Sorteo pronto.")
    limpio = enviar_video(cliente, token, rifa)
    _, t_mod = moderador(db)
    items = cliente.get("/admin/videos?chequeo=sin_promesas", headers=cabeceras(t_mod)).json()["items"]
    assert [i["codigo"] for i in items] == [con_promesa["codigo"]]
    assert items[0]["riesgo"] == "alto"
    for clave in ("sin_efectivo", "solo_adultos"):
        r = cliente.get(f"/admin/videos?chequeo={clave}", headers=cabeceras(t_mod))
        assert r.status_code == 200 and r.json()["items"] == []
    por_codigo = cliente.get(f"/admin/videos?q={limpio['codigo']}", headers=cabeceras(t_mod)).json()["items"]
    assert [i["codigo"] for i in por_codigo] == [limpio["codigo"]]


def test_rechazo_exige_motivos_de_la_lista_y_nota_de_20(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa)
    _, t_mod = moderador(db)
    url = f"/admin/videos/{v['codigo']}/rechazo"
    sin_motivo = cliente.post(url, headers=cabeceras(t_mod), json={**RECHAZO, "motivos": []})
    assert sin_motivo.status_code == 422 and sin_motivo.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    nota_corta = cliente.post(url, headers=cabeceras(t_mod), json={**RECHAZO, "nota_rifador": "Muy corta"})
    assert nota_corta.status_code == 422
    inventado = cliente.post(url, headers=cabeceras(t_mod), json={**RECHAZO, "motivos": ["inventado"]})
    assert inventado.json()["error"]["codigo"] == "MOTIVO_DESCONOCIDO"
    r = cliente.post(url, headers=cabeceras(t_mod), json=RECHAZO)
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "rechazado" and "Queda en la bitácora" in r.json()["mensaje"]
    mio = cliente.get(f"/rifador/videos/{v['codigo']}", headers=cabeceras(token)).json()
    assert mio["estado_texto"] == "Rechazado" and mio["motivo"] == RECHAZO["nota_rifador"]
    assert "Tercer video" not in str(mio)  # la nota interna no le llega al rifador
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "video.rechazado")) is not None
    assert cliente.post(url, headers=cabeceras(t_mod), json=RECHAZO).status_code == 409


def test_aprobar_con_un_chequeo_que_no_cumple_pide_motivo(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa, texto="Aquí gana seguro el que se anima. Sorteo pronto.")
    _, t_mod = moderador(db)
    url = f"/admin/videos/{v['codigo']}/aprobacion"
    r = cliente.post(url, headers=cabeceras(t_mod))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CONFIRMACION_REQUERIDA"
    r = cliente.post(
        url,
        headers=cabeceras(t_mod),
        json={"motivo_codigo": "hallazgo_no_aplica", "motivo_detalle": "Es una cita de un cliente, no una promesa."},
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "publicado"
    assert r.json()["decision"]["motivo_aprobacion"]["codigo"] == "hallazgo_no_aplica"


def test_no_se_aprueba_si_la_rifa_ya_no_esta_en_venta(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa)
    rifa.estado = EstadoRifa.VENTAS_CERRADAS
    db.commit()
    _, t_mod = moderador(db)
    detalle = cliente.get(f"/admin/videos/{v['codigo']}", headers=cabeceras(t_mod)).json()
    assert detalle["puede_aprobar"] is False
    assert "solo se publican para rifas en venta" in detalle["aviso"]
    assert {c["clave"]: c["estado"] for c in detalle["chequeos"]}["rifa_en_venta"] == "no_cumple"
    r = cliente.post(f"/admin/videos/{v['codigo']}/aprobacion", headers=cabeceras(t_mod))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_NO_EN_VENTA"


def test_deshacer_la_aprobacion_solo_dentro_de_10_segundos_y_por_quien_aprobo(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v1 = enviar_video(cliente, token, rifa)
    v2 = enviar_video(cliente, token, rifa)
    _, t_mod = moderador(db)
    _, t_otro = moderador(db, "Andrea", "Gómez")
    for v in (v1, v2):
        assert cliente.post(f"/admin/videos/{v['codigo']}/aprobacion", headers=cabeceras(t_mod)).status_code == 200
    assert (
        cliente.post(f"/admin/videos/{v1['codigo']}/aprobacion/deshacer", headers=cabeceras(t_otro)).status_code == 409
    )
    r = cliente.post(f"/admin/videos/{v1['codigo']}/aprobacion/deshacer", headers=cabeceras(t_mod))
    assert r.status_code == 200 and r.json()["estado"] == "en_revision"
    ir_a(reloj.ahora() + timedelta(seconds=11))
    r = cliente.post(f"/admin/videos/{v2['codigo']}/aprobacion/deshacer", headers=cabeceras(t_mod))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "DESHACER_VENCIDO"


def test_video_tomado_por_otra_persona_no_se_decide(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa)
    _, t_a = moderador(db)
    _, t_b = moderador(db, "Andrea", "Gómez")
    assert cliente.post(f"/admin/videos/{v['codigo']}/toma", headers=cabeceras(t_a)).json()["responsable"]["soy_yo"]
    visto_b = cliente.get(f"/admin/videos/{v['codigo']}", headers=cabeceras(t_b)).json()
    assert visto_b["puede_decidir"] is False and "está revisando este video" in visto_b["aviso"]
    r = cliente.post(f"/admin/videos/{v['codigo']}/aprobacion", headers=cabeceras(t_b))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "VIDEO_EN_REVISION_POR_OTRA_PERSONA"
    # A los 30 minutos la toma vence.
    ir_a(reloj.ahora() + timedelta(minutes=31))
    assert cliente.post(f"/admin/videos/{v['codigo']}/aprobacion", headers=cabeceras(t_b)).status_code == 200


def test_permisos_del_panel(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = enviar_video(cliente, token, rifa)
    _, t_fisc = crear_fiscalizador(db)
    _, t_comp = crear_usuario(db)
    _, t_fin = crear_usuario(db, ("finanzas",), "Paula", "Ríos")
    assert cliente.get("/admin/videos", headers=cabeceras(t_fisc)).status_code == 200  # lee
    r = cliente.post(f"/admin/videos/{v['codigo']}/aprobacion", headers=cabeceras(t_fisc))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    assert cliente.get("/admin/videos", headers=cabeceras(t_comp)).status_code == 403
    assert cliente.get("/admin/videos", headers=cabeceras(t_fin)).status_code == 403
    # El fiscalizador puede ver el archivo del video (videos.ver por fiscalización), un comprador no.
    assert cliente.get(f"/videos/{v['codigo']}/contenido", headers=cabeceras(t_fisc)).status_code == 200


def test_retiro_por_moderacion_con_motivo(cliente, db) -> None:
    _, token, rifa = escenario(db)
    v = video_directo(db, rifa)
    _, t_mod = moderador(db)
    r = cliente.post(
        f"/admin/videos/{v.codigo}/retiro",
        headers=cabeceras(t_mod),
        json={
            "motivo_codigo": "reportes_compradores",
            "motivo_detalle": "Tres reportes por promesas de ganar en la voz.",
        },
    )
    assert r.status_code == 200, r.text
    mio = cliente.get(f"/rifador/videos/{v.codigo}", headers=cabeceras(token)).json()
    assert mio["motivo"].startswith("Lo retiró el equipo de Clover")


def test_territorio_de_la_rifa(cliente, db) -> None:
    rifador, _, publicada = escenario(db)
    rifa = crear_rifa(db, rifador, estado="aprobada")
    admin, t_admin = crear_usuario(db, ("administrador",), "Andrea", "Gómez")
    assert (
        cliente.get(f"/admin/rifas/{rifa.codigo}/territorio", headers=cabeceras(t_admin)).json()["alcance"]
        == "nacional"
    )
    malo = cliente.put(
        f"/admin/rifas/{rifa.codigo}/territorio",
        headers=cabeceras(t_admin),
        json={"alcance": "departamental", "departamentos": ["Antioquia"]},
    )
    assert malo.status_code == 422
    ok = cliente.put(
        f"/admin/rifas/{rifa.codigo}/territorio",
        headers=cabeceras(t_admin),
        json={"alcance": "departamental", "departamentos": ["05", "05"], "fuente": "Res. local"},
    )
    assert ok.status_code == 200 and ok.json()["departamentos"] == ["05"]
    assert ok.json()["lugar"]["texto"] == "Antioquia" and ok.json()["fuente"] == "Res. local"
    municipal = cliente.put(
        f"/admin/rifas/{rifa.codigo}/territorio",
        headers=cabeceras(t_admin),
        json={"alcance": "municipal", "municipios": ["05266", "05001"]},
    )
    assert municipal.status_code == 200 and municipal.json()["municipios"] == ["05001", "05266"]
    assert municipal.json()["departamentos"] == ["05"] and municipal.json()["editable"] is True
    # Publicada: el lugar donde se vende ya no cambia.
    tarde = cliente.put(
        f"/admin/rifas/{publicada.codigo}/territorio",
        headers=cabeceras(t_admin),
        json={"alcance": "departamental", "departamentos": ["05"]},
    )
    assert tarde.status_code == 409 and tarde.json()["error"]["codigo"] == "LUGAR_CONGELADO"
    _, t_mod = moderador(db)
    assert (
        cliente.put(
            f"/admin/rifas/{rifa.codigo}/territorio", headers=cabeceras(t_mod), json={"alcance": "nacional"}
        ).status_code
        == 403
    )
    _ = (admin, Video)
