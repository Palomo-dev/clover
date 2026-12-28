"""C20 y R26: preguntas públicas, respuesta del rifador, ocultamiento y moderación."""

from sqlalchemy import select

from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo.modelos import Motivo
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.social_contenido import preguntas
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, sesion_para
from tests.social_contenido.ayudas import crear_usuario_con_alias as crear_usuario
from tests.social_contenido.ayudas import moderador, rifa_en_venta

PREGUNTA = "¿La moto se entrega matriculada o hay que pagar la matrícula aparte?"


def _preguntar(cliente, token, rifa, texto=PREGUNTA):  # type: ignore[no-untyped-def]
    return cliente.post(f"/rifas/{rifa.codigo}/preguntas", headers=cabeceras(token), json={"texto": texto})


def test_preguntar_y_responder_en_publico(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    r = _preguntar(cliente, t_andres, rifa)
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["alias"] == "andres.m" and p["sin_respuesta_texto"] == "Sin respuesta todavía"
    assert p["mensaje"] == "Publicamos tu pregunta. Te avisamos cuando el rifador responda."
    pend = cliente.get("/rifador/preguntas", headers=cabeceras(t_rif)).json()
    assert (
        pend["conteos"] == {"pendientes": 1, "respondidas": 0, "ocultas": 0}
        and pend["items"][0]["codigo"] == p["codigo"]
    )
    resp = cliente.put(
        f"/rifador/preguntas/{p['codigo']}/respuesta",
        headers=cabeceras(t_rif),
        json={"texto": "Se entrega con matrícula y SOAT del primer año pagados."},
    )
    assert resp.status_code == 200 and resp.json()["mensaje"] == "Publicamos tu respuesta."
    publico = cliente.get(f"/rifas/{rifa.codigo}/preguntas").json()
    item = publico["items"][0]
    assert item["respuesta"]["rifador"] == "Motos del Valle S.A.S." and item["respuesta"]["etiqueta"] == "Rifador"
    assert publico["conteos"] == {"todas": 1, "respondidas": 1, "sin_responder": 0}
    assert publico["total_texto"] == "1 pregunta" and publico["abiertas"] is True
    editada = cliente.put(
        f"/rifador/preguntas/{p['codigo']}/respuesta",
        headers=cabeceras(t_rif),
        json={"texto": "Se entrega matriculada a nombre de quien gane."},
    )
    assert editada.json()["mensaje"] == "Editamos tu respuesta." and editada.json()["respuesta"]["editada"] is True
    assert cliente.get("/rifador/preguntas?estado=respondidas", headers=cabeceras(t_rif)).json()["conteos"] == {
        "pendientes": 0,
        "respondidas": 1,
        "ocultas": 0,
    }
    sin = cliente.get(f"/rifas/{rifa.codigo}/preguntas?filtro=sin_responder").json()
    assert sin["items"] == [] and sin["vacio"]["titulo"] == "Todas las preguntas tienen respuesta."


def test_texto_de_la_pregunta_se_valida_y_se_limpia(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t = crear_usuario(db)
    for texto, codigo in (
        ("¿Color?", "PREGUNTA_INVALIDA"),
        ("Escríbeme al 3001234567 para negociar la moto", "PREGUNTA_INVALIDA_CON_CONTACTO"),
        ("Págame por nequi y te reservo la moto", "PREGUNTA_INVALIDA_CON_CONTACTO"),
        ("Mira mi correo pepe@correo.com por favor", "PREGUNTA_INVALIDA_CON_CONTACTO"),
        ("x" * 281, "PREGUNTA_INVALIDA"),
    ):
        r = _preguntar(cliente, t, rifa, texto)
        assert r.status_code == 422 and r.json()["error"]["codigo"] == codigo, texto
    con_contacto = _preguntar(cliente, t, rifa, "Llámame al 300 123 4567 por favor").json()
    assert "Quita el teléfono, correo o enlace" in con_contacto["error"]["mensaje"]
    ok = _preguntar(cliente, t, rifa, "  ¿Tiene   garantía​ de fábrica?  ").json()
    assert ok["texto"] == "¿Tiene garantía de fábrica?"
    # El precio con puntos no es un teléfono.
    assert _preguntar(cliente, t, rifa, "¿El premio vale $ 32.000.000 de verdad?").status_code == 201


def test_preguntas_cerradas_con_las_ventas_y_bloqueos(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    cerrada = crear_rifa(db, rifador, estado=EstadoRifa.VENTAS_CERRADAS, cantidad=100, con_numeros=False)
    abierta = rifa_en_venta(db, rifador, con_numeros=False)
    laura, t_laura = crear_usuario(db)
    r = _preguntar(cliente, t_laura, cerrada)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PREGUNTAS_CERRADAS"
    lista = cliente.get(f"/rifas/{cerrada.codigo}/preguntas").json()
    assert lista["abiertas"] is False and lista["cerradas_texto"] == "Las preguntas se cerraron con las ventas."
    cliente.put(f"/bloqueos/{laura.codigo}", headers=cabeceras(t_rif))
    r = _preguntar(cliente, t_laura, abierta)
    assert r.status_code == 403 and "bloque" not in r.json()["error"]["mensaje"].lower()
    assert _preguntar(cliente, t_rif, abierta).status_code == 422  # no en su propia rifa
    borrador = crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR, cantidad=100)
    assert cliente.get(f"/rifas/{borrador.codigo}/preguntas").status_code == 404


def test_limite_de_preguntas_por_hora(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t = crear_usuario(db)
    for i in range(10):
        assert _preguntar(cliente, t, rifa, f"¿Pregunta número {i} sobre la entrega?").status_code == 201
    r = _preguntar(cliente, t, rifa, "¿Una pregunta más sobre la entrega?")
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADAS_PREGUNTAS"


def test_ocultar_por_el_rifador_y_por_moderacion(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t = crear_usuario(db)
    p1 = _preguntar(cliente, t, rifa, "¿Esta rifa es una estafa o qué?").json()
    p2 = _preguntar(cliente, t, rifa, "¿Qué día es el sorteo y con qué lotería?").json()
    r = cliente.post(
        f"/rifador/preguntas/{p1['codigo']}/ocultamiento", headers=cabeceras(t_rif), json={"motivo": "Ofensiva"}
    )
    assert r.status_code == 200 and r.json()["mensaje"] == "Ocultamos la pregunta. Queda registrado."
    publico = cliente.get(f"/rifas/{rifa.codigo}/preguntas").json()
    oculta = next(i for i in publico["items"] if i["codigo"] == p1["codigo"])
    assert oculta == {
        "codigo": p1["codigo"],
        "oculta": True,
        "texto_oculta": "Ocultamos esta pregunta porque incumplía las reglas.",
        "creada_en": None,
    }
    assert publico["conteos"]["sin_responder"] == 1
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "pregunta.ocultada")) is not None
    assert (
        cliente.put(
            f"/rifador/preguntas/{p1['codigo']}/respuesta", headers=cabeceras(t_rif), json={"texto": "Hola"}
        ).status_code
        == 409
    )
    # Un rifador ajeno no la toca.
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    assert cliente.post(f"/rifador/preguntas/{p2['codigo']}/ocultamiento", headers=cabeceras(t_otro)).status_code == 404
    # Moderación: motivo de la lista y permiso «reportes.sancionar».
    _, t_mod = moderador(db)
    _, t_fin = crear_usuario(db, ("finanzas",), "Paula", "Ríos")
    url = f"/admin/preguntas/{p2['codigo']}/ocultamiento"
    assert cliente.post(url, headers=cabeceras(t_fin), json={"motivo_codigo": "otro"}).status_code == 403
    assert cliente.post(url, headers=cabeceras(t_mod), json={"motivo_codigo": "otro"}).status_code == 422
    ok = cliente.post(
        url,
        headers=cabeceras(t_mod),
        json={"motivo_codigo": "no_relacionada", "motivo_detalle": "No es sobre la rifa."},
    )
    assert ok.status_code == 200
    assert cliente.delete(url, headers=cabeceras(t_mod)).json()["oculta"] is False


def test_respuesta_con_contacto_y_observacion_de_promesa(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t = crear_usuario(db)
    p = _preguntar(cliente, t, rifa).json()
    url = f"/rifador/preguntas/{p['codigo']}/respuesta"
    r = cliente.put(url, headers=cabeceras(t_rif), json={"texto": "Escríbeme a wa.me/573001234567"})
    assert r.status_code == 422 and r.json()["error"]["mensaje"] in (
        "Quita el enlace. Las respuestas públicas no pueden tener enlaces.",
        "Quita el número de teléfono. Las respuestas públicas no pueden tener datos de contacto.",
    )
    r = cliente.put(url, headers=cabeceras(t_rif), json={"texto": "Tranquila, ganar es fácil con nosotros."})
    assert r.status_code == 200 and "es una promesa" in r.json()["observacion"]


def test_contrato_para_otros_modulos(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t = crear_usuario(db)
    p = _preguntar(cliente, t, rifa, "¿Qué día es el sorteo y con qué lotería?").json()
    assert preguntas.contar_preguntas(db, rifa.id) == 1
    assert preguntas.pendientes_rifador(db, rifador.id) == 1
    preguntas.responder_automatico(db, p["codigo"], "El sorteo es el día indicado en la ficha, con su lotería.")
    db.commit()
    item = cliente.get(f"/rifas/{rifa.codigo}/preguntas").json()["items"][0]
    assert item["respuesta"]["etiqueta"] == "Respuesta automática"
    assert item["respuesta"]["pie"] == "La escribió el sistema con los datos de la rifa."
    assert preguntas.pendientes_rifador(db, rifador.id) == 0


def test_lista_publica_por_cursor(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t1 = crear_usuario(db)
    _, t2 = crear_usuario(db, nombres="Caro", apellidos="Gómez")
    codigos = [
        _preguntar(cliente, t1 if i % 2 else t2, rifa, f"¿Pregunta {i} sobre el premio?").json()["codigo"]
        for i in range(5)
    ]
    vistos: list[str] = []
    url = f"/rifas/{rifa.codigo}/preguntas?limite=2"
    while True:
        pag = cliente.get(url).json()
        vistos += [i["codigo"] for i in pag["items"]]
        if not pag["hay_mas"]:
            break
        url = f"/rifas/{rifa.codigo}/preguntas?limite=2&cursor={pag['siguiente_cursor']}"
    assert sorted(vistos) == sorted(codigos) and len(vistos) == 5


def test_deshacer_el_ocultamiento_y_reportar(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    codigo = _preguntar(cliente, t_andres, rifa).json()["codigo"]
    url = f"/rifador/preguntas/{codigo}/ocultamiento"
    assert cliente.post(url, headers=cabeceras(t_rif)).status_code == 200
    ocultas = cliente.get("/rifador/preguntas?estado=ocultas", headers=cabeceras(t_rif)).json()
    assert [p["codigo"] for p in ocultas["items"]] == [codigo] and ocultas["items"][0]["puedes_mostrarla"] is True
    assert ocultas["conteos"] == {"pendientes": 0, "respondidas": 0, "ocultas": 1}
    assert cliente.get("/rifador/preguntas?estado=ocultas", headers=cabeceras(t_otro)).json()["items"] == []
    for token in (t_otro, t_andres):
        assert cliente.delete(url, headers=cabeceras(token)).status_code in (403, 404)
    assert cliente.get(f"/rifas/{rifa.codigo}/preguntas").json()["items"][0].get("texto") is None
    assert cliente.delete(url, headers=cabeceras(t_rif)).status_code == 200
    assert cliente.get(f"/rifas/{rifa.codigo}/preguntas").json()["items"][0]["texto"] == PREGUNTA
    assert "pregunta.mostrada" in list(db.scalars(select(EventoAuditoria.accion)))
    # Reportar da un código RP-….
    r = cliente.post(
        "/reportes",
        headers=cabeceras(t_rif),
        json={"objeto_tipo": "pregunta", "objeto_id": codigo, "motivo_codigo": "acoso"},
    )
    assert r.status_code == 201 and r.json()["codigo"].startswith("RP-"), r.text


def test_lo_que_oculto_clover_no_lo_muestra_el_rifador(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    codigo = _preguntar(cliente, t_andres, rifa).json()["codigo"]
    motivo = db.scalar(select(Motivo.codigo).where(Motivo.lista == "ocultar_pregunta").order_by(Motivo.orden))
    preguntas.ocultar_por_moderacion(
        db, moderador(db)[0], codigo, {"motivo_codigo": motivo, "motivo_detalle": "Lleva datos de otra persona"}
    )
    r = cliente.delete(f"/rifador/preguntas/{codigo}/ocultamiento", headers=cabeceras(t_rif))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "OCULTA_POR_CLOVER"
    [p] = cliente.get("/rifador/preguntas?estado=ocultas", headers=cabeceras(t_rif)).json()["items"]
    assert p["puedes_mostrarla"] is False


def test_el_asistente_propone_solo_lo_que_sabe(cliente, db):
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _, t_comp = crear_usuario(db)

    def proponer(texto, token=t_rif):  # type: ignore[no-untyped-def]
        codigo = _preguntar(cliente, t_comp, rifa, texto).json()["codigo"]
        return cliente.post(f"/asistente/preguntas/{codigo}/sugerencia", headers=cabeceras(token))

    r = proponer("¿Cuándo es el sorteo?")
    assert r.status_code == 200, r.text
    assert r.json()["sugerencia"].startswith("El sorteo es el ") and "antes de publicar" in r.json()["aviso"]
    assert "misma probabilidad" in proponer("¿Qué número me recomiendas?").json()["sugerencia"]
    # Lo que no entiende o solo sabe quien rifa: nada, en vez de un texto de relleno.
    assert proponer("¿Trae los dos cascos y la alarma puesta?").json()["sugerencia"] is None
    # Proponer no publica.
    assert cliente.get("/rifador/preguntas", headers=cabeceras(t_rif)).json()["items"][0]["respuesta"] is None
    _, ajeno = crear_rifador(db)
    assert proponer("¿Cuánto vale el boleto?", ajeno).status_code == 404
