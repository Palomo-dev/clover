"""Grupos (C26, C27, R25) y canal de la rifa (C28, R24)."""

from typing import Any

from app.core import eventos
from app.core.db import nueva_sesion
from app.modulos.rifas.modelos import EstadoRifa
from tests.social_mensajes.ayudas import (
    abrir,
    comprador,
    enviar,
    escenario_rifa,
    fijar_parametro,
    h,
    relaciones_falsas,
)


def _grupo(cliente: Any, token: str, **k: Any) -> Any:
    return cliente.post("/grupos", json={"nombre": "Moteros de Medellín", **k}, headers=h(token))


def test_crear_invitar_aceptar_y_escribir(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    caro, t_caro = comprador(db, "caro.g")
    r = _grupo(cliente, t_laura, descripcion="Para hablar de motos", invitar=[str(andres.id), caro.codigo])
    assert r.status_code == 201, r.text
    g = r.json()
    assert g["mi_rol"] == "creador" and g["miembros"] == 1
    assert [i["invitado"] for i in g["invitaciones"]] == [True, True]
    assert g["enlace"]["activo"] is True and g["enlace"]["codigo"]
    ficha = cliente.get(f"/conversaciones/{g['id']}", headers=h(t_laura)).json()
    assert ficha["miembros"] == 1 and ficha["foto_url"] is None
    # Nadie entra sin aceptar: Andrés todavía no lee el chat.
    assert cliente.get(f"/conversaciones/{g['id']}/mensajes", headers=h(t_andres)).status_code == 404
    inv = cliente.get("/grupos/invitaciones", headers=h(t_andres)).json()["items"]
    assert inv[0]["nombre"] == "Moteros de Medellín" and inv[0]["invitado_por"]["nombre"] == "laura.r"
    assert cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(t_andres)).status_code == 200
    # Caro rechaza.
    assert cliente.post(f"/grupos/{g['id']}/invitacion/rechazo", headers=h(t_caro)).status_code == 204
    assert cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(t_caro)).status_code == 404
    textos = [
        m["texto"] for m in cliente.get(f"/conversaciones/{g['id']}/mensajes", headers=h(t_laura)).json()["items"]
    ]
    assert textos[0].startswith("Creaste el grupo. Invitaste a andres.m y caro.g")
    assert textos[-1] == "laura.r agregó a andres.m."
    m = enviar(cliente, t_andres, g["id"], "¿Alguien más compró en la de la MT-03? escríbanme al 3001234567")
    assert m.status_code == 201 and "[teléfono oculto]" in m.json()["texto"]
    fila = next(
        f
        for f in cliente.get("/mensajes/bandeja?filtro=grupos", headers=h(t_laura)).json()["items"]
        if f["id"] == g["id"]
    )
    assert fila["vista_previa"].startswith("andres.m: ¿Alguien más compró") and fila["miembros"] == 2
    miembros = cliente.get(f"/grupos/{g['id']}/miembros", headers=h(t_laura)).json()["items"]
    assert [(x["nombre"], x["rol"]) for x in miembros] == [("laura.r", "creador"), ("andres.m", "miembro")]
    assert cliente.get("/grupos", headers=h(t_laura)).json()["items"][0]["etiqueta_rol"] == "Creado por ti"


def test_entrar_por_enlace_y_enlace_nuevo(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    juan, t_juan = comprador(db, "juanpa.88")
    g = _grupo(cliente, t_laura).json()
    cod = g["enlace"]["codigo"]
    vista = cliente.get(f"/grupos/enlace/{cod}", headers=h(t_juan)).json()
    assert vista["nombre"] == "Moteros de Medellín" and vista["ya_eres_miembro"] is False
    # Sin enlace ni invitación no entra.
    assert cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(t_juan)).status_code == 404
    # Con el enlace pide entrar: hasta que lo acepten no lee nada.
    r = cliente.post(f"/grupos/{g['id']}/union", json={"enlace": cod}, headers=h(t_juan))
    assert r.status_code == 200 and r.json()["mi_estado"] == "solicitado"
    assert cliente.get(f"/conversaciones/{g['id']}/mensajes", headers=h(t_juan)).status_code == 404
    aceptar = f"/grupos/{g['id']}/solicitudes/{juan.id}/aceptacion"
    assert cliente.post(aceptar, headers=h(t_laura)).status_code == 200
    # Otro enlace: el anterior deja de servir.
    nuevo = cliente.post(f"/grupos/{g['id']}/enlace", headers=h(t_laura)).json()["enlace"]
    assert nuevo != cod
    assert cliente.get(f"/grupos/enlace/{cod}", headers=h(t_juan)).status_code == 404
    # Solo administradores ven y cambian el enlace.
    assert cliente.get(f"/grupos/{g['id']}", headers=h(t_juan)).json()["enlace"] is None
    assert cliente.post(f"/grupos/{g['id']}/enlace", headers=h(t_juan)).status_code == 403


def test_invitar_respeta_privacidad_y_no_invita_rifadores(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    andres, _ = comprador(db, "andres.m")
    pablo, _ = comprador(db, "pablo.c")
    with relaciones_falsas() as rel:
        rel.no_reciben.add(pablo.id)
        g = _grupo(cliente, e["t_laura"], invitar=[str(andres.id), str(pablo.id), str(e["rifador"].id)]).json()
    razones = {i["usuario"]: i["razon"] for i in g["invitaciones"]}
    assert razones[str(andres.id)] is None
    assert razones[str(pablo.id)] == "no_recibe_invitaciones"
    assert razones[str(e["rifador"].id)] == "no_recibe_invitaciones"


def test_nombre_con_contacto_limite_de_grupos_y_validaciones(cliente: Any, db: Any) -> None:
    _, t = comprador(db, "laura.r")
    r = cliente.post("/grupos", json={"nombre": "Ve"}, headers=h(t))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOMBRE_CORTO"
    r = cliente.post("/grupos", json={"nombre": "Motos 300 123 4567"}, headers=h(t))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOMBRE_CON_CONTACTO"
    r = cliente.post("/grupos", json={"nombre": "Rifas en rifas.com"}, headers=h(t))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOMBRE_CON_CONTACTO"
    fijar_parametro(db, "grupos_creados_maximo", 2)
    assert _grupo(cliente, t).status_code == 201
    assert _grupo(cliente, t).status_code == 201
    r = _grupo(cliente, t)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "LIMITE_GRUPOS"
    datos = cliente.get("/grupos", headers=h(t)).json()
    assert datos["creados"] == 2 and datos["maximo"] == 2


def test_quitar_salir_roles_y_ex_miembro(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    caro, t_caro = comprador(db, "caro.g")
    g = _grupo(cliente, t_laura, invitar=[str(andres.id), str(caro.id)]).json()
    for t in (t_andres, t_caro):
        cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(t))
    # Un miembro no quita a nadie; el creador nombra administrador a Andrés y él puede quitar.
    assert cliente.delete(f"/grupos/{g['id']}/miembros/{caro.id}", headers=h(t_andres)).status_code == 403
    assert (
        cliente.patch(
            f"/grupos/{g['id']}/miembros/{andres.id}", json={"rol": "administrador"}, headers=h(t_laura)
        ).status_code
        == 200
    )
    assert (
        cliente.delete(f"/grupos/{g['id']}/miembros/{laura.id}", headers=h(t_andres)).status_code == 403
    )  # al creador no
    enviar(cliente, t_caro, g["id"], "antes de irme")
    assert cliente.delete(f"/grupos/{g['id']}/miembros/{caro.id}", headers=h(t_andres)).status_code == 204
    # Caro ve el historial hasta que la quitaron, pero no escribe ni ve lo nuevo.
    enviar(cliente, t_laura, g["id"], "después")
    vista = cliente.get(f"/conversaciones/{g['id']}", headers=h(t_caro)).json()
    assert vista["puede_escribir"] is False and vista["razon"] == "ya_no_eres_miembro"
    textos = [m["texto"] for m in cliente.get(f"/conversaciones/{g['id']}/mensajes", headers=h(t_caro)).json()["items"]]
    assert "antes de irme" in textos and "después" not in textos
    r = enviar(cliente, t_caro, g["id"], "hola")
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "YA_NO_ERES_MIEMBRO"
    # Quitada: no vuelve por enlace; sí si la invitan otra vez.
    cod = cliente.get(f"/grupos/{g['id']}", headers=h(t_laura)).json()["enlace"]["codigo"]
    assert cliente.post(f"/grupos/{g['id']}/union", json={"enlace": cod}, headers=h(t_caro)).status_code == 403
    cliente.post(f"/grupos/{g['id']}/invitaciones", json={"usuarios": [str(caro.id)]}, headers=h(t_laura))
    assert cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(t_caro)).status_code == 200
    # Andrés sale.
    assert cliente.post(f"/grupos/{g['id']}/salida", headers=h(t_andres)).status_code == 204
    assert cliente.get(f"/grupos/{g['id']}/miembros", headers=h(t_andres)).status_code == 404
    # El creador sale y el grupo no queda sin quien lo administre.
    assert cliente.post(f"/grupos/{g['id']}/salida", headers=h(t_laura)).status_code == 204
    assert cliente.get(f"/grupos/{g['id']}", headers=h(t_caro)).json()["mi_rol"] == "creador"


def test_rifas_compartidas_en_el_grupo(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    andres, t_andres = comprador(db, "andres.m")
    g = _grupo(cliente, e["t_laura"], invitar=[str(andres.id)]).json()
    cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(t_andres))
    r = cliente.post(f"/grupos/{g['id']}/rifas", json={"rifa_codigo": e["rifa"].codigo}, headers=h(t_andres))
    assert r.status_code == 201, r.text
    assert r.json()["tipo"] == "rifa" and r.json()["rifa"]["codigo"] == e["rifa"].codigo
    rifas = cliente.get(f"/grupos/{g['id']}/rifas", headers=h(e["t_laura"])).json()["items"]
    assert rifas[0]["compartida_por"] == "andres.m" and rifas[0]["vendidos"] == 1
    assert rifas[0]["mis_boletos"] == ["0427"]
    # Una rifa en borrador no se comparte.
    from tests.fabricas import crear_rifa

    borrador = crear_rifa(db, e["rifador"], estado=EstadoRifa.BORRADOR)
    assert (
        cliente.post(f"/grupos/{g['id']}/rifas", json={"rifa_codigo": borrador.codigo}, headers=h(t_andres)).status_code
        == 404
    )


def test_canal_solo_lectura_para_quien_compro(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    _curioso, t_curioso = comprador(db, "curioso")
    canal = cliente.get(f"/rifas/{e['rifa'].codigo}/canal", headers=h(e["t_laura"]))
    assert canal.status_code == 200, canal.text
    c = canal.json()
    assert c["tipo"] == "canal" and c["solo_lectura"] is True and c["puede_escribir"] is False
    assert c["razon"] == "canal_solo_lectura" and c["compradores"] == 1
    # Quien no compró no lo ve.
    assert cliente.get(f"/rifas/{e['rifa'].codigo}/canal", headers=h(t_curioso)).status_code == 404
    assert cliente.get(f"/conversaciones/{c['id']}/mensajes", headers=h(t_curioso)).status_code == 404
    # El comprador no puede escribir, ni por la ruta de mensajes ni por la del rifador.
    r = enviar(cliente, e["t_laura"], c["id"], "¿Cuándo llega la moto?")
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CANAL_SOLO_LECTURA"
    r = cliente.post(
        f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades", json={"texto": "hola"}, headers=h(e["t_laura"])
    )
    assert r.status_code == 404
    # El rifador publica; Laura lo lee; el rifador ve «Lo vieron».
    r = cliente.post(
        f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades",
        json={"texto": "Llegó la moto a nuestra sede en Cali.", "titulo": "Llegó la moto"},
        headers=h(e["t_rif"]),
    )
    assert r.status_code == 201, r.text
    nov = r.json()
    assert nov["tipo"] == "novedad" and nov["titulo"] == "Llegó la moto"
    items = cliente.get(f"/conversaciones/{c['id']}/mensajes", headers=h(e["t_laura"])).json()["items"]
    assert items[-1]["texto"] == "Llegó la moto a nuestra sede en Cali."
    assert "lo_vieron" not in items[-1]
    vistos = cliente.get(f"/conversaciones/{c['id']}/mensajes", headers=h(e["t_rif"])).json()["items"]
    assert vistos[-1]["lo_vieron"] == 0
    cliente.post(f"/conversaciones/{c['id']}/lectura", json={}, headers=h(e["t_laura"]))
    vistos = cliente.get(f"/conversaciones/{c['id']}/mensajes", headers=h(e["t_rif"])).json()["items"]
    assert vistos[-1]["lo_vieron"] == 1
    # Borrar la novedad.
    assert (
        cliente.delete(
            f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades/{nov['id']}", headers=h(e["t_rif"])
        ).status_code
        == 204
    )
    assert cliente.get(f"/conversaciones/{c['id']}/mensajes", headers=h(e["t_laura"])).json()["items"] == []


def test_novedad_con_telefono_o_enlace_se_rechaza(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    url = f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades"
    r = cliente.post(url, json={"texto": "Escríbanme al 300 123 4567 para apartar"}, headers=h(e["t_rif"]))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOVEDAD_CON_CONTACTO"
    r = cliente.post(url, json={"texto": "Paguen aquí: nequi punto me / moto"}, headers=h(e["t_rif"]))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOVEDAD_CON_ENLACE"
    r = cliente.post(url, json={"texto": "x" * 501}, headers=h(e["t_rif"]))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOVEDAD_MUY_LARGA"
    r = cliente.post(
        url, json={"texto": "Van 640 de 1.000 boletos. El sorteo es el 15/01/2027 a las 23:00."}, headers=h(e["t_rif"])
    )
    assert r.status_code == 201


def test_clover_publica_en_el_canal_y_lo_cierra_al_liquidar(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    c = cliente.get(f"/rifas/{e['rifa'].codigo}/canal", headers=h(e["t_laura"])).json()
    base = {"rifa_codigo": e["rifa"].codigo, "rifa_id": str(e["rifa"].id), "rifador_id": str(e["rifador"].id)}
    with nueva_sesion() as s:
        eventos.publicar(s, "rifa.estado_cambiado", {**base, "desde": "en_venta", "hacia": "ventas_cerradas"})
        eventos.publicar(
            s,
            "sorteo.confirmado",
            {
                "sorteo_id": "x",
                "rifa_codigo": e["rifa"].codigo,
                "rifa_id": str(e["rifa"].id),
                "numero_ganador": 427,
                "resultado": {"numero": "5427"},
            },
        )
        s.commit()
    items = cliente.get(f"/conversaciones/{c['id']}/mensajes", headers=h(e["t_laura"])).json()["items"]
    assert items[0]["tipo"] == "dato_clover" and items[0]["titulo"] == "Ventas cerradas"
    assert items[0]["texto"].startswith("Ventas cerradas: 1 de 1.000 boletos.")
    assert items[0]["autor"]["nombre"] == "Clover"
    assert items[1]["titulo"] == "Resultado del sorteo" and "Gana el boleto N.º 0427" in items[1]["texto"]
    with nueva_sesion() as s:
        eventos.publicar(s, "rifa.estado_cambiado", {**base, "desde": "premio_entregado", "hacia": "liquidada"})
        s.commit()
    r = cliente.post(
        f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades", json={"texto": "Gracias"}, headers=h(e["t_rif"])
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CANAL_CERRADO"
    # Se sigue leyendo.
    assert cliente.get(f"/conversaciones/{c['id']}/mensajes", headers=h(e["t_laura"])).status_code == 200


def test_el_canal_aparece_en_la_bandeja_del_comprador(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    cliente.post(
        f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades",
        json={"texto": "Empezamos la venta."},
        headers=h(e["t_rif"]),
    )
    filas = cliente.get("/mensajes/bandeja?filtro=canales", headers=h(e["t_laura"])).json()["items"]
    assert len(filas) == 1 and filas[0]["nombre"] == "Moto Yamaha MT-03 2027" and filas[0]["no_leidos"] == 1
    assert filas[0]["vista_previa"] == "Empezamos la venta."
    _ = abrir  # (otras pruebas abren chats)


def test_limite_de_novedades_y_enlace_largo(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    fijar_parametro(db, "novedades_por_dia", 2)
    url = f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades"
    for i in range(2):
        assert cliente.post(url, json={"texto": f"Novedad {i}"}, headers=h(e["t_rif"])).status_code == 201
    r = cliente.post(url, json={"texto": "Una más"}, headers=h(e["t_rif"]))
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADAS_NOVEDADES"
    g = cliente.post("/grupos", json={"nombre": "Moteros de Medellín"}, headers=h(e["t_laura"])).json()
    assert len(g["enlace"]["codigo"]) >= 8
