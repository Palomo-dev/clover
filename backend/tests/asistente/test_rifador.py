"""R27 · Asistente del rifador: reglas con parámetros reales, descripción (aplicar y deshacer), factura (lectura
simulada), qué falta, guion, subtítulos y revisión previa. Nada cambia sin la confirmación del rifador."""

import pytest
from sqlalchemy import select

from app.modulos.asistente import filtros
from app.modulos.rifas.modelos import EvidenciaRifa, Rifa
from tests.asistente.conftest import MP4, bloques, confirmar, conversar, preguntar, subir
from tests.fabricas import cabeceras, crear_rifa, crear_rifador


def _borrador(db, **k):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador", **k)
    return rifador, token, rifa


def test_regla_del_40_con_los_datos_de_la_rifa(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo, "paso": "evidencias"})
    m = preguntar(cliente, token, conv, "Explícame la regla del 30 %. ¿Y si subo el precio a $ 90.000?").json()
    [calc] = bloques(m, "calculo")
    filas = {f["etiqueta"]: f["valor"] for f in calc["filas"]}
    assert filas == {
        "Boletos": "1.000",
        "Precio del boleto": "$ 80.000",
        "Total emitido": "$ 80.000.000",
        "Premio mínimo (30 %)": "$ 24.000.000",
        "Tu premio": "$ 32.000.000",
    }
    assert calc["cumple"] is True
    assert "al menos $ 27.000.000" in m["texto"]
    assert "Es una regla de Clover" in m["texto"]


@pytest.mark.parametrize(
    "pregunta",
    [
        "¿Cuánto debe valer el premio?",
        "¿Cuánto tiene que costar el premio?",
        "¿De cuánto debe ser el premio?",
        "¿Cuál es el valor mínimo del premio?",
        "¿El premio debe valer al menos cuánto?",
        "Explícame la regla",
    ],
)
@pytest.mark.parametrize(
    ("nivel", "porcentaje"),
    [
        pytest.param("verificada", "30 %", marks=pytest.mark.nivel("verificada")),
        pytest.param("cinco_garantias", "30 %", marks=pytest.mark.nivel("cinco_garantias")),
    ],
)
def test_cuanto_debe_valer_el_premio_sin_decir_cual_rifa(cliente, db, pregunta, nivel, porcentaje) -> None:
    _, token = crear_rifador(db)
    texto = preguntar(cliente, token, conversar(cliente, token, "rifadores", {}), pregunta).json()["texto"]
    assert texto.startswith(f"El premio debe valer al menos el {porcentaje} del total emitido."), texto
    if nivel == "verificada":
        assert not any(p in texto.lower() for p in ("legal", "autoriza", "oficial", "coljuegos", "40 %"))


def test_cuanto_debe_valer_el_premio_de_una_rifa(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "¿Cuánto debe valer el premio?").json()
    assert "Cumples la regla" in m["texto"] and len(bloques(m, "calculo")) == 1


def test_descripcion_se_aplica_solo_con_confirmacion_y_se_deshace(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    antes = rifa.descripcion
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Redacta la descripción").json()
    [sug] = bloques(m, "sugerencia")
    assert sug["titulo"] == "Sugerencia · Descripción del premio"
    assert "$ 32.000.000" in sug["texto"]
    assert sug["confirmacion"]["antes"] == antes and sug["confirmacion"]["despues"] == sug["texto"]
    db.expire_all()
    assert db.get(Rifa, rifa.id).descripcion == antes  # sin confirmar, nada cambió

    c = confirmar(cliente, token, sug["accion_id"]).json()
    assert c["aviso"] == "Cambiamos la descripción." and c["deshacer"] is True
    db.expire_all()
    assert db.get(Rifa, rifa.id).descripcion == sug["texto"]

    d = cliente.post(f"/asistente/acciones/{sug['accion_id']}/deshacer", headers=cabeceras(token))
    assert d.status_code == 200 and d.json()["aviso"] == "Volvimos a la descripción anterior."
    db.expire_all()
    assert db.get(Rifa, rifa.id).descripcion == antes
    assert cliente.post(f"/asistente/acciones/{sug['accion_id']}/deshacer", headers=cabeceras(token)).status_code == 409


def test_no_se_aplica_en_una_rifa_que_ya_no_es_editable(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    sug = bloques(preguntar(cliente, token, conv, "Redacta la descripción").json(), "sugerencia")[0]
    r = db.get(Rifa, rifa.id)
    r.estado, r.nivel_garantias = "en_revision", "cinco_garantias"
    db.commit()
    res = confirmar(cliente, token, sug["accion_id"])
    assert res.status_code in (409, 422)
    assert (
        cliente.get(f"/asistente/acciones/{sug['accion_id']}", headers=cabeceras(token)).json()["estado"] == "cancelada"
    )


def test_leer_factura_propone_y_llena_evidencias_al_confirmar(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    db.execute(
        EvidenciaRifa.__table__.delete().where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "factura")
    )
    db.commit()
    ref = subir(cliente, token)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Lee mi factura", [ref]).json()
    # Con el lector de las pruebas nadie abrió la factura: no se inventa ningún dato.
    assert m["texto"].startswith("No pude leer los datos de la factura.")
    [det] = bloques(m, "datos_detectados")
    assert det["filas"] == [] and det["extraccion"] == "sin_leer"
    assert not db.scalars(
        select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "factura")
    ).first()
    c = confirmar(cliente, token, det["accion_id"])
    assert c.status_code == 200, c.text
    db.expire_all()
    ev = db.scalars(
        select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "factura")
    ).one()
    assert ev.archivo_ref == ref and ev.datos == {} and ev.lectura is None


def test_factura_de_otro_rifador_no_se_lee(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    _, token_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    ref_ajena = subir(cliente, token_otro)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Lee mi factura", [ref_ajena]).json()
    assert m["texto"].startswith("No pude leer este archivo")
    assert not bloques(m, "datos_detectados")


def test_que_falta_lista_los_pasos_y_el_pago_previo(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    db.execute(
        EvidenciaRifa.__table__.delete().where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "propiedad")
    )
    db.commit()
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "¿Qué me falta?").json()
    [p] = bloques(m, "pendientes")
    assert p["listos"] < p["total"]
    evid = next(f for f in p["filas"] if f["paso"] == "evidencias")
    assert evid["listo"] is False and evid["accion"]["texto"] == "Ir al paso"
    assert p["pie"].startswith("Al final pagas por adelantado $ ")
    assert m["texto"].startswith(f"Llevas {p['listos']} de {p['total']}")


def test_guion_y_subtitulos_con_revision(cliente, db, se_oye) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo, "video": "nuevo"})
    m = preguntar(cliente, token, conv, "Hazme un guion de 30 segundos para un video de la moto").json()
    [g] = bloques(m, "guion")
    assert len(g["tramos"]) == 4 and g["tramos"][0]["tiempo"] == "00:00–00:05"
    assert "Juega con responsabilidad" in g["tramos"][-1]["dices"]
    c = confirmar(cliente, token, g["accion_id"]).json()
    assert c["aplicado_en"] == "app" and c["datos"]["texto_video"].startswith("Así es Moto Yamaha")

    ref = subir(cliente, token, MP4, "video_premio", "prueba-manejo.mp4")
    se_oye("Hoy les muestro la moto que rifamos. Compra tu boleto y ganas seguro. Juega con responsabilidad.")
    m = preguntar(cliente, token, conv, "Hazle subtítulos", [ref]).json()
    [s] = bloques(m, "subtitulos")
    assert [(ln["tiempo"], ln["alerta"]) for ln in s["lineas"]] == [("00:00", False), ("00:02", True), ("00:05", False)]
    assert s["lineas"][0]["texto"] == "Hoy les muestro la moto que rifamos."
    assert s["observaciones"] == [
        "Prometes que alguien va a ganar: «ganas seguro» en 00:04. El video puede ser rechazado.",
        "Te sugiero grabar de nuevo esas partes o cortarlas.",
    ]


def test_subtitulos_dice_lo_que_no_se_puede_y_lo_que_no_oyo_bien(cliente, db, se_oye) -> None:
    rifador, token = crear_rifador(db)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": crear_rifa(db, rifador).codigo, "video": "nuevo"})
    ref = subir(cliente, token, MP4, "video_contenido", "v.mp4")

    se_oye("")
    m = preguntar(cliente, token, conv, "Hazle subtítulos", [ref]).json()
    assert not bloques(m, "subtitulos") and "no oigo a nadie hablar" in m["texto"]

    se_oye("Esta es la moto y se ve muy bien.", seguridad=0.7, dura=400)
    [s] = bloques(preguntar(cliente, token, conv, "Hazle subtítulos", [ref]).json(), "subtitulos")
    assert not any(ln["alerta"] for ln in s["lineas"])
    assert s["observaciones"] == [
        "Hay partes que no se oyen bien. Compara los subtítulos con tu video.",
        "Solo escuché los primeros 3 minutos.",
    ]


def test_guion_y_descripcion_de_un_borrador_sin_fecha(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    rifa.fecha_sorteo = None
    db.commit()
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    [g] = bloques(preguntar(cliente, token, conv, "Hazme un guion para el video").json(), "guion")
    assert "[Di aquí la fecha del sorteo.]" in g["tramos"][2]["dices"]
    assert "Sorteo el" not in confirmar(cliente, token, g["accion_id"]).json()["datos"]["texto_video"]
    [s] = bloques(preguntar(cliente, token, conv, "Ayúdame con la descripción").json(), "sugerencia")
    assert ".." not in s["texto"]


def test_revisa_un_texto_aunque_diga_quedan_pocos(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Revisa este texto: «Quedan pocos boletos, seguro te la llevas»").json()
    [r] = bloques(m, "revision_previa")
    estados = {f["regla"]: f["estado"] for f in r["filas"]}
    assert estados["No promete que alguien va a ganar"] == "Revisar"
    assert estados["No presiona a comprar"] == "Revisar"


def test_pedido_fuera_de_reglas_ofrece_texto_honesto(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Escribe algo para que compren rápido, que diga que quedan poquitos").json()
    assert m["texto"].startswith("No puedo escribir que quedan pocos si no es exacto")
    [s] = bloques(m, "sugerencia")
    assert s["texto"].startswith("Quedan 1.000 boletos de 1.000.")


def test_revision_previa_de_un_texto(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(
        cliente, token, conv, "Revisa mi video: «Compra ya, seguro te la llevas. Escríbeme al 300 123 4567»"
    ).json()
    [r] = bloques(m, "revision_previa")
    estados = {f["regla"]: f["estado"] for f in r["filas"]}
    assert estados["No promete que alguien va a ganar"] == "Revisar"
    assert estados["No presiona a comprar"] == "Revisar"
    assert estados["No comparte datos de contacto"] == "Revisar"
    assert r["pie"].startswith("Es una revisión previa. Quien decide es una persona")


def test_borrar_conversacion(cliente, db) -> None:
    _, token, rifa = _borrador(db)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    preguntar(cliente, token, conv, "¿Qué me falta?")
    assert cliente.delete(f"/asistente/conversaciones/{conv}", headers=cabeceras(token)).status_code == 204
    assert cliente.get(f"/asistente/conversaciones/{conv}", headers=cabeceras(token)).status_code == 404


def test_presentacion_del_rifador(cliente, db) -> None:
    _, token = crear_rifador(db)
    p = cliente.get("/asistente/presentacion?app=rifadores", headers=cabeceras(token)).json()
    assert p["texto"].startswith("Hola. Soy el Asistente de Clover, una inteligencia artificial.")
    assert p["inicio"] == ["Explícame la regla del 30 %", "Redacta la descripción", "Lee mi factura", "¿Qué me falta?"]
    assert p["linea_fija"].endswith("No cambia nada sin tu confirmación.")
    v = cliente.get("/asistente/presentacion?app=rifadores&video=true", headers=cabeceras(token)).json()
    assert v["inicio"] == ["Guion para un video", "Subtítulos para mi video", "Revisa mi video"]


def test_texto_para_compartir_y_garantias_de_una_rifa_en_venta(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Escribe un texto para compartir mi rifa").json()
    assert m["texto"] == "Este texto usa los datos de hoy:"
    [s] = bloques(m, "sugerencia")
    assert s["texto"].startswith("Quedan 1.000 boletos de 1.000.")
    m = preguntar(cliente, token, conv, "¿Qué garantías tiene mi rifa?").json()
    assert "garantía" in m["texto"].lower() or m["bloques"]
    assert "¿Sobre cuál rifa?" not in m["texto"]


def test_de_una_rifa_en_venta_dice_las_ventas_y_no_inventa_pendientes(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "¿Cómo van mis ventas?").json()
    assert m["texto"] == "Llevas 0 de 1.000 boletos vendidos: $ 0."
    m = preguntar(cliente, token, conv, "¿Qué documentos me faltan?").json()
    assert m["texto"] == "No te falta nada: tu rifa ya se envió y está «En venta»." and not bloques(m, "pendientes")
    m = preguntar(cliente, token, conv, "Hazme una descripción").json()
    assert "ya no se puede editar" in m["texto"] and not bloques(m, "sugerencia")


@pytest.mark.parametrize(
    "texto",
    [
        "No te puedo asegurar que vas a ganar, ni decirte qué número va a salir. Ningún número sale más que otro.",
        "Nadie puede prometerte que vas a ganar.",
    ],
)
def test_negarse_a_prometer_no_es_prometer(texto) -> None:
    assert filtros.senales_salida(texto) == []


@pytest.mark.parametrize(
    "texto", ["No te preocupes, vas a ganar.", "Vas a ganar con el 0427.", "Seguro que vas a ganar."]
)
def test_prometer_se_sigue_viendo(texto) -> None:
    assert "promesa" in filtros.senales_salida(texto)


def test_citar_lo_que_dijo_el_rifador_no_es_prometer() -> None:
    dicho = "Compra tu boleto y gana seguro. Últimos boletos, corran."
    cita = "En 00:07 dices «gana seguro»: cámbialo. También “Compra tu boleto y gana seguro”."
    assert filtros.senales_salida(filtros.sin_citas(cita, dicho)) == []
    for texto in ("Di «vas a ganar» y listo.", "Dices «gana seguro». Y sí, vas a ganar.", "Gana seguro."):
        assert "promesa" in filtros.senales_salida(filtros.sin_citas(texto, dicho)), texto


def test_claude_explica_que_corregir_sin_que_le_cambien_la_respuesta(cliente, db, se_oye) -> None:
    from types import SimpleNamespace as N

    from app.modulos.asistente import proveedores

    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ref = subir(cliente, token, MP4, "video_contenido", "v.mp4")
    pide = N(type="tool_use", id="t", name="subtitulos_video", input={"codigo": rifa.codigo, "archivo": ref})

    def contesta(texto: str) -> dict:
        turnos = iter([([pide], "tool_use"), ([N(type="text", text=texto)], "end_turn")])
        gasto = N(input_tokens=1, output_tokens=1)

        def crear(**_: object) -> N:
            contenido, motivo = next(turnos)
            return N(content=contenido, stop_reason=motivo, usage=gasto)

        falso = N(beta=N(messages=N(create=crear)))
        proveedores.usar_en_pruebas(proveedores.ProveedorClaude(cliente=falso))
        conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
        return preguntar(cliente, token, conv, "Hazle subtítulos", [ref]).json()

    se_oye("Compra tu boleto y ganas seguro.")
    explica = "Listos. En 00:01 dices «ganas seguro»: cámbialo por la fecha del sorteo."
    assert contesta(explica)["texto"] == explica
    m = contesta("Quedó perfecto, vas a ganar.")
    assert m["texto"] == "Esto fue lo que encontré. Corrige lo que quedó marcado antes de publicarlo."
    assert bloques(m, "subtitulos")


def test_lo_que_pregunta_otra_persona_no_lo_afirma_el_asistente() -> None:
    bien = "Si te pregunta si la rifa es segura o está autorizada, primero reviso las garantías."
    assert filtros.garantias_de_mas(bien) is None
    assert filtros.garantias_de_mas("Si te pregunta si es segura, dile que está autorizada.") == "afirma"
    assert filtros.garantias_de_mas("Si quieres saber si es legal, sí, es legal.") == "afirma"
