"""Reglas decididas el 23 y el 24/12/2026: hasta 100 boletos por compra, compra mínima optativa, cierre el día hábil
anterior a las 23:00, plazos del premio y dónde se vende cada rifa."""

from datetime import date, datetime, timedelta

import pytest
from sqlalchemy import func, select, text

from app.core import reloj
from app.core.dinero import formato_pesos
from app.modulos.boletos import servicio as boletos
from app.modulos.boletos.modelos import Boleto, NumeroRifa
from app.modulos.catalogo import festivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import premio
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.jugadores.modelos import Municipio
from app.modulos.rifas import lugares, reglas
from tests.fabricas import (
    cabeceras,
    crear_admin,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    en_bogota,
    ir_a,
    vender_masivo,
)
from tests.test_boletos import _avisar, _pagar, _reservar
from tests.test_rifas import HOY, _rifa, crear_completa, decidir, pagar

MEDELLIN = {"latitud": 6.2476, "longitud": -75.5658, "precision_m": 12}
BOGOTA = {"latitud": 4.6493, "longitud": -74.0617, "precision_m": 12}
MADRID = {"latitud": 40.4168, "longitud": -3.7038, "precision_m": 12}


def _error(r):
    return r.json()["error"]


def _reservados(db, rifa) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.estado == "reservado"))


# ---- 1 · Cien boletos por compra ------------------------------------------------------------------------


def test_cien_boletos_se_reservan_se_pagan_y_quedan_con_su_codigo(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=10_000, precio=8_000)
    _, token = crear_usuario(db)
    r = _reservar(cliente, rifa, list(range(60)), token, al_azar=40)
    assert r.status_code == 201, r.text
    assert r.json()["cantidad"] == 100 and r.json()["total"] == 800_000
    p = _pagar(cliente, r.json()["id"], token)
    a = _avisar(cliente, db, p.json()["referencia"], "aprobado")
    assert a.json()["efecto"] == "boletos_emitidos", a.text
    codigos = list(db.scalars(select(Boleto.codigo_verificacion).where(Boleto.rifa_id == rifa.id)))
    assert len(codigos) == 100 and len(set(codigos)) == 100
    fin = cliente.get(f"/reservas/{r.json()['id']}/resultado", headers=cabeceras(token)).json()
    assert len(fin["boletos"]) == 100
    assert fin["textos"][0].startswith("Tus 100 boletos ya están a tu nombre: ") and " y 90 más" in fin["textos"][0]


def test_ciento_uno_no_se_puede_ni_elegidos_ni_al_azar(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=1000)
    _, token = crear_usuario(db)
    for pedidos, azar in ((list(range(101)), 0), ([], 101), (list(range(100)), 1)):
        r = _reservar(cliente, rifa, pedidos, token, al_azar=azar)
        assert r.status_code == 422 and _error(r)["codigo"] == "LIMITE_NUMEROS"
        assert _error(r)["detalles"] == {"maximo": 100}
    assert _reservados(db, rifa) == 0
    d = cliente.get(f"/rifas/{rifa.codigo}/numeros/azar", params={"cantidad": 100})
    assert d.status_code == 200 and len(set(d.json()["numeros"])) == 100


def test_cien_al_azar_cuando_quedan_pocos(cliente, db):
    """Casi agotada: el sorteo por rechazo no alcanza y se completa con los que quedan, sin repetir."""
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=1000)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    vender_masivo(db, rifa, 895, otro)
    _, token = crear_usuario(db)
    r = _reservar(cliente, rifa, [], token, al_azar=100)
    assert r.status_code == 201 and set(r.json()["numeros"]) <= set(range(895, 1000))
    r = _reservar(cliente, rifa, [], token, al_azar=6)
    assert r.status_code == 409 and _error(r)["codigo"] == "NUMEROS_NO_DISPONIBLES"
    assert _reservados(db, rifa) == 100


def test_si_uno_de_cien_se_fue_el_mensaje_no_enumera_los_demas(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=1000)
    _, token = crear_usuario(db)
    assert _reservar(cliente, rifa, [50]).status_code == 201
    r = _reservar(cliente, rifa, list(range(100)), token)
    assert r.status_code == 409
    assert _error(r)["mensaje"] == "1 número ya no está disponible: 0050. ¿Quieres reservar los otros 99?"
    assert len(_error(r)["detalles"]["disponibles_de_tu_seleccion"]) == 99
    assert _reservados(db, rifa) == 1  # todo o nada


# ---- 2 · Compra mínima --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("precio", "maximo"),
    [(500, 100), (1_000, 100), (1_001, 99), (2_000, 50), (50_000, 2), (50_001, 1), (150_000, 1)],
)
def test_tope_de_la_compra_minima(db, precio, maximo):
    params = catalogo.parametros(db)
    assert reglas.maximo_compra_minima(params, precio) == maximo
    assert reglas.problema_compra_minima(params, precio, maximo) is None
    assert reglas.problema_compra_minima(params, precio, maximo + 1)


def _borrador(cliente, h) -> str:
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    r = cliente.put(f"/rifador/rifas/{codigo}/premio", headers=h, json={"valor": 1_000_000}, params={"parcial": True})
    assert r.status_code == 200, r.text
    return codigo


def test_la_compra_minima_se_valida_al_guardar(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    url = f"/rifador/rifas/{_borrador(cliente, h)}/numeros"
    base = {"cantidad": 1000, "precio": 2_000}
    n = cliente.put(url, headers=h, json=base).json()["numeros"]
    assert n["compra_minima"] == 1 and n["compra_minima_detalle"]["texto"] == "Sin compra mínima"
    assert n["compra_minima_detalle"]["maximo"] == 50
    r = cliente.put(url, headers=h, json={**base, "compra_minima": 5})
    assert r.status_code == 200, r.text
    assert r.json()["numeros"]["compra_minima_detalle"]["texto"] == "Desde 5 boletos: $ 10.000"
    r = cliente.put(url, headers=h, json={**base, "compra_minima": 51})
    assert r.status_code == 422 and _error(r)["codigo"] == "COMPRA_MINIMA_INVALIDA"
    assert _error(r)["mensaje"] == "Con boletos de $ 2.000, la compra mínima llega hasta 50 boletos ($ 100.000)."
    assert _error(r)["detalles"]["maximo"] == 50
    # Subir el precio con el mínimo puesto tampoco puede pasar el tope, y también se valida a medias.
    r = cliente.put(url, headers=h, json={"compra_minima": 60}, params={"parcial": True})
    assert _error(r)["codigo"] == "COMPRA_MINIMA_INVALIDA"
    assert cliente.put(url, headers=h, json={**base, "compra_minima": 0}).status_code == 422
    # Con null se quita.
    assert cliente.put(url, headers=h, json={**base, "compra_minima": None}).json()["numeros"]["compra_minima"] == 1


def test_no_se_envia_con_una_compra_minima_que_ya_no_cumple(cliente, db):
    ir_a(HOY)
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = crear_completa(cliente, h, cantidad=1000, precio=2_000, valor=1_000_000)
    rifa = _rifa(db, codigo)
    rifa.compra_minima = 60  # quedó de antes de un cambio de tope
    db.commit()
    r = cliente.post(
        f"/rifador/rifas/{codigo}/pago-previo",
        headers=h,
        json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True},
    )
    assert r.status_code == 422 and _error(r)["codigo"] == "RIFA_INCOMPLETA"
    assert [f["codigo"] for f in _error(r)["detalles"]["faltantes"]] == ["COMPRA_MINIMA_INVALIDA"]


def test_la_compra_minima_no_cambia_despues_de_enviar(cliente, db):
    rifador, token = crear_rifador(db)
    for estado in ("en_revision", "autorizada", "en_venta"):
        rifa = crear_rifa(db, rifador, estado=estado, precio=2_000, valor_premio=1_000_000, compra_minima=5)
        r = cliente.put(f"/rifador/rifas/{rifa.codigo}/numeros", headers=cabeceras(token), json={"compra_minima": 2})
        assert r.status_code == 409 and _error(r)["codigo"] == "RIFA_NO_EDITABLE"


def test_con_la_rifa_en_venta_el_minimo_solo_baja(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    rifa = crear_rifa(db, rifador, estado="en_venta", precio=2_000, valor_premio=1_000_000, compra_minima=5)
    url = f"/rifador/rifas/{rifa.codigo}/compra-minima"
    for igual_o_mas in (5, 6):
        r = cliente.put(url, headers=h, json={"cantidad": igual_o_mas})
        assert r.status_code == 422 and _error(r)["codigo"] == "COMPRA_MINIMA_SOLO_BAJA"
    assert cliente.put(url, headers=h, json={"cantidad": 0}).status_code == 422
    r = cliente.put(url, headers=h, json={"cantidad": 2})
    assert r.status_code == 200 and r.json()["numeros"]["compra_minima"] == 2, r.text
    assert cliente.get(f"/rifas/{rifa.codigo}/numeros").json()["compra_minima_vigente"] == 2
    r = cliente.put(url, headers=h, json={"cantidad": 1})
    assert r.json()["numeros"]["compra_minima_detalle"]["texto"] == "Sin compra mínima"
    _, ajeno = crear_rifador(db, "Otra Empresa S.A.S.")
    assert cliente.put(url, headers=cabeceras(ajeno), json={"cantidad": 1}).status_code == 404
    guardada = crear_rifa(db, rifador, estado="en_revision", precio=2_000, valor_premio=1_000_000, compra_minima=5)
    r = cliente.put(f"/rifador/rifas/{guardada.codigo}/compra-minima", headers=h, json={"cantidad": 2})
    assert r.status_code == 409 and _error(r)["codigo"] == "COMPRA_MINIMA_SIN_VENTA"


@pytest.mark.parametrize(
    ("imei", "sirve"),
    [
        ("356789104512346", True),
        ("35 678910 451234-6", True),
        ("356789104512345", False),  # la última cifra no cuadra
        ("35678910451234", False),
        ("000000000000000", False),
        ("35678910451234A", False),
    ],
)
def test_imei(imei, sirve):
    assert reglas.imei_valido(imei) is sirve


def test_comprar_menos_del_minimo_no_se_puede(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, precio=2_000, valor_premio=1_000_000, compra_minima=5)
    _, token = crear_usuario(db)
    r = _reservar(cliente, rifa, [1, 2, 3, 4], token)
    assert r.status_code == 422
    assert _error(r) == {
        "codigo": "COMPRA_MINIMA",
        "mensaje": "En esta rifa la compra mínima es de 5 boletos ($ 10.000). Llevas 4: elige 1 más.",
        "detalles": {"minimo": 5, "elegidos": 4, "disponibles": 1000, "pago_minimo": 10_000},
    }
    assert _reservados(db, rifa) == 0
    assert _reservar(cliente, rifa, [1, 2], token, al_azar=3).status_code == 201
    n = cliente.get(f"/rifas/{rifa.codigo}/numeros").json()
    assert (n["compra_minima"], n["compra_minima_vigente"], n["pago_minimo"]) == (5, 5, 10_000)


def test_si_quedan_menos_que_el_minimo_se_compra_lo_que_queda(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=100, precio=2_000, valor_premio=100_000, compra_minima=5)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    vender_masivo(db, rifa, 95, otro)
    _, token = crear_usuario(db)
    # Quedan 5, justo el mínimo: todavía se exige.
    assert _error(_reservar(cliente, rifa, [95], token))["codigo"] == "COMPRA_MINIMA"
    vender_masivo(db, rifa, 1, otro, excepto=set(range(95)))
    ficha = cliente.get(f"/rifas/{rifa.codigo}").json()
    assert ficha["compra_minima"] == 5 and ficha["compra_minima_vigente"] == 1
    r = _reservar(cliente, rifa, [96], token)
    assert r.status_code == 201, r.text
    assert _reservar(cliente, rifa, [], token, al_azar=3).status_code == 201


def test_si_te_quitan_numeros_y_no_llegas_al_minimo_el_mensaje_lo_dice(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, precio=2_000, valor_premio=1_000_000, compra_minima=5)
    _, token = crear_usuario(db)
    assert _reservar(cliente, rifa, [1, 2, 3, 4, 5]).status_code == 201
    r = _reservar(cliente, rifa, [5, 6, 7, 8, 9], token)
    assert r.status_code == 409 and _error(r)["codigo"] == "NUMEROS_NO_DISPONIBLES"
    assert _error(r)["mensaje"].endswith("Elige otros: la compra mínima es de 5 boletos.")


def test_la_compra_minima_sale_en_lista_ficha_y_simulador(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, precio=2_000, valor_premio=1_000_000, compra_minima=5)
    [tarjeta] = cliente.get("/rifas").json()["items"]
    assert tarjeta["compra_minima"] == 5 and tarjeta["pago_minimo"] == 10_000
    ficha = cliente.get(f"/rifas/{rifa.codigo}").json()
    assert ficha["pago_minimo"] == 10_000 and "Compra mínima" in [r["titulo"] for r in ficha["reglas"]]
    cuerpo = {"cantidad": 1000, "precio": 2_000, "valor_premio": 1_000_000}
    s = cliente.post("/simulaciones", json={**cuerpo, "compra_minima": 5}).json()["compra_minima"]
    assert (s["cantidad"], s["maximo"], s["pago_minimo"], s["cumple"]) == (5, 50, 10_000, True)
    s = cliente.post("/simulaciones", json={**cuerpo, "compra_minima": 51}).json()["compra_minima"]
    assert s["cumple"] is False and "hasta 50 boletos" in s["mensaje"]
    assert cliente.post("/simulaciones", json=cuerpo).json()["compra_minima"]["cantidad"] == 1


# ---- 3 · Cierre de ventas: día hábil anterior, 23:00 -----------------------------------------------------------

FESTIVOS = {
    2026: "01-01 01-12 03-23 04-02 04-03 05-01 05-18 06-08 06-15 06-29 07-20 08-07 08-17 10-12 11-02 11-16 12-08 12-25",
    2027: "01-01 01-11 03-22 03-25 03-26 05-01 05-10 05-31 06-07 07-05 07-20 08-07 08-16 10-18 11-01 11-15 12-08 12-25",
    2028: "01-01 01-10 03-20 04-13 04-14 05-01 05-29 06-19 06-26 07-03 07-20 08-07 08-21 10-16 11-06 11-13 12-08 12-25",
    2029: "01-01 01-08 03-19 03-29 03-30 05-01 05-14 06-04 06-11 07-02 07-20 08-07 08-20 10-15 11-05 11-12 12-08 12-25",
    2030: "01-01 01-07 03-25 04-18 04-19 05-01 06-03 06-24 07-01 07-20 08-07 08-19 10-14 11-04 11-11 12-08 12-25",
}


@pytest.mark.parametrize("anio", sorted(FESTIVOS))
def test_festivos_de_colombia(anio):
    esperados = [date.fromisoformat(f"{anio}-{d}") for d in FESTIVOS[anio].split()]
    assert sorted(festivos.festivos_de(anio)) == esperados


@pytest.mark.parametrize(
    ("sorteo", "cierre"),
    [
        ("2027-01-15", "2027-01-14"),  # viernes → jueves
        ("2026-11-23", "2026-11-20"),  # lunes → viernes
        ("2026-12-09", "2026-12-07"),  # miércoles después de la Inmaculada (martes) → lunes
        ("2026-11-17", "2026-11-13"),  # martes después del puente → viernes anterior
        ("2026-11-16", "2026-11-13"),  # sorteo en lunes festivo → viernes
        ("2026-12-25", "2026-12-24"),  # sorteo en festivo entre semana → la víspera
        ("2026-12-26", "2026-12-24"),  # sábado después de Navidad (viernes)
        ("2027-03-27", "2027-03-24"),  # Sábado Santo → miércoles
        ("2027-01-02", "2026-12-31"),  # cruza de año
    ],
)
def test_cierre_el_dia_habil_anterior_a_las_23(db, sorteo, cierre):
    params = catalogo.parametros(db)
    en = catalogo.cierre_de_ventas(db, params, date.fromisoformat(sorteo))
    assert en == en_bogota(date.fromisoformat(cierre), "23:00")


def test_un_festivo_agregado_a_la_tabla_tambien_cuenta(db):
    db.execute(text("INSERT INTO festivos (fecha, nombre) VALUES ('2027-01-14', 'Día cívico')"))
    en = catalogo.cierre_de_ventas(db, catalogo.parametros(db), date(2027, 1, 15))
    db.rollback()
    assert en == en_bogota(date(2027, 1, 13), "23:00")


def test_el_cierre_se_ve_en_el_borrador_y_frena_la_venta(cliente, db):
    ir_a(HOY)
    _, token = crear_rifador(db)
    _, token_admin = crear_admin(db)
    h, ha = cabeceras(token), cabeceras(token_admin)
    codigo = crear_completa(cliente, h)  # sorteo el viernes 15/01/2027
    sorteo = cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()["sorteo"]
    assert datetime.fromisoformat(sorteo["cierre_ventas_en"]) == en_bogota(date(2027, 1, 14), "23:00")
    fechas = cliente.get("/loterias/medellin/fechas").json()
    cierres = [datetime.fromisoformat(f["cierre_ventas_en"]).astimezone(reloj.ZONA_NEGOCIO) for f in fechas]
    assert cierres and {(c.hour, c.minute) for c in cierres} == {(23, 0)}
    pagar(cliente, h, codigo)
    assert decidir(cliente, ha, codigo, "aprobar").status_code == 200
    rifa = _rifa(db, codigo)
    assert rifa.cierre_ventas_en == en_bogota(date(2027, 1, 14), "23:00")


def test_se_vende_hasta_las_2259_y_a_las_23_cierra(cliente, db):
    ir_a(HOY)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, fecha_sorteo=date(2027, 1, 15))
    _, token = crear_usuario(db)
    ir_a(en_bogota(date(2027, 1, 14), "22:59"))
    assert _reservar(cliente, rifa, [1], token).status_code == 201
    ir_a(en_bogota(date(2027, 1, 14), "23:00"))
    r = _reservar(cliente, rifa, [2], token)
    assert r.status_code == 409 and _error(r)["codigo"] == "VENTAS_CERRADAS"


def test_una_rifa_publicada_conserva_su_cierre(cliente, db):
    """Las publicadas con la regla anterior (3 horas antes) siguen vendiendo hasta su hora."""
    ir_a(HOY)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, fecha_sorteo=date(2027, 1, 15))
    rifa.cierre_ventas_en = en_bogota(date(2027, 1, 15), "20:00")
    db.commit()
    _, token = crear_usuario(db)
    ir_a(en_bogota(date(2027, 1, 15), "10:00"))
    assert _reservar(cliente, rifa, [1], token).status_code == 201
    ficha = cliente.get(f"/rifas/{rifa.codigo}").json()["sorteo"]
    assert ficha["cierre_texto"] == "Las ventas cierran el 15/01/2027 a las 20:00."


# ---- 4 · Plazos del premio ------------------------------------------------------------------------------------


def test_plazos_de_entrega_y_de_reclamo(db):
    desde = en_bogota(date(2027, 1, 18), "10:00")
    assert premio.plazo_entrega(db, desde, "Motos") == premio.fin_del_dia(desde + timedelta(days=30))
    for vivienda in ("Vivienda", "vivienda"):
        assert premio.plazo_entrega(db, desde, vivienda) == premio.fin_del_dia(desde + timedelta(days=90))
    assert premio.plazo_reclamo(db, desde) == premio.fin_del_dia(date(2028, 1, 18))


@pytest.mark.parametrize(("categoria", "dias"), [("Motos", 30), ("Vivienda", 90)])
def test_la_ficha_dice_los_plazos(cliente, db, categoria, dias):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, categoria=categoria)
    textos = {r["titulo"]: r["texto"] for r in cliente.get(f"/rifas/{rifa.codigo}").json()["reglas"]}
    assert "Tienes un año desde el sorteo para reclamarlo" in textos["Cómo se entrega el premio"]
    assert f"el rifador tiene {dias} días para entregarlo" in textos["Cómo se entrega el premio"]


# ---- 5 · Dónde se vende ------------------------------------------------------------------------------------------


def _en_antioquia(db, **k):
    rifador, _ = crear_rifador(db)
    return crear_rifa(db, rifador, lugar=("departamento", ["05"]), **k)


def _en_medellin(db, **k):
    rifador, _ = crear_rifador(db)
    return crear_rifa(db, rifador, lugar=("municipio", ["05001"]), **k)


def test_el_rifador_elige_donde_se_vende(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    url = f"/rifador/rifas/{_borrador(cliente, h)}/sorteo"
    s = cliente.put(url, headers=h, json={}, params={"parcial": True}).json()["sorteo"]["lugar"]
    assert (s["tipo"], s["pais"], s["codigos"], s["texto"]) == ("pais", "CO", [], "Todo el país")

    def poner(tipo, codigos, **k):
        cuerpo = {"lugar": {"tipo": tipo, "codigos": codigos, **k}}
        return cliente.put(url, headers=h, json=cuerpo, params={"parcial": True})

    s = poner("municipio", ["05266", "05001", "05001"]).json()["sorteo"]["lugar"]
    assert s["codigos"] == ["05001", "05266"] and s["texto"] == "Medellín y Envigado (Antioquia)"
    assert s["lugares"][0] == {"codigo": "05001", "nombre": "Medellín", "departamento": "Antioquia"}
    s = poner("departamento", ["05", "76"]).json()["sorteo"]["lugar"]
    assert s["texto"] == "Antioquia y Valle del Cauca"
    for tipo, codigos, extra in (
        ("municipio", [], {}),
        ("departamento", [], {}),
        ("municipio", ["99999"], {}),
        ("municipio", ["05"], {}),
        ("departamento", ["05001"], {}),
        ("pais", [], {"pais": "MX"}),
    ):
        r = poner(tipo, codigos, **extra)
        assert r.status_code == 422 and _error(r)["codigo"] == "LUGAR_INVALIDO", r.text
    # Guardar la lotería sin `lugar` no lo toca.
    s = cliente.put(url, headers=h, json={"loteria": "medellin"}, params={"parcial": True}).json()["sorteo"]["lugar"]
    assert s["codigos"] == ["05", "76"]
    assert poner("pais", ["05"]).json()["sorteo"]["lugar"]["codigos"] == []


def test_el_borrador_dice_si_ya_eligieron_donde_se_vende(cliente, db):
    """Nace con «todo el país», pero eso no lo eligió nadie hasta que la persona lo confirma."""
    _, token = crear_rifador(db)
    h = cabeceras(token)
    url = f"/rifador/rifas/{_borrador(cliente, h)}/sorteo"

    def guardar(cuerpo):
        r = cliente.put(url, headers=h, json=cuerpo, params={"parcial": True})
        assert r.status_code == 200, r.text
        return r.json()["sorteo"]

    s = guardar({"loteria": "medellin"})
    assert s["lugar"]["tipo"] == "pais" and s["lugar_elegido"] is False
    assert guardar({"lugar": {"tipo": "pais", "codigos": []}})["lugar_elegido"] is True
    assert guardar({"loteria": "bogota"})["lugar_elegido"] is True


def test_publicada_el_lugar_queda_fijo(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, lugar=("departamento", ["05"]))
    cuerpo = {"lugar": {"tipo": "pais"}}
    r = cliente.put(f"/rifador/rifas/{rifa.codigo}/sorteo", headers=cabeceras(token), json=cuerpo)
    assert r.status_code == 409 and _error(r)["codigo"] == "RIFA_NO_EDITABLE"


def test_comprar_desde_fuera_no_se_puede_y_dice_donde_si(cliente, db):
    rifa = _en_antioquia(db)
    _, token = crear_usuario(db, municipio="11001")
    r = _reservar(cliente, rifa, [1], token)
    assert r.status_code == 403
    e = _error(r)
    assert e["codigo"] == "FUERA_DEL_LUGAR_DE_VENTA"
    assert e["mensaje"].startswith("Esta rifa solo se vende en Antioquia. Según tu registro, vives en Bogotá, D. C.")
    assert e["detalles"]["lugar"]["codigos"] == ["05"]
    assert e["detalles"]["tu_lugar"]["municipio"] == "11001"
    assert _reservados(db, rifa) == 0


def test_la_ubicacion_del_dispositivo_manda_sobre_el_registro(cliente, db):
    rifa = _en_medellin(db)
    _, de_bogota = crear_usuario(db, municipio="11001")
    _, de_medellin = crear_usuario(db)
    r = _reservar(cliente, rifa, [1], de_bogota, ubicacion=MEDELLIN)
    assert r.status_code == 201, r.text
    # Al pagar sin ubicación cuenta la que dejó al reservar, no su registro.
    assert _pagar(cliente, r.json()["id"], de_bogota).status_code == 201
    r = _reservar(cliente, rifa, [2], de_medellin, ubicacion=BOGOTA)
    assert _error(r)["codigo"] == "FUERA_DEL_LUGAR_DE_VENTA" and "Según tu ubicación" in _error(r)["mensaje"]
    assert _reservar(cliente, rifa, [2], de_medellin).status_code == 201


def test_al_pagar_se_vuelve_a_comprobar(cliente, db):
    rifa = _en_medellin(db)
    _, token = crear_usuario(db)
    reserva = _reservar(cliente, rifa, [1], token).json()["id"]
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse", "ubicacion": BOGOTA}, headers=cabeceras(token))
    assert r.status_code == 403 and _error(r)["codigo"] == "FUERA_DEL_LUGAR_DE_VENTA"
    assert _pagar(cliente, reserva, token).status_code == 201


def test_sin_ubicacion_ni_registro_no_se_sabe_donde_esta(cliente, db):
    rifa = _en_antioquia(db)
    r = _reservar(cliente, rifa, [1])  # sin sesión y sin ubicación
    assert r.status_code == 422 and _error(r)["codigo"] == "LUGAR_DESCONOCIDO"
    assert "Antioquia" in _error(r)["mensaje"]
    assert _reservar(cliente, rifa, [1], ubicacion=MEDELLIN).status_code == 201
    # En todo el país no hace falta saberlo.
    rifador, _ = crear_rifador(db)
    assert _reservar(cliente, crear_rifa(db, rifador), [1]).status_code == 201


def test_desde_otro_pais_no_se_compra(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _, token = crear_usuario(db)
    # Con la división oficial cargada se sabe con certeza; sin ella basta con estar fuera del recuadro del país.
    r = _reservar(cliente, rifa, [1], token, ubicacion=MADRID)
    assert r.status_code == 403, r.text
    assert _error(r)["mensaje"].startswith("Esta rifa solo se vende en Colombia.")


def test_una_rifa_de_otro_pais_se_ve_en_su_moneda_y_no_se_compra_desde_aqui(cliente, db):
    rifador, _ = crear_rifador(db)
    de_aqui, de_mexico = crear_rifa(db, rifador), crear_rifa(db, rifador, precio=250)
    de_mexico.pais, de_mexico.moneda = "MX", "MXN"
    db.commit()
    _, token = crear_usuario(db)

    def lista(**params):
        return {i["codigo"]: i for i in cliente.get("/rifas", params=params, headers=cabeceras(token)).json()["items"]}

    assert set(lista()) == set(lista(todas=True)) == {de_aqui.codigo}
    assert lista()[de_aqui.codigo]["moneda"] == "COP"
    fila = lista(pais="mx")[de_mexico.codigo]
    assert fila["moneda"] == "MXN" and fila["precio"] == 250 and fila["puede_comprar_aqui"] is False
    ficha = cliente.get(f"/rifas/{de_mexico.codigo}", headers=cabeceras(token)).json()
    assert ficha["moneda"] == "MXN" and ficha["puede_comprar_aqui"] is False
    r = _reservar(cliente, de_mexico, [1], token)
    assert r.status_code == 403, r.text
    assert _error(r)["mensaje"] == "Esta rifa solo se vende en México. Puedes verla, pero no comprarla."


def test_la_moneda_se_escribe_segun_el_pais():
    assert formato_pesos(80_000) == "$ 80.000" and formato_pesos(1_500, "MXN") == "MXN 1.500"


def test_la_lista_muestra_lo_que_se_puede_comprar_y_marca_el_resto(cliente, db):
    rifador, _ = crear_rifador(db)
    nacional = crear_rifa(db, rifador, con_numeros=False)
    antioquia, medellin = _en_antioquia(db, con_numeros=False), _en_medellin(db, con_numeros=False)
    _, de_medellin = crear_usuario(db)
    _, de_bogota = crear_usuario(db, municipio="11001")

    def lista(token=None, **params):
        r = cliente.get("/rifas", params=params, headers=cabeceras(token) if token else {})
        assert r.status_code == 200, r.text
        return r.json(), {i["codigo"]: i["puede_comprar_aqui"] for i in r.json()["items"]}

    d, codigos = lista(de_medellin)
    assert codigos == {nacional.codigo: True, antioquia.codigo: True, medellin.codigo: True}
    assert d["fuera_de_tu_lugar"] == 0 and d["tu_lugar"]["origen"] == "registro"
    d, codigos = lista(de_bogota)
    assert codigos == {nacional.codigo: True} and d["total"] == 1 and d["fuera_de_tu_lugar"] == 2
    d, codigos = lista(de_bogota, todas=True)
    assert codigos == {nacional.codigo: True, antioquia.codigo: False, medellin.codigo: False} and d["total"] == 3
    # Lo que dice la consulta manda sobre el registro.
    assert set(lista(de_bogota, municipio="05266")[1]) == {nacional.codigo, antioquia.codigo}
    # Sin saber dónde está: solo las de todo el país; con todas, las demás quedan sin respuesta.
    d, codigos = lista()
    assert set(codigos) == {nacional.codigo} and d["tu_lugar"]["origen"] == "desconocido"
    assert lista(todas=True)[1][medellin.codigo] is None
    # Solo el departamento alcanza para descartar, no para asegurar un municipio.
    assert lista(departamento="05", todas=True)[1][medellin.codigo] is None
    assert lista(departamento="11", todas=True)[1][medellin.codigo] is False
    assert cliente.get("/rifas", params={"departamento": "Antioquia"}).status_code == 422

    ficha = cliente.get(f"/rifas/{medellin.codigo}", headers=cabeceras(de_bogota)).json()
    assert ficha["puede_comprar_aqui"] is False and ficha["lugar"]["texto"] == "Medellín (Antioquia)"
    assert "Dónde se vende" in [r["titulo"] for r in ficha["reglas"]]


def test_texto_del_lugar_con_varios_municipios(db):
    rifador, _ = crear_rifador(db)
    muchos = ["05001", "05045", "05088", "05266", "05360"]
    rifa = crear_rifa(db, rifador, lugar=("municipio", muchos), con_numeros=False)
    assert lugares.bloque(db, rifa)["texto"] == "Medellín, Apartadó, Bello y 2 más (Antioquia)"
    bogota = crear_rifa(db, rifador, lugar=("municipio", ["11001"]), con_numeros=False)
    assert lugares.bloque(db, bogota)["texto"] == "Bogotá, D. C."


def test_puede_comprar_segun_lo_que_se_sabe(db):
    medellin = db.get(Municipio, "05001")
    en = LugarPersona(medellin, "05", "registro")
    pais = {"tipo": "pais", "codigos": []}
    assert lugares.puede_comprar(pais, LugarPersona()) is True
    assert lugares.puede_comprar(pais, LugarPersona(origen="dispositivo", fuera_del_pais=True)) is False
    assert lugares.puede_comprar({"tipo": "municipio", "codigos": ["05001"]}, en) is True
    assert lugares.puede_comprar({"tipo": "municipio", "codigos": ["05266"]}, en) is False
    assert lugares.puede_comprar({"tipo": "departamento", "codigos": ["05"]}, en) is True


def test_ocupados_de_no_busca_uno_por_uno(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    otro, _ = crear_usuario(db)
    vender_masivo(db, rifa, 3, otro)
    assert [b["numero"] for b in boletos.ocupados_de(db, rifa.codigo, list(range(100)))] == [0, 1, 2]
    assert reloj.ahora() is not None


# ---- GET /rifas: sin compra mínima y por cercanía ----------------------------------------------------------------


def test_filtro_sin_compra_minima_y_orden_por_cercania(cliente, db):
    from app.modulos.jugadores.modelos import UbicacionCompra

    rifador, _ = crear_rifador(db)
    cali = crear_rifa(db, rifador, lugar=("municipio", ["76001"])).codigo
    envigado = crear_rifa(db, rifador, lugar=("municipio", ["05266"])).codigo
    pais = crear_rifa(db, rifador, precio=2_000, valor_premio=1_000_000, compra_minima=5).codigo
    antioquia = crear_rifa(db, rifador, lugar=("departamento", ["05"])).codigo
    medellin = crear_rifa(db, rifador, lugar=("municipio", ["05001"])).codigo

    def lista(**q):
        r = cliente.get("/rifas", params=q)
        assert r.status_code == 200, r.text
        return [i["codigo"] for i in r.json()["items"]]

    aqui = {"municipio": "05001", "orden": "cercania"}
    assert lista(**aqui) == [medellin, antioquia, pais]
    assert lista(**aqui, todas=True) == [medellin, antioquia, pais, envigado, cali]
    assert lista(departamento="05", orden="cercania") == [antioquia, pais]
    assert lista(**aqui, sin_compra_minima=True) == [medellin, antioquia]
    assert lista(orden="cercania") == [pais]  # sin saber dónde está: las de todo el país
    assert lista(orden="cercania", todas=True) == lista(todas=True)
    assert db.query(UbicacionCompra).count() == 0  # el lugar que manda la app no se guarda
