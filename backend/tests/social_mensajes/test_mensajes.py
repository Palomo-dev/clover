"""Conversaciones uno a uno, envío con filtro, cursor, leído, bandeja, límites y acceso (C24, C25, R22, R23)."""

from typing import Any

from sqlalchemy import select

from app.core import proveedores
from app.modulos.social_mensajes.modelos import Intento, Mensaje
from tests.fabricas import crear_rifador
from tests.social_mensajes.ayudas import (
    abrir,
    comprador,
    enviar,
    escenario_rifa,
    escuchar,
    fijar_parametro,
    h,
    relaciones_falsas,
    subir_foto,
)


def test_comprador_abre_chat_con_el_rifador_con_la_rifa_a_la_vista(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    assert conv["creada"] is True
    assert conv["tipo"] == "rifador"
    assert conv["contraparte"]["nombre"] == "Motos del Valle S.A.S."
    assert conv["contraparte"]["verificado"] is True
    assert conv["rifa"]["codigo"] == e["rifa"].codigo
    assert conv["rifa"]["mis_boletos"] == ["0427"]
    assert conv["puede_escribir"] is True
    assert "teléfonos" in conv["aviso_seguridad"]
    # Abrir de nuevo devuelve la misma conversación.
    otra = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    assert otra["id"] == conv["id"] and otra["creada"] is False
    # El rifador la ve con la contraparte y «1 boleto de esta rifa» (R23).
    r = cliente.get(f"/conversaciones/{conv['id']}", headers=h(e["t_rif"]))
    assert r.status_code == 200
    assert r.json()["soy_rifador"] is True
    assert r.json()["boletos_de_la_contraparte"] == 1


def test_el_filtro_oculta_para_las_dos_personas_y_guarda_el_original_solo_en_el_servidor(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    with escuchar("mensaje.filtrado") as filtrados, escuchar("mensaje.recibido") as recibidos:
        r = enviar(cliente, e["t_rif"], conv["id"], "Si quieres más detalles, escríbeme al 300 123 4567")
    assert r.status_code == 201, r.text
    m = r.json()
    assert "300" not in m["texto"] and "[teléfono oculto]" in m["texto"]
    assert m["fragmentos"][0]["tipo"] == "telefono"
    assert m["avisos"][0]["texto"].startswith("Ocultamos un número de teléfono")
    assert m["aviso_remitente"] and "No enviamos el teléfono" in m["aviso_remitente"][0]
    # Quien recibe ve lo mismo, sin el aviso del remitente.
    lista = cliente.get(f"/conversaciones/{conv['id']}/mensajes", headers=h(e["t_laura"])).json()
    visto = lista["items"][-1]
    assert visto["texto"] == m["texto"] and visto["aviso_remitente"] == []
    assert "original" not in visto
    # El original queda en el servidor; ninguna respuesta lo expone.
    fila = db.scalar(select(Mensaje).where(Mensaje.id == m["id"]))
    assert fila.original.endswith("300 123 4567")
    assert "4567" not in str(lista)
    # Señal para fraude, sin el texto.
    assert filtrados and filtrados[0]["tipos"] == ["telefono"] and filtrados[0]["rifa_codigo"] == e["rifa"].codigo
    assert "texto" not in filtrados[0]
    assert db.scalar(select(Intento).where(Intento.usuario_id == e["rifador"].id, Intento.tipo == "telefono"))
    assert recibidos and recibidos[0]["destinatarios"] == [str(e["laura"].id)] and recibidos[0]["hubo_filtro"]


def test_enlace_de_pago_y_precio_que_no_es_telefono(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    m = enviar(cliente, e["t_rif"], conv["id"], "Claro, te paso el enlace para pagar: https://nequi.me/p/abc123").json()
    assert m["texto"].endswith("[enlace de pago oculto]")
    assert m["avisos"][0]["tipo"] == "enlace_pago"
    precio = enviar(
        cliente, e["t_rif"], conv["id"], "Cada boleto cuesta $ 80.000 y el sorteo es el 15/01/2027 a las 23:00"
    ).json()
    assert precio["fragmentos"] == [] and precio["avisos"] == []


def test_revision_avisa_antes_de_enviar(cliente: Any, db: Any) -> None:
    _, token = comprador(db, "laura.r")
    r = cliente.post(
        "/mensajes/revision",
        json={"texto": "mi número es tres cero cero uno dos tres cuatro cinco seis siete"},
        headers=h(token),
    )
    assert r.status_code == 200
    assert r.json()["ocultaria"] is True
    assert r.json()["avisos"][0]["texto"] == "Parece un número de teléfono. Lo ocultaremos al enviar."
    assert (
        cliente.post("/mensajes/revision", json={"texto": "Compré el 0427"}, headers=h(token)).json()["ocultaria"]
        is False
    )


def test_cursor_lectura_y_visto(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m", "Andrés", "Mora")
    conv = abrir(cliente, t_laura, usuario_id=str(andres.id))
    assert conv["tipo"] == "directa"
    for i in range(7):
        assert enviar(cliente, t_laura, conv["id"], f"mensaje {i}").status_code == 201
    pag1 = cliente.get(f"/conversaciones/{conv['id']}/mensajes?limite=3", headers=h(t_andres)).json()
    assert [m["texto"] for m in pag1["items"]] == ["mensaje 4", "mensaje 5", "mensaje 6"]
    assert pag1["hay_mas"] is True
    pag2 = cliente.get(
        f"/conversaciones/{conv['id']}/mensajes?limite=3&antes={pag1['cursor_antes']}", headers=h(t_andres)
    ).json()
    assert [m["texto"] for m in pag2["items"]] == ["mensaje 1", "mensaje 2", "mensaje 3"]
    nuevos = cliente.get(
        f"/conversaciones/{conv['id']}/mensajes?despues={pag2['cursor_despues']}", headers=h(t_andres)
    ).json()
    assert [m["texto"] for m in nuevos["items"]] == ["mensaje 4", "mensaje 5", "mensaje 6"]
    # Andrés tiene 7 sin leer; lee hasta el 5 y luego todo.
    fila = next(
        f for f in cliente.get("/mensajes/bandeja", headers=h(t_andres)).json()["items"] if f["id"] == conv["id"]
    )
    assert fila["no_leidos"] == 7 and fila["vista_previa"] == "mensaje 6"
    assert cliente.get("/mensajes/contador", headers=h(t_andres)).json()["no_leidos"] == 7
    cliente.post(
        f"/conversaciones/{conv['id']}/lectura", json={"hasta": pag1["items"][1]["secuencia"]}, headers=h(t_andres)
    )
    mios = cliente.get(f"/conversaciones/{conv['id']}/mensajes", headers=h(t_laura)).json()["items"]
    assert [m["visto"] for m in mios] == [True] * 6 + [False]
    cliente.post(f"/conversaciones/{conv['id']}/lectura", json={}, headers=h(t_andres))
    assert cliente.get("/mensajes/contador", headers=h(t_andres)).json()["no_leidos"] == 0
    # Laura ve «Tú: …» en su bandeja.
    fila_laura = cliente.get("/mensajes/bandeja", headers=h(t_laura)).json()["items"][0]
    assert fila_laura["vista_previa"] == "Tú: mensaje 6" and fila_laura["no_leidos"] == 0


def test_filtros_de_la_bandeja_busqueda_silenciar_y_archivar(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    andres, t_andres = comprador(db, "andres.m", "Andrés", "Mora")
    c_rif = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    enviar(cliente, e["t_laura"], c_rif["id"], "¿La moto viene matriculada?")
    c_comp = abrir(cliente, e["t_laura"], usuario_id=str(andres.id))
    enviar(cliente, t_andres, c_comp["id"], "Dale, nos vemos en el grupo.")

    def ids(filtro: str, **q: Any) -> set[str]:
        r = cliente.get("/mensajes/bandeja", params={"filtro": filtro, **q}, headers=h(e["t_laura"]))
        assert r.status_code == 200, r.text
        return {f["id"] for f in r.json()["items"]}

    assert c_rif["id"] in ids("rifadores") and c_comp["id"] not in ids("rifadores")
    assert c_comp["id"] in ids("compradores") and c_rif["id"] not in ids("compradores")
    canales = ids("canales")
    assert len(canales) == 1  # el canal de la rifa donde compró
    assert ids("todos", q="matriculada") == {c_rif["id"]}
    assert ids("todos", q="andres") == {c_comp["id"]}
    # Para el rifador, la conversación con Laura es de «compradores».
    r = cliente.get("/mensajes/bandeja", params={"filtro": "compradores"}, headers=h(e["t_rif"])).json()
    assert {f["id"] for f in r["items"]} == {c_rif["id"]}
    # Archivar y silenciar.
    assert (
        cliente.patch(
            f"/conversaciones/{c_comp['id']}/ajustes",
            json={"archivada": True, "silenciada": True},
            headers=h(e["t_laura"]),
        ).status_code
        == 200
    )
    assert c_comp["id"] not in ids("todos")
    assert c_comp["id"] in ids("todos", archivadas=True)
    # Un mensaje nuevo la saca de archivados.
    enviar(cliente, t_andres, c_comp["id"], "¿Sigues ahí?")
    assert c_comp["id"] in ids("todos")
    # Los canales no se archivan.
    canal_id = next(iter(canales))
    r = cliente.patch(f"/conversaciones/{canal_id}/ajustes", json={"archivada": True}, headers=h(e["t_laura"]))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NO_SE_ARCHIVA"


def test_nadie_lee_ni_escribe_en_una_conversacion_ajena(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    _intruso, t_intruso = comprador(db, "intruso")
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    foto = subir_foto(cliente, e["t_laura"])
    m = enviar(cliente, e["t_laura"], conv["id"], "Mira la foto", adjuntos=[foto])
    assert m.status_code == 201, m.text
    for metodo, ruta, cuerpo in (
        ("get", f"/conversaciones/{conv['id']}", None),
        ("get", f"/conversaciones/{conv['codigo']}", None),
        ("get", f"/conversaciones/{conv['id']}/mensajes", None),
        ("post", f"/conversaciones/{conv['id']}/mensajes", {"texto": "hola"}),
        ("post", f"/conversaciones/{conv['id']}/lectura", {}),
        ("patch", f"/conversaciones/{conv['id']}/ajustes", {"silenciada": True}),
        ("get", f"/mensajes/adjuntos/{foto}", None),
    ):
        r = getattr(cliente, metodo)(ruta, headers=h(t_intruso), **({"json": cuerpo} if cuerpo is not None else {}))
        assert r.status_code == 404, (ruta, r.status_code, r.text)
    # La foto sí la descargan las dos personas de la conversación.
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(e["t_rif"])).status_code == 200
    # Si el archivo se perdió del almacén, se dice que no está: nunca una falla del servidor.
    from app.modulos.archivos import servicio as archivos
    from app.modulos.archivos.almacen import almacen_actual

    almacen_actual().borrar(archivos.de_referencia(db, foto).ruta_interna)
    r = cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(e["t_rif"]))
    assert r.status_code == 404 and r.json()["error"]["mensaje"], r.text
    # El respaldo por consulta no le trae nada al intruso.
    assert cliente.get("/mensajes/novedades?despues=0", headers=h(t_intruso)).json()["items"] == []
    assert any(
        i["id"] == m.json()["id"]
        for i in cliente.get("/mensajes/novedades?despues=0", headers=h(e["t_rif"])).json()["items"]
    )
    # Sin sesión: 401.
    assert cliente.get(f"/conversaciones/{conv['id']}/mensajes").status_code == 401


def test_adjuntos_ajenos_o_de_otro_proposito_se_rechazan(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    de_otro = subir_foto(cliente, e["t_rif"])
    r = enviar(cliente, e["t_laura"], conv["id"], "foto", adjuntos=[de_otro])
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    perfil = subir_foto(cliente, e["t_laura"], "foto_perfil")
    r = enviar(cliente, e["t_laura"], conv["id"], "foto", adjuntos=[perfil])
    assert r.status_code == 422
    fijar_parametro(db, "mensaje_adjuntos_maximo", 1)
    a, b = subir_foto(cliente, e["t_laura"]), subir_foto(cliente, e["t_laura"])
    r = enviar(cliente, e["t_laura"], conv["id"], "fotos", adjuntos=[a, b])
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "DEMASIADOS_ADJUNTOS"


def test_id_cliente_evita_duplicados(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    conv = abrir(cliente, t_laura, usuario_id=str(andres.id))
    r1 = enviar(cliente, t_laura, conv["id"], "hola", id_cliente="abc-1")
    r2 = enviar(cliente, t_laura, conv["id"], "hola", id_cliente="abc-1")
    assert r1.status_code == 201 and r2.status_code == 200
    assert r1.json()["id"] == r2.json()["id"]
    ruta = f"/conversaciones/{conv['id']}/mensajes"
    (mio,) = cliente.get(ruta, headers=h(t_laura)).json()["items"]
    # Vuelve con el nombre con que salió: la app reconoce la burbuja que ya pintó. A la otra persona no le llega.
    assert r1.json()["id_cliente"] == mio["id_cliente"] == "abc-1"
    (suyo,) = cliente.get(ruta, headers=h(t_andres)).json()["items"]
    assert "id_cliente" not in suyo


def test_limites_de_largo_y_de_envio(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    andres, _ = comprador(db, "andres.m")
    conv = abrir(cliente, t_laura, usuario_id=str(andres.id))
    r = enviar(cliente, t_laura, conv["id"], "x" * 2001)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MENSAJE_MUY_LARGO"
    assert enviar(cliente, t_laura, conv["id"], "   ").json()["error"]["codigo"] == "MENSAJE_VACIO"
    fijar_parametro(db, "mensajes_por_minuto", 3)
    for i in range(3):
        assert enviar(cliente, t_laura, conv["id"], f"m{i}").status_code == 201
    r = enviar(cliente, t_laura, conv["id"], "uno más")
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADOS_MENSAJES"


def test_bloqueo_y_privacidad_los_decide_el_proveedor_de_relaciones(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    _pablo, t_pablo = comprador(db, "pablo.c")
    with relaciones_falsas() as rel:
        conv = abrir(cliente, t_laura, usuario_id=str(andres.id))
        assert enviar(cliente, t_andres, conv["id"], "hola").status_code == 201
        rel.bloqueos.add(frozenset({laura.id, andres.id}))
        r = enviar(cliente, t_andres, conv["id"], "¿por qué no me respondes?")
        assert r.status_code == 403 and r.json()["error"]["codigo"] == "NO_PUEDES_ESCRIBIR"
        assert cliente.get(f"/conversaciones/{conv['id']}", headers=h(t_laura)).json()["puede_escribir"] is False
        assert db.scalar(
            select(Intento).where(Intento.usuario_id == andres.id, Intento.tipo == "bloqueado_por_relacion")
        )
        # «Quién puede escribirte: Nadie» impide empezar una conversación nueva.
        rel.no_reciben.add(laura.id)
        r = cliente.post("/conversaciones", json={"usuario_id": str(laura.id)}, headers=h(t_pablo))
        assert r.status_code == 403 and r.json()["error"]["codigo"] == "NO_PUEDES_ESCRIBIR"
    assert proveedores.es_sustituto("relaciones") or not isinstance(proveedores.obtener("relaciones"), type(rel))


def test_reglas_para_abrir_un_chat(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    otro_rif, _t_otro = crear_rifador(db, "Electro Hogar Cali S.A.S.")
    andres, t_andres = comprador(db, "andres.m")
    # Un rifador no le escribe en frío a quien no le compró.
    r = cliente.post("/conversaciones", json={"usuario_id": str(andres.id)}, headers=h(e["t_rif"]))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "RIFADOR_NO_INICIA"
    # Sí a quien compró en sus rifas.
    r = cliente.post("/conversaciones", json={"usuario_id": e["laura"].codigo}, headers=h(e["t_rif"]))
    assert r.status_code == 201, r.text
    # Rifador con rifador, no.
    r = cliente.post("/conversaciones", json={"usuario_id": str(otro_rif.id)}, headers=h(e["t_rif"]))
    assert r.status_code == 403
    # Consigo mismo, no.
    assert cliente.post("/conversaciones", json={"usuario_id": str(andres.id)}, headers=h(t_andres)).status_code == 422
    # Una rifa que no existe.
    assert cliente.post("/conversaciones", json={"rifa_codigo": "RF-99999"}, headers=h(t_andres)).status_code == 404


def test_mensajeria_para_el_asistente(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    enviar(cliente, e["t_laura"], conv["id"], "Hola. ¿A qué hora es el sorteo? mi cel 3001234567")
    impl = proveedores.obtener("mensajeria")
    assert not proveedores.es_sustituto("mensajeria")
    contexto = impl.contexto(db, conv["id"], 10)
    assert contexto[-1]["autor_rol"] == "comprador" and "3001234567" not in contexto[-1]["texto"]
    with escuchar("mensaje.recibido") as recibidos:
        mid = impl.enviar_automatico(
            db,
            conv["id"],
            "El sorteo es el 15/01/2027 a las 23:00.",
            e["rifador"].id,
            "Respuesta automática · Inteligencia artificial",
        )
        db.commit()
    assert recibidos[0]["es_automatico"] is True
    items = cliente.get(f"/conversaciones/{conv['id']}/mensajes", headers=h(e["t_laura"])).json()["items"]
    auto = next(i for i in items if i["id"] == mid)
    assert auto["tipo"] == "automatico" and auto["etiqueta"] == "Respuesta automática · Inteligencia artificial"
    assert auto["autor"]["nombre"] == "Motos del Valle S.A.S."
    fila = cliente.get("/mensajes/bandeja", headers=h(e["t_rif"])).json()["items"][0]
    assert fila["vista_previa"].startswith("Respuesta automática:")
    # Solo en nombre del rifador de esa conversación.
    import pytest

    from app.core.errores import ErrorClover

    with pytest.raises(ErrorClover):
        impl.enviar_automatico(db, conv["id"], "hola", e["laura"].id, "x")
