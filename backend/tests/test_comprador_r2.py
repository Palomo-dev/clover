"""Comprador, segunda ronda: campos aditivos (C1, C2, C7, C9, C10, C15, reservas), filtros y orden de C1,
elegir al azar sin reservar y bloques en varios niveles (C4), y disponibilidad en vivo (conteos con ETag y
Server-Sent Events)."""

import json
from datetime import timedelta

from sqlalchemy import select, text

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import en_vivo
from app.modulos.boletos.modelos import NumeroRifa
from app.modulos.pagos import servicio as pagos
from app.modulos.sorteos.modelos import Sorteo
from tests.fabricas import (
    cabeceras,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    ir_a,
    proxima_fecha,
    vender,
    vender_masivo,
)


def _preparar(db, **rifa):
    rifador, _ = crear_rifador(db)
    moto = crear_rifa(db, rifador, **rifa)
    laura, token = crear_usuario(db, documento="1000004821")
    return rifador, moto, laura, token


def _codigo_usuario(db, usuario) -> str:
    db.expire_all()
    return db.scalar(select(Usuario.codigo).where(Usuario.id == usuario.id))


def _comprar(cliente, db, rifa, token, numeros_):
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": numeros_}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    p = cliente.post(f"/reservas/{rid}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert p.status_code == 201, p.text
    db.expire_all()
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, p.json()["referencia"]), "aprobado", None)
    a = cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    assert a.status_code == 200, a.text
    return rid


def _sorteo_confirmado(db, rifa, premio_mayor="5427", serie="117", ganador=427):
    db.execute(text("UPDATE rifas SET estado = 'sorteada' WHERE id = :r"), {"r": rifa.id})
    s = Sorteo(
        rifa_id=rifa.id,
        intento=1,
        loteria_codigo=rifa.loteria_codigo,
        fecha_sorteo=rifa.fecha_sorteo,
        cifras=3,
        estado="confirmado",
        numero_premio_mayor=premio_mayor,
        serie=serie,
        numero_ganador=ganador,
        resultado="ganador_vendido",
        confirmado_en=rifa.fecha_sorteo,
    )
    db.add(s)
    db.commit()


# ---- C1 · Tarjeta y filtros -------------------------------------------------------------------------


def test_tarjeta_de_c1_trae_lo_que_antes_pedia_la_ficha(cliente, db):
    rifador, moto, laura, _token = _preparar(db)
    vender(db, moto, [1, 2, 3], laura)
    _otro, token_otro = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    r = cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [10]}, headers=cabeceras(token_otro))
    assert r.status_code == 201, r.text
    r = cliente.get("/rifas")
    assert r.status_code == 200, r.text
    t = r.json()["items"][0]
    codigo_rifador = _codigo_usuario(db, rifador)
    assert codigo_rifador.startswith("US-")
    assert t["valor_premio"] == 32_000_000
    assert t["cierre_ventas_en"].endswith("-05:00")
    assert t["reservados"] == 1
    assert t["vendidos"] == 3
    assert t["estado"] == "en_venta"
    assert t["rifador_id"] == codigo_rifador
    assert t["rifador"]["id"] == codigo_rifador
    assert t["categoria_codigo"] == "motos"
    assert t["grupo"] == "motos"
    # Lo de la primera ronda sigue igual.
    assert t["rifador"]["nombre"] == "Motos del Valle S.A.S."
    assert t["progreso"].startswith("0 % vendido")


def test_ficha_de_c2_trae_ancho_serie_rifador_y_preguntas(cliente, db):
    rifador, moto, _laura, _ = _preparar(db)
    f = cliente.get(f"/rifas/{moto.codigo}").json()
    assert f["ancho_numero"] == 4
    assert f["usa_serie"] is False
    assert f["cifras_ganadoras"] == 3
    assert f["preguntas"] == 0
    assert f["rifador_id"] == _codigo_usuario(db, rifador)
    assert f["rifador"]["id"] == f["rifador_id"]
    assert f["categoria_codigo"] == "motos"
    assert f["sorteo"]["cifras"] == 3  # lo viejo no cambia

    grande = crear_rifa(db, rifador, cantidad=100_000, precio=2_000, valor_premio=80_000_000, con_numeros=False)
    g = cliente.get(f"/rifas/{grande.codigo}").json()
    assert g["ancho_numero"] == 5
    assert g["usa_serie"] is True
    assert g["cifras_ganadoras"] == 5


def _rifa(db, rifador, nombre, categoria, cantidad=1000, **extra):
    precio = {100: 800_000, 1000: 80_000, 10_000: 8_000}[cantidad]
    return crear_rifa(db, rifador, nombre=nombre, categoria=categoria, cantidad=cantidad, precio=precio, **extra)


def test_filtros_por_grupo_y_varias_categorias(cliente, db):
    rifador, _ = crear_rifador(db)
    _rifa(db, rifador, "iPhone 17 Pro", "Celulares")
    _rifa(db, rifador, "Portátil", "Computadores y tecnología")
    _rifa(db, rifador, "Moto", "Motos")
    _rifa(db, rifador, "Sofá", "Hogar y muebles")

    tecnologia = cliente.get("/rifas", params={"grupo": "tecnologia"}).json()
    assert {t["nombre"] for t in tecnologia["items"]} == {"iPhone 17 Pro", "Portátil"}
    assert {t["grupo"] for t in tecnologia["items"]} == {"tecnologia"}

    varias = cliente.get("/rifas", params={"categorias": "motos,Hogar y muebles"}).json()
    assert {t["nombre"] for t in varias["items"]} == {"Moto", "Sofá"}
    assert varias["total"] == 2

    # `categoria` (nombre exacto, primera ronda) sigue funcionando.
    assert cliente.get("/rifas", params={"categoria": "Motos"}).json()["total"] == 1

    r = cliente.get("/rifas", params={"grupo": "no-existe"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "GRUPO_NO_PERMITIDO"
    r = cliente.get("/rifas", params={"categorias": "motos,juguetes"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CATEGORIA_NO_PERMITIDA"


def test_filtro_por_tramos_de_cantidad(cliente, db):
    rifador, _ = crear_rifador(db)
    _rifa(db, rifador, "Cien", "Motos", cantidad=100)
    _rifa(db, rifador, "Mil", "Motos", cantidad=1000)
    _rifa(db, rifador, "Diez mil", "Motos", cantidad=10_000)

    def nombres(**params):
        return {t["nombre"] for t in cliente.get("/rifas", params=params).json()["items"]}

    assert nombres(cantidad_min=1001) == {"Diez mil"}  # «más de 1.000»
    assert nombres(cantidad_max=1000) == {"Cien", "Mil"}
    assert nombres(cantidad_min=101, cantidad_max=1000) == {"Mil"}
    assert nombres(cantidad=100) == {"Cien"}  # exacta, como antes


def test_orden_mas_vendidas_por_porcentaje(cliente, db):
    rifador, _ = crear_rifador(db)
    laura, _ = crear_usuario(db)
    mil = _rifa(db, rifador, "Mil", "Motos", cantidad=1000)
    cien = _rifa(db, rifador, "Cien", "Motos", cantidad=100)
    _rifa(db, rifador, "Nada", "Motos", cantidad=1000)
    vender_masivo(db, mil, 300, laura)  # 30 %
    vender_masivo(db, cien, 50, laura)  # 50 %
    orden = [t["nombre"] for t in cliente.get("/rifas", params={"orden": "mas_vendidas"}).json()["items"]]
    assert orden == ["Cien", "Mil", "Nada"]


def test_orden_recomendadas_usa_los_intereses(cliente, db):
    rifador, _ = crear_rifador(db)
    _rifa(db, rifador, "Moto", "Motos", fecha_sorteo=proxima_fecha(4, 31))
    _rifa(db, rifador, "iPhone", "Celulares", fecha_sorteo=proxima_fecha(4, 60))
    laura, token = crear_usuario(db)
    laura.intereses = ["tecnologia"]
    db.commit()

    con_sesion = cliente.get("/rifas", params={"orden": "recomendadas"}, headers=cabeceras(token)).json()
    assert [t["nombre"] for t in con_sesion["items"]] == ["iPhone", "Moto"]
    # Sin sesión: el sorteo más cercano.
    sin_sesion = cliente.get("/rifas", params={"orden": "recomendadas"}).json()
    assert [t["nombre"] for t in sin_sesion["items"]] == ["Moto", "iPhone"]


# ---- Reservas, C7, C9, C10 ----------------------------------------------------------------------------


def test_reserva_trae_creada_en(cliente, db):
    _rifador, moto, _laura, token = _preparar(db)
    r = cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [427]}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    creada = r.json()["creada_en"]
    assert creada and creada.endswith("-05:00")
    d = cliente.get(f"/reservas/{r.json()['id']}", headers=cabeceras(token)).json()
    assert d["creada_en"] is not None
    # Sin sesión también.
    anonima = cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [428]})
    assert anonima.json()["creada_en"] is not None


def test_talon_c7_y_detalle_c10_con_fecha_y_valor(cliente, db):
    rifador, moto, _laura, token = _preparar(db)
    rid = _comprar(cliente, db, moto, token, [427])
    res = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    talon = res["boletos"][0]
    assert talon["valor"] == 80_000
    assert talon["comprado_en"].endswith("-05:00")
    assert talon["codigo_verificacion"].startswith("ENSAYO-CLV-0427-")
    assert talon["codigo_corto"] == talon["codigo_verificacion"].removeprefix("ENSAYO-")
    assert talon["titular"] == "Laura R."

    detalle = cliente.get(f"/boletos/{talon['id']}", headers=cabeceras(token)).json()
    assert detalle["talon"]["comprado_en"] == talon["comprado_en"]
    assert detalle["valor"] == 80_000
    assert detalle["comprado_en"] is not None
    assert detalle["rifador_id"] == _codigo_usuario(db, rifador)
    pasos = {p["clave"]: p for p in detalle["linea_tiempo"]}
    assert pasos["compra"]["fecha"] is not None
    assert pasos["cierre_ventas"]["fecha"] is not None
    assert pasos["sorteo"]["fecha"] is not None
    assert pasos["resultado"]["fecha"] is None
    assert pasos["entrega"]["fecha"] is None


def test_mis_boletos_c9_traen_codigo_fecha_y_valor(cliente, db):
    rifador, moto, laura, token = _preparar(db)
    vender(db, moto, [427, 428], laura)
    r = cliente.get("/boletos", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    grupo = r.json()["items"][0]
    assert grupo["rifa"]["rifador_id"] == _codigo_usuario(db, rifador)
    b = grupo["boletos"][0]
    assert b["numero_texto"] == "0427"
    assert b["codigo_verificacion"].startswith("ENSAYO-CLV-0427-")
    assert b["codigo_corto"].startswith("CLV-0427-")
    assert b["comprado_en"] is not None
    assert b["precio_pagado"] == 80_000
    assert b["titular"] == "Laura Restrepo"
    assert b["estado"] == "vigente"


# ---- C15 · Verificador --------------------------------------------------------------------------------


def test_verificador_c15_trae_datos_sin_leer_textos(cliente, db):
    rifador, moto, laura, _ = _preparar(db)
    vendidos = vender(db, moto, [427, 5], laura)
    codigo = vendidos[0].codigo_verificacion
    corto = codigo.removeprefix("ENSAYO-")
    v = cliente.get(f"/verificador/{corto}")
    assert v.status_code == 200, v.text
    d = v.json()
    assert d["codigo_corto"] == corto
    assert d["rifa_codigo"] == moto.codigo
    assert d["cantidad_boletos"] == 1000
    assert d["vendidos"] == 2
    assert d["cierre_ventas_en"].endswith("-05:00")
    assert d["fecha_sorteo"].endswith("-05:00")
    assert d["loteria"] == "Lotería de Medellín"
    assert d["regla"] == "las 3 últimas cifras del número del premio mayor"
    assert d["cifras"] == 3 and d["ancho_numero"] == 4 and d["usa_serie"] is False
    assert d["resultado_sorteo"] is None
    assert d["comprado_en"] is not None
    assert d["rifador_id"] == _codigo_usuario(db, rifador)
    pasos = {p["clave"]: p for p in d["historial"]}
    assert pasos["autorizada"]["fecha"] is not None
    assert pasos["en_venta"]["fecha"] is not None
    assert pasos["resultado"]["fecha"] is None
    # El código con prefijo también sirve.
    assert cliente.get(f"/verificador/{codigo}").json()["codigo_corto"] == corto

    _sorteo_confirmado(db, moto)
    d = cliente.get(f"/verificador/{corto}").json()
    assert d["resultado"] == "valido"  # el campo viejo no cambia de significado
    assert d["resultado_sorteo"]["numero_premio_mayor"] == "5427"
    assert d["resultado_sorteo"]["serie"] == "117"
    assert d["resultado_sorteo"]["numero_ganador"] == 427
    assert d["resultado_sorteo"]["numero_ganador_texto"] == "0427"
    assert d["estado_boleto"] == "ganador"
    assert {p["clave"]: p for p in d["historial"]}["resultado"]["fecha"] is not None


# ---- C4 · Al azar y bloques ---------------------------------------------------------------------------


def test_azar_elige_libres_sin_reservar(cliente, db):
    _rifador, moto, laura, _ = _preparar(db, cantidad=100, precio=800_000)
    vender_masivo(db, moto, 90, laura, excepto={95, 96, 97, 98, 99, 3, 7, 11, 13, 17})
    antes = cliente.get(f"/rifas/{moto.codigo}/conteos").json()
    r = cliente.get(f"/rifas/{moto.codigo}/numeros/azar", params={"cantidad": 4, "excluir": "95,96"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["reservados"] is False and d["cantidad"] == 4
    assert set(d["numeros"]) <= {97, 98, 99, 3, 7, 11, 13, 17}
    assert d["numeros_texto"][0] == f"{d['numeros'][0]:04d}"
    despues = cliente.get(f"/rifas/{moto.codigo}/conteos").json()
    assert (despues["disponibles"], despues["reservados"], despues["version"]) == (
        antes["disponibles"],
        antes["reservados"],
        antes["version"],
    )
    # Quedan 10 libres: si piden 10 sin los 2 excluidos, devuelve 8 y lo dice.
    d = cliente.get(f"/rifas/{moto.codigo}/numeros/azar", params={"cantidad": 10, "excluir": "95,96"}).json()
    assert d["cantidad"] == 8 and d["mensaje"] == "Solo quedan 8 números disponibles."
    r = cliente.get(f"/rifas/{moto.codigo}/numeros/azar", params={"cantidad": 11})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "LIMITE_NUMEROS"


def test_azar_en_rifa_grande_es_uniforme_y_no_repite(cliente, db):
    _rifador, rifa, _laura, _ = _preparar(db, cantidad=10_000, precio=8_000)
    d = cliente.get(f"/rifas/{rifa.codigo}/numeros/azar", params={"cantidad": 10}).json()
    assert len(set(d["numeros"])) == 10
    estados = set(
        db.scalars(select(NumeroRifa.estado).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero.in_(d["numeros"])))
    )
    assert estados == {"disponible"}


def test_bloques_en_varios_niveles(cliente, db):
    _rifador, rifa, laura, _ = _preparar(db, cantidad=10_000, precio=8_000)
    vender(db, rifa, [4_000, 4_001, 4_150], laura)
    base = cliente.get(f"/rifas/{rifa.codigo}/numeros").json()
    assert base["tamano_bloque"] == 100 and len(base["bloques"]) == 100  # como antes
    assert base["desde"] == 0 and base["hasta"] == 9_999
    assert base["conteos"]["vendidos"] == 3

    nivel = cliente.get(
        f"/rifas/{rifa.codigo}/numeros", params={"desde": 4_000, "hasta": 4_999, "tamano_bloque": 100}
    ).json()
    assert len(nivel["bloques"]) == 10
    assert nivel["bloques"][0] == {
        "desde": 4_000,
        "hasta": 4_099,
        "rango": "4000–4099",
        "disponibles": 98,
        "reservados": 0,
        "vendidos": 2,
        "texto": "98 disponibles",
    }
    assert nivel["bloques"][1]["vendidos"] == 1
    assert nivel["conteos"]["vendidos"] == 3  # los conteos siguen siendo de la rifa entera

    fino = cliente.get(f"/rifas/{rifa.codigo}/numeros", params={"desde": 4_000, "hasta": 4_099}).json()
    assert fino["tamano_bloque"] == 1 and len(fino["bloques"]) == 100

    r = cliente.get(f"/rifas/{rifa.codigo}/numeros", params={"desde": 4_000})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "RANGO_INCOMPLETO"
    r = cliente.get(f"/rifas/{rifa.codigo}/numeros", params={"tamano_bloque": 1})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "BLOQUES_DEMASIADOS"
    r = cliente.get(f"/rifas/{rifa.codigo}/numeros", params={"desde": 9_000, "hasta": 10_000})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NUMERO_FUERA_DE_RANGO"


# ---- Disponibilidad en vivo ---------------------------------------------------------------------------


def test_conteos_con_etag_y_304(cliente, db):
    _rifador, moto, _laura, token = _preparar(db)
    r = cliente.get(f"/rifas/{moto.codigo}/conteos")
    assert r.status_code == 200, r.text
    etag = r.headers["etag"]
    d = r.json()
    assert etag == f'"v{d["version"]}"'
    assert (d["emitidos"], d["disponibles"], d["reservados"], d["vendidos"]) == (1000, 1000, 0, 0)
    assert d["en_vivo"] == "En vivo · 0 en reserva ahora"

    sin_cambios = cliente.get(f"/rifas/{moto.codigo}/conteos", headers={"If-None-Match": etag})
    assert sin_cambios.status_code == 304
    assert sin_cambios.headers["etag"] == etag
    assert sin_cambios.content == b""

    cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [427]}, headers=cabeceras(token))
    cambio = cliente.get(f"/rifas/{moto.codigo}/conteos", headers={"If-None-Match": etag})
    assert cambio.status_code == 200
    assert cambio.headers["etag"] != etag
    assert cambio.json()["reservados"] == 1

    assert cliente.get("/rifas/RF-99999/conteos").status_code == 404


def test_version_cambia_si_se_reserva_y_se_cancela(cliente, db):
    """Aunque los conteos vuelvan a ser iguales, la versión cambia (otra persona pudo tomar otro número)."""
    _rifador, moto, _laura, token = _preparar(db)
    v0 = cliente.get(f"/rifas/{moto.codigo}/conteos").json()["version"]
    r = cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [427]}, headers=cabeceras(token))
    cliente.delete(f"/reservas/{r.json()['id']}", headers=cabeceras(token))
    c = cliente.get(f"/rifas/{moto.codigo}/conteos").json()
    assert c["reservados"] == 0 and c["version"] != v0


def _eventos(lineas, cuantos: int, nombre: str = "conteos") -> list[dict]:
    """Lee el flujo hasta juntar `cuantos` eventos con ese nombre."""
    salida, actual = [], {}
    for linea in lineas:
        if linea.startswith("event: "):
            actual = {"event": linea[7:]}
        elif linea.startswith("id: "):
            actual["id"] = linea[4:]
        elif linea.startswith("data: "):
            actual["data"] = json.loads(linea[6:])
        elif linea == "" and actual:
            if actual.get("event") == nombre:
                salida.append(actual)
                if len(salida) == cuantos:
                    return salida
            actual = {}
    return salida


def test_sse_envia_conteos_al_conectar_y_al_cambiar(cliente, db, monkeypatch):
    monkeypatch.setattr(en_vivo, "INTERVALO_SEGUNDOS", 0.05)
    monkeypatch.setattr(en_vivo, "DURACION_SEGUNDOS", 20)
    _rifador, moto, _laura, token = _preparar(db)
    with cliente.stream("GET", f"/rifas/{moto.codigo}/numeros/eventos") as r:
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("text/event-stream")
        lineas = r.iter_lines()
        primero = _eventos(lineas, 1)[0]
        assert primero["data"]["reservados"] == 0
        assert primero["id"] == str(primero["data"]["version"])
        res = cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [427, 428]}, headers=cabeceras(token))
        assert res.status_code == 201
        segundo = _eventos(lineas, 1)[0]
        assert segundo["data"]["reservados"] == 2
        assert segundo["data"]["disponibles"] == 998
        assert segundo["data"]["version"] != primero["data"]["version"]


def test_sse_latido_y_fin_para_reconectar(cliente, db, monkeypatch):
    monkeypatch.setattr(en_vivo, "INTERVALO_SEGUNDOS", 0.05)
    monkeypatch.setattr(en_vivo, "LATIDO_SEGUNDOS", 0.1)
    monkeypatch.setattr(en_vivo, "DURACION_SEGUNDOS", 0.6)
    _rifador, moto, _laura, _ = _preparar(db)
    with cliente.stream("GET", f"/rifas/{moto.codigo}/numeros/eventos") as r:
        texto = "\n".join(r.iter_lines())  # el servidor cierra solo
    assert texto.startswith("retry: ")
    assert ": ping" in texto
    assert "event: fin" in texto
    assert texto.count("event: conteos") == 1  # sin cambios no repite los conteos


def test_sse_de_rifa_que_no_existe_es_404_json(cliente, db):
    r = cliente.get("/rifas/RF-99999/numeros/eventos")
    assert r.status_code == 404
    assert r.json()["error"]["codigo"] == "RIFA_NO_ENCONTRADA"


def test_conteos_vencen_reservas(cliente, db):
    _rifador, moto, _laura, token = _preparar(db)
    cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [1]}, headers=cabeceras(token))
    assert cliente.get(f"/rifas/{moto.codigo}/conteos").json()["reservados"] == 1
    ir_a(reloj.ahora() + timedelta(minutes=30))
    assert cliente.get(f"/rifas/{moto.codigo}/conteos").json()["reservados"] == 0
