"""Registro del jugador (Coljuegos, Requerimientos técnicos de rifas 2025, §3.3.2.1): municipios DIVIPOLA, lectura del
documento, datos con su origen, 12 meses, exigencia antes de comprar, ubicación de la compra y sesión única."""

from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select, text

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.archivos.modelos import Archivo
from app.modulos.jugadores.modelos import DatosJugador, LecturaDocumento, LimiteMunicipio, UbicacionCompra
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario
from tests.test_acceso import ingresar

JPG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
MEDELLIN = {"latitud": 6.2476, "longitud": -75.5658, "precision_m": 25}


def _foto(cliente, token: str, marca: bytes = b"") -> str:  # type: ignore[no-untyped-def]
    r = cliente.post(
        "/archivos",
        data={"proposito": "documento_registro"},
        files={"archivo": ("cedula.jpg", JPG + marca, "image/jpeg")},
        headers=cabeceras(token),
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def _sin_registro(db, **k):  # type: ignore[no-untyped-def]
    u, token = crear_usuario(db, **k)
    db.execute(text("DELETE FROM datos_jugador WHERE usuario_id = :u"), {"u": u.id})
    db.commit()
    return u, token


# ---- Municipios ----------------------------------------------------------------------------------------------


def test_catalogo_divipola_busqueda_y_departamentos(cliente) -> None:  # type: ignore[no-untyped-def]
    r = cliente.get("/municipios", params={"q": "medellin"}).json()
    assert r["items"][0]["codigo"] == "05001" and r["items"][0]["departamento"] == "ANTIOQUIA"
    r = cliente.get("/municipios", params={"q": "bogota"}).json()
    assert [m["codigo"] for m in r["items"]] == ["11001"]
    assert cliente.get("/municipios", params={"departamento": "91"}).json()["total"] == 11  # Amazonas
    deptos = cliente.get("/municipios/departamentos").json()
    assert len(deptos) == 33 and sum(d["municipios"] for d in deptos) == 1122
    assert cliente.get("/municipios/76001").json()["nombre"] == "SANTIAGO DE CALI"
    assert cliente.get("/municipios/99999").json()["error"]["codigo"] == "MUNICIPIO_NO_ENCONTRADO"


def test_buscar_municipio_pone_primero_la_ciudad_que_se_escribio(cliente) -> None:  # type: ignore[no-untyped-def]
    def nombres(q: str, **k) -> list[str]:  # type: ignore[no-untyped-def]
        return [m["nombre"] for m in cliente.get("/municipios", params={"q": q, **k}).json()["items"]]

    # Palabra completa, luego la que empieza así y luego la que la contiene.
    assert nombres("cali") == ["SANTIAGO DE CALI", "SAN CALIXTO", "CALIFORNIA", "CALIMA"]
    # Entre iguales, la capital del departamento.
    assert nombres("cartagena")[0] == "CARTAGENA DE INDIAS"
    assert nombres("cucuta")[0] == "SAN JOSÉ DE CÚCUTA"
    assert nombres("armenia")[0] == "ARMENIA" and len(nombres("armenia")) == 2
    r = cliente.get("/municipios", params={"q": "armenia"}).json()["items"]
    assert [m["codigo"] for m in r] == ["63001", "05059"]
    # El departamento solo no le gana al nombre, y se puede escribir junto con la ciudad.
    assert nombres("sucre")[0] == "SUCRE"
    assert nombres("cali valle")[0] == "SANTIAGO DE CALI"
    # Por páginas no se repite ni se pierde ninguno.
    todos = nombres("san", por_pagina=100)
    assert nombres("san", por_pagina=5, pagina=2) == todos[5:10]


def test_municipio_cercano_por_la_conexion(cliente) -> None:  # type: ignore[no-untyped-def]
    """Lo anota CloudFront; sin sus cabeceras, o con algo raro en ellas, no se inventa una ciudad."""

    def pedir(lat: str, lon: str) -> dict:  # type: ignore[type-arg]
        r = cliente.get(
            "/municipios/cercano", headers={"CloudFront-Viewer-Latitude": lat, "CloudFront-Viewer-Longitude": lon}
        )
        assert r.status_code == 200
        return r.json()

    cali = pedir("3.4516", "-76.5320")
    assert cali["municipio"]["codigo"] == "76001" and cali["aproximado"] is True
    assert pedir("40.4168", "-3.7038")["municipio"] is None  # Madrid
    for lat, lon in (("nan", "nan"), ("hola", "-76"), ("999", "0"), ("", "")):
        assert pedir(lat, lon)["municipio"] is None
    sin = cliente.get("/municipios/cercano").json()
    assert sin["municipio"] is None and sin["metodo"] == "sin_datos"


def test_ubicar_por_latitud_y_longitud(cliente, db) -> None:  # type: ignore[no-untyped-def]
    r = cliente.get("/municipios/ubicacion", params={"latitud": 6.2476, "longitud": -75.5658}).json()
    assert r["municipio"]["codigo"] == "05001" and r["metodo"] == "cabecera_mas_cercana" and r["aproximado"]
    assert r["en_colombia"] is None  # con la cabecera más cercana no se puede asegurar
    r = cliente.get("/municipios/ubicacion", params={"latitud": 40.4168, "longitud": -3.7038}).json()  # Madrid
    assert r["municipio"] is None and r["en_colombia"] is False
    # Con límites oficiales cargados, el punto dentro del polígono manda (aunque otra cabecera esté más cerca).
    cuadro = [[-75.6, 6.2], [-75.5, 6.2], [-75.5, 6.3], [-75.6, 6.3], [-75.6, 6.2]]
    db.add(
        LimiteMunicipio(
            codigo="05088",  # Bello, como prueba
            geometria={"type": "Polygon", "coordinates": [cuadro]},
            lat_min=Decimal("6.2"),
            lat_max=Decimal("6.3"),
            lon_min=Decimal("-75.6"),
            lon_max=Decimal("-75.5"),
            fuente="prueba",
        )
    )
    db.commit()
    try:
        r = cliente.get("/municipios/ubicacion", params={"latitud": 6.2476, "longitud": -75.5658}).json()
        assert r["municipio"]["codigo"] == "05088" and r["metodo"] == "limite_oficial" and r["en_colombia"] is True
        r = cliente.get("/municipios/ubicacion", params={"latitud": 3.45, "longitud": -76.53}).json()
        assert r["municipio"] is None and r["en_colombia"] is False
    finally:
        db.execute(text("DELETE FROM municipios_limites"))
        db.commit()


# ---- Lectura del documento y confirmación --------------------------------------------------------------------


def test_escanear_confirmar_y_origen_de_cada_dato(cliente, db) -> None:  # type: ignore[no-untyped-def]
    u, token = _sin_registro(db, datos_completos=False)
    h = cabeceras(token)
    assert cliente.get("/cuenta/jugador", headers=h).json()["registrado"] is False
    frente, reverso = _foto(cliente, token), _foto(cliente, token, b"reverso")
    r = cliente.post("/cuenta/jugador/lecturas", json={"archivos": [frente, reverso]}, headers=h)
    assert r.status_code == 201, r.text
    lectura = r.json()
    campos = {c["campo"]: c for c in lectura["campos"]}
    assert campos["numero_documento"]["fuente"] == "codigo_barras" and campos["numero_documento"]["confianza"] >= 90
    assert campos["expedicion_fecha"]["fuente"] == "texto_impreso"
    # Nada se guarda hasta confirmar.
    assert cliente.get("/cuenta/jugador", headers=h).json()["datos"] is None
    leidos = {c: v["valor"] for c, v in campos.items() if v["valor"]}
    cuerpo = {**leidos, "celular": "300 123 4567", "municipio": "05001", "lectura_id": lectura["id"]}
    cuerpo["confirmados"] = ["municipio"]
    cuerpo["primer_apellido"] = "RESTREPÓ"  # la persona corrige un dato leído: queda «manual»
    r = cliente.put("/cuenta/jugador", json=cuerpo, headers=h)
    assert r.status_code == 200, r.text
    reg = r.json()
    assert reg["registrado"] and reg["puede_comprar"] and reg["faltan"] == []
    o = reg["origenes"]
    assert o["numero_documento"] == {"origen": "documento", "fuente": "codigo_barras"}
    assert o["primer_apellido"]["origen"] == "manual" and o["celular"]["origen"] == "manual"
    assert o["municipio"]["origen"] == "confirmado" and o["correo"] == {"origen": "confirmado", "fuente": "cuenta"}
    assert reg["datos"]["numero_documento"].startswith("••••")  # el número completo no vuelve a salir
    assert reg["datos"]["municipio_nombre"] == "MEDELLÍN, ANTIOQUIA" and reg["datos"]["celular"] == "+573001234567"
    assert reg["vence_actualizacion"][:4] == str(reloj.ahora().year + 1)  # jugador_actualizacion_meses = 12
    # La cuenta queda con los mismos nombres y documento (boleto nominativo).
    db.expire_all()
    assert u.numero_documento == leidos["numero_documento"] and u.tipo_documento == "cc"
    # Al confirmar se borran las fotos y lo leído.
    lect = db.get(LecturaDocumento, lectura["id"])
    assert lect.campos is None and lect.purgada_en is not None
    fotos = db.scalars(select(Archivo).where(Archivo.referencia.in_([frente, reverso]))).all()
    assert all(f.eliminado_en is not None for f in fotos)


def test_menor_de_edad_se_rechaza_sin_guardar_nada(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, token = _sin_registro(db, datos_completos=False)
    h = cabeceras(token)
    foto = _foto(cliente, token, b"MENOR")
    r = cliente.post("/cuenta/jugador/lecturas", json={"archivos": [foto]}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MENOR_DE_EDAD"
    assert "18 años" in r.json()["error"]["mensaje"]
    lect = db.scalars(select(LecturaDocumento)).one()
    assert lect.menor_de_edad and lect.campos is None and lect.purgada_en is not None
    # A mano tampoco.
    hoy = reloj.hoy_bogota()
    r = cliente.put(
        "/cuenta/jugador",
        json={
            "tipo_documento": "cc",
            "numero_documento": "1234567",
            "fecha_nacimiento": hoy.replace(year=hoy.year - 17).isoformat(),
        },
        headers=h,
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MENOR_DE_EDAD"
    assert db.scalar(select(DatosJugador)) is None


def test_extranjeria_pide_vencimiento_y_lugar_en_el_exterior(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, token = _sin_registro(db, datos_completos=False)
    h = cabeceras(token)
    lectura = cliente.post(
        "/cuenta/jugador/lecturas", json={"archivos": [_foto(cliente, token, b"EXTRANJERIA")]}, headers=h
    ).json()
    campos = {c["campo"]: c for c in lectura["campos"]}
    assert campos["tipo_documento"]["valor"] == "ce" and campos["tipo_documento"]["fuente"] == "zona_lectura_mecanica"
    assert campos["nacimiento_pais"]["valor"] == "VENEZUELA" and campos["vencimiento_documento"]["valor"]
    datos = {c: v["valor"] for c, v in campos.items() if v["valor"]}
    sin_venc = {k: v for k, v in datos.items() if k != "vencimiento_documento"}
    r = cliente.put("/cuenta/jugador", json={**sin_venc, "celular": "3001112233", "municipio": "11001"}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["detalles"]["campo"] == "vencimiento_documento"
    r = cliente.put("/cuenta/jugador", json={**datos, "celular": "3001112233", "municipio": "11001"}, headers=h)
    assert r.status_code == 200 and r.json()["registrado"], r.text


def test_ilegible_no_lee_nada_y_se_escribe_a_mano(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, token = _sin_registro(db, datos_completos=False)
    h = cabeceras(token)
    r = cliente.post("/cuenta/jugador/lecturas", json={"archivos": [_foto(cliente, token, b"ILEGIBLE")]}, headers=h)
    assert all(c["fuente"] == "no_leido" and c["valor"] is None for c in r.json()["campos"])
    datos = {
        "tipo_documento": "cc",
        "numero_documento": "1.017.234.567",
        "primer_nombre": "Ana María",
        "primer_apellido": "Pérez",
        "genero": "femenino",
        "fecha_nacimiento": "1990-03-04",
        "nacimiento_municipio": "76001",
        "expedicion_fecha": "2008-04-10",
        "expedicion_municipio": "76001",
        "celular": "3205556677",
        "municipio": "76001",
    }
    reg = cliente.put("/cuenta/jugador", json=datos, headers=h).json()
    assert reg["registrado"] and reg["origenes"]["primer_nombre"]["origen"] == "manual"
    assert reg["datos"]["primer_nombre"] == "ANA MARÍA"


def test_las_fotos_se_borran_al_vencer_la_retencion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.jugadores import servicio

    _, token = _sin_registro(db, datos_completos=False)
    foto = _foto(cliente, token)
    cliente.post("/cuenta/jugador/lecturas", json={"archivos": [foto]}, headers=cabeceras(token))
    assert servicio.trabajo_purgar_lecturas(db) == 0
    db.execute(text("UPDATE lecturas_documento SET borrar_en = now() - interval '1 minute'"))
    db.commit()
    assert servicio.trabajo_purgar_lecturas(db) == 1
    assert db.scalar(select(Archivo.eliminado_en).where(Archivo.referencia == foto)) is not None


# ---- Antes de comprar y cada 12 meses ------------------------------------------------------------------------


def _reservar(cliente, db, token, **cuerpo):  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    db.commit()
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [427], **cuerpo}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_sin_registro_no_se_compra_y_cada_12_meses_se_confirma(cliente, db) -> None:  # type: ignore[no-untyped-def]
    u, token = _sin_registro(db)
    h = cabeceras(token)
    reserva = _reservar(cliente, db, token)  # reservar sí se puede
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse"}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "DATOS_JUGADOR_INCOMPLETOS"
    assert "municipio" in r.json()["error"]["detalles"]["faltan"]
    from tests.fabricas import registrar_jugador

    d = registrar_jugador(db, u)
    d.confirmado_en = reloj.ahora() - timedelta(days=370)
    db.commit()
    assert cliente.get("/cuenta/jugador", headers=h).json()["requiere_actualizacion"] is True
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse"}, headers=h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "DATOS_JUGADOR_POR_ACTUALIZAR"
    assert cliente.post("/cuenta/jugador/confirmacion", headers=h).json()["puede_comprar"] is True
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse", "ubicacion": MEDELLIN}, headers=h)
    assert r.status_code == 201, r.text


def test_api_de_ensayo_sin_exigir_marca_el_pago(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(obtener_settings(), "registro_jugador_exigido", False)
    _, token = _sin_registro(db)
    reserva = _reservar(cliente, db, token)
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    detalle = db.scalar(text("SELECT detalle FROM pagos WHERE referencia = :r"), {"r": r.json()["referencia"]})
    assert detalle["sin_registro_jugador"] is True


# ---- Ubicación de la compra ----------------------------------------------------------------------------------


def test_ubicacion_de_la_reserva_y_del_pago(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _, token = crear_usuario(db)
    reserva = _reservar(cliente, db, token, ubicacion={**MEDELLIN, "capturada_en": "2026-12-01T10:00:00-05:00"})
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert r.status_code == 201
    filas = {f.etapa: f for f in db.scalars(select(UbicacionCompra).where(UbicacionCompra.reserva_id == reserva))}
    assert filas["reserva"].municipio == "05001" and filas["reserva"].metodo == "cabecera_mas_cercana"
    assert filas["reserva"].precision_m == 25 and filas["reserva"].capturada_en is not None
    assert filas["pago"].sin_ubicacion and filas["pago"].motivo == "no_enviada_en_ensayo"
    assert filas["pago"].pago_id is not None
    # Donde es obligatoria (producción, o por configuración), sin ubicación no se compra.
    monkeypatch.setattr(obtener_settings(), "ubicacion_compra_obligatoria", True)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    db.commit()
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [1]}, headers=cabeceras(token))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "UBICACION_REQUERIDA"


# ---- Sesión única --------------------------------------------------------------------------------------------


def test_un_ingreso_nuevo_cierra_la_sesion_anterior(cliente) -> None:  # type: ignore[no-untyped-def]
    primera = ingresar(cliente, "laura.dos@ejemplo.com")["token"]
    assert cliente.get("/usuarios/yo", headers=cabeceras(primera)).status_code == 200
    segunda = ingresar(cliente, "laura.dos@ejemplo.com")["token"]
    r = cliente.get("/usuarios/yo", headers=cabeceras(primera))
    assert r.status_code == 401 and r.json()["error"]["codigo"] == "SESION_REEMPLAZADA"
    assert "otro dispositivo" in r.json()["error"]["mensaje"]
    assert cliente.get("/usuarios/yo", headers=cabeceras(segunda)).status_code == 200


def test_parametros_con_fuente_de_ley(cliente) -> None:  # type: ignore[no-untyped-def]
    p = {x["clave"]: x for x in cliente.get("/parametros").json()["parametros"]}
    for clave in (
        "registro_jugador_antes_de_comprar",
        "jugador_actualizacion_meses",
        "sesion_unica",
        "ubicacion_compra_requerida",
        "edad_minima",
    ):
        assert p[clave]["fuente"] == "ley" and "3.3.2.1" in p[clave]["referencia"], clave
    assert p["documento_imagen_retencion_minutos"]["fuente"] == "supuesto"


def test_guarda_la_direccion_y_si_es_expuesta_politicamente(cliente, db) -> None:  # type: ignore[no-untyped-def]
    u, token = crear_usuario(db)
    h = cabeceras(token)
    antes = cliente.get("/cuenta/jugador", headers=h).json()
    assert antes["datos"]["direccion"] is None and antes["datos"]["expuesta_politicamente"] is None
    assert antes["registrado"] and antes["faltan"] == []  # quien ya estaba no tiene que volver a llenar nada

    def _guardar(**cambio):  # type: ignore[no-untyped-def]
        r = cliente.put("/cuenta/jugador", json=cambio, headers=h)
        assert r.status_code == 200, r.text
        return r.json()

    reg = _guardar(direccion="  Calle 10   # 20-30, apto 401 ", expuesta_politicamente=False)
    assert reg["datos"]["direccion"] == "Calle 10 # 20-30, apto 401"
    assert reg["datos"]["expuesta_politicamente"] is False  # «no» es una respuesta, no un dato vacío
    assert reg["origenes"]["direccion"]["origen"] == reg["origenes"]["expuesta_politicamente"]["origen"] == "manual"
    reg = _guardar(expuesta_politicamente=True)  # lo que no se manda se conserva
    assert reg["datos"]["expuesta_politicamente"] is True and reg["datos"]["direccion"].startswith("Calle 10")
    r = cliente.put("/cuenta/jugador", json={"direccion": "ab"}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["detalles"]["campo"] == "direccion"
    db.expire_all()
    assert db.get(DatosJugador, u.id).expuesta_politicamente is True
