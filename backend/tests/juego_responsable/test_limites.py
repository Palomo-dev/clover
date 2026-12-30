"""Límites de gasto: nadie empieza con uno, bajar es de una vez, subir espera, y la compra los respeta."""

from datetime import timedelta

from sqlalchemy import select

from app.core import reloj
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.juego_responsable import comun, servicio, trabajos
from app.modulos.juego_responsable.modelos import CompraFrenada, LimiteGasto
from tests import fabricas as f
from tests.dinero_entrega.ayudas import comprar
from tests.juego_responsable.ayudas import CONTROL, avanzar, bien, control, error, limite, mundo, reservar


def _a_mitad_de_mes() -> None:
    """Miércoles 13 de enero de 2027, 10:00: el día, la semana y el mes empezaron en fechas distintas."""
    f.ir_a(f.en_bogota(reloj.hoy_bogota().replace(year=2027, month=1, day=13), "10:00"))


def test_toda_cuenta_empieza_sin_limites(cliente, db):
    m = mundo(db)
    c = control(cliente, m.laura)
    assert c["estado"] == "libre" and c["limites"] == [] and c["preguntar_limite"] is None
    assert c["opciones"]["botones"]["mes"] == [300_000, 500_000, 1_000_000, 2_000_000]
    assert [p["horas"] for p in c["opciones"]["pausas"]] == [24, 168, 720]
    bien(reservar(cliente, m.rifa, m.laura, [1, 2, 3]))


def test_la_compra_que_pasa_el_limite_dice_cuantos_alcanzan(cliente, db):
    _a_mitad_de_mes()
    m = mundo(db)
    comprar(cliente, db, m.rifa, m.laura, [1])
    assert bien(limite(cliente, m.laura, "semana", 300_000))["resultado"] == "puesto"
    d = error(reservar(cliente, m.rifa, m.laura, [2, 3, 4]), 409, "LIMITE_DE_GASTO")
    x = d["detalles"]
    assert (x["periodo"], x["limite"], x["lleva"], x["queda"], x["alcanzan"]) == ("semana", 300_000, 80_000, 220_000, 2)
    assert x["titulo"] == "Te alcanza para 2" and x["renueva_texto"] == "Se renueva el lunes 18 de enero"
    # Lo reservado también cuenta: con dos boletos en reserva ya no cabe otro.
    bien(reservar(cliente, m.rifa, m.laura, [2, 3]))
    x = error(reservar(cliente, m.rifa, m.laura, [4]), 409, "LIMITE_DE_GASTO")["detalles"]
    assert (x["lleva"], x["alcanzan"]) == (240_000, 0)
    assert len(db.scalars(select(CompraFrenada)).all()) == 2
    # La semana siguiente vuelve a tener espacio.
    f.ir_a(f.en_bogota(reloj.hoy_bogota() + timedelta(days=5), "00:01"))
    assert control(cliente, m.laura)["limites"][0]["lleva"] == 0
    bien(reservar(cliente, m.rifa, m.laura, [4]))


def test_manda_el_limite_mas_corto_que_se_pase(cliente, db):
    _a_mitad_de_mes()
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 500_000))
    bien(limite(cliente, m.laura, "dia", 100_000))
    x = error(reservar(cliente, m.rifa, m.laura, [1, 2]), 409, "LIMITE_DE_GASTO")["detalles"]
    assert (x["periodo"], x["alcanzan"]) == ("dia", 1)


def test_bajar_rige_ya_y_baja_los_mas_cortos(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 1_000_000))
    bien(limite(cliente, m.laura, "semana", 500_000))
    e = error(limite(cliente, m.laura, "semana", 2_000_000), 422, "LIMITES_NO_CUADRAN")
    assert e["mensaje"] == "Es más que tu límite del mes: $ 1.000.000."
    r = bien(limite(cliente, m.laura, "mes", 300_000))
    assert r["resultado"] == "bajado" and r["tambien_bajaron"] == ["semana"]
    assert [x["valor"] for x in r["limites"]] == [300_000, 300_000]
    error(limite(cliente, m.laura, "mes", 300_000), 422, "SIN_CAMBIOS")


def test_subir_espera_siete_dias_y_se_confirma(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 100_000))
    r = bien(limite(cliente, m.laura, "mes", 500_000))
    assert r["resultado"] == "en_espera" and r["limites"][0]["valor"] == 100_000
    assert r["limites"][0]["cambio"]["valor"] == 500_000
    confirmar = f"{CONTROL}/limites/mes/cambio/confirmacion"
    error(cliente.post(confirmar, headers=m.laura.h), 409, "TODAVIA_EN_ESPERA")
    error(reservar(cliente, m.rifa, m.laura, [1, 2]), 409, "LIMITE_DE_GASTO")
    avanzar(days=7, minutes=1)
    assert trabajos.preguntar_cambios(db) == 1
    assert trabajos.preguntar_cambios(db) == 0
    avisos = bien(cliente.get("/avisos", headers=m.laura.h))["items"]
    assert avisos[0]["titulo"] == "¿Todavía quieres subir tu límite?"
    assert bien(cliente.post(confirmar, headers=m.laura.h))["limites"][0]["valor"] == 500_000
    bien(reservar(cliente, m.rifa, m.laura, [1, 2]))


def test_sin_respuesta_queda_como_estaba(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 100_000))
    r = bien(cliente.delete(f"{CONTROL}/limites/mes", headers=m.laura.h))
    assert r["limites"][0]["cambio"]["quitar"] is True
    avanzar(days=15)
    error(cliente.post(f"{CONTROL}/limites/mes/cambio/confirmacion", headers=m.laura.h), 409, "SIN_CAMBIO_EN_ESPERA")
    trabajos.preguntar_cambios(db)
    x = control(cliente, m.laura)["limites"][0]
    assert x["valor"] == 100_000 and x["cambio"] is None


def test_bajar_cancela_la_subida_y_se_puede_dejar_como_esta(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 200_000))
    bien(limite(cliente, m.laura, "mes", 500_000))
    r = bien(cliente.delete(f"{CONTROL}/limites/mes/cambio", headers=m.laura.h))
    assert r["limites"][0]["cambio"] is None
    bien(limite(cliente, m.laura, "mes", 500_000))
    assert bien(limite(cliente, m.laura, "mes", 100_000))["limites"][0]["cambio"] is None


def test_quitar_despues_de_la_espera(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 200_000))
    bien(cliente.delete(f"{CONTROL}/limites/mes", headers=m.laura.h))
    avanzar(days=8)
    assert bien(cliente.post(f"{CONTROL}/limites/mes/cambio/confirmacion", headers=m.laura.h))["limites"] == []
    assert bien(limite(cliente, m.laura, "mes", 150_000))["resultado"] == "puesto"


def test_avisa_una_vez_al_80_y_cuando_se_renueva(cliente, db):
    _a_mitad_de_mes()
    m = mundo(db)
    bien(limite(cliente, m.laura, "semana", 200_000))
    comprar(cliente, db, m.rifa, m.laura, [1])
    titulos = lambda: [a["titulo"] for a in bien(cliente.get("/avisos", headers=m.laura.h))["items"]]  # noqa: E731
    assert not any("límite" in t for t in titulos())
    comprar(cliente, db, m.rifa, m.laura, [2])
    assert "Llevas el 80 % de tu límite" in titulos()
    correos = cliente.get("/ensayo/buzon", params={"destino": m.laura.u.correo, "canal": "correo"}).json()
    assert any("80 %" in c["asunto"] and "tomar una pausa" in c["cuerpo"] for c in correos)
    f.ir_a(f.en_bogota(reloj.hoy_bogota() + timedelta(days=5), "07:00"))
    assert trabajos.cumplir_plazos(db) == 0  # antes de las 08:00 no se escribe
    avanzar(hours=2)
    assert trabajos.cumplir_plazos(db) == 1
    assert titulos()[0] == "Tu límite se renovó"
    ahora = cliente.get("/ensayo/buzon", params={"destino": m.laura.u.correo, "canal": "correo"}).json()
    assert not any("renovó" in c["asunto"] for c in ahora)


def test_pregunta_a_quien_gasta_mucho_y_no_tiene_limite(cliente, db):
    m = mundo(db, precio=600_000, valor_premio=300_000_000)
    comprar(cliente, db, m.rifa, m.laura, [1])
    assert control(cliente, m.laura)["preguntar_limite"] is None
    comprar(cliente, db, m.rifa, m.laura, [2])
    assert control(cliente, m.laura)["preguntar_limite"] == {"gastado": 1_200_000}
    assert bien(cliente.post(f"{CONTROL}/pregunta/vista", headers=m.laura.h))["preguntar_limite"] is None
    comprar(cliente, db, m.rifa, m.laura, [3])
    assert control(cliente, m.laura)["preguntar_limite"] is None


def test_un_boleto_devuelto_deja_de_sumar(cliente, db):
    m = mundo(db)
    comprar(cliente, db, m.rifa, m.laura, [1, 2])
    b = db.scalar(select(Boleto).where(Boleto.titular_id == m.laura.u.id, Boleto.numero == 1))
    b.estado, b.anulado_en = EstadoBoleto.ANULADO, reloj.ahora()
    db.commit()
    assert control(cliente, m.laura)["gastado"]["mes"] == 80_000
    a = bien(cliente.get(f"{CONTROL}/actividad", headers=m.laura.h))
    assert a["gastado"] == 80_000 and len(a["meses"]) == 6 and a["meses"][-1]["gastado"] == 80_000
    assert all(len(n) >= 4 for n in a["compras"][0]["numeros"]), "el número va como en el boleto: 0001"
    assert a["compras"][0]["devuelto"] == 80_000 and a["siempre"]["boletos"] == 1
    assert bien(cliente.get(f"{CONTROL}/actividad?mes=2026-01", headers=m.laura.h))["compras"] == []


def test_la_reserva_que_se_paga_no_cuenta_dos_veces(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 160_000))
    r = bien(reservar(cliente, m.rifa, m.laura, [1, 2]))
    bien(cliente.post(f"/reservas/{r['id']}/pagos", json={"medio": "nequi"}, headers=m.laura.h))


def test_bajar_el_limite_con_una_reserva_frena_el_pago(cliente, db):
    m = mundo(db)
    r = bien(reservar(cliente, m.rifa, m.laura, [1, 2]))
    bien(limite(cliente, m.laura, "mes", 100_000))
    pagar = cliente.post(f"/reservas/{r['id']}/pagos", json={"medio": "nequi"}, headers=m.laura.h)
    error(pagar, 409, "LIMITE_DE_GASTO")


def test_la_reserva_sin_cuenta_se_revisa_al_ingresar(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 100_000))
    r = bien(cliente.post(f"/rifas/{m.rifa.codigo}/reservas", json={"numeros": [1, 2]}))
    h = {**m.laura.h, "X-Token-Reserva": r["token_reserva"]}
    error(cliente.post(f"/reservas/{r['id']}/asociacion", headers=h), 409, "LIMITE_DE_GASTO")


def test_periodos_y_renovacion():
    miercoles = f.en_bogota(reloj.hoy_bogota().replace(year=2026, month=12, day=30), "23:30")
    assert comun.inicio_de("semana", miercoles).isoformat() == "2026-12-28"
    assert comun.siguiente("mes", comun.inicio_de("mes", miercoles)).isoformat() == "2027-01-01"
    assert comun.sumar_meses(f.en_bogota(miercoles.date().replace(day=31), "10:00"), 2).day == 28
    assert comun.cuando_se_renueva("mes", comun.medianoche(miercoles.date().replace(year=2027, month=1, day=1))) == (
        "el 1 de enero"
    )


def test_los_valores_del_panel_tienen_rango():
    assert comun.problema_de_valor("juego_espera_subir_dias", 10) is None
    assert comun.problema_de_valor("juego_espera_subir_dias", 2) == "Se puede poner de 3 a 30."
    assert comun.problema_de_valor("juego_botones_dia", [50_000, 100_000]) == "Escribe 4 valores."
    assert "menor a mayor" in comun.problema_de_valor("juego_botones_dia", [5_000, 5_000, 10_000, 20_000])
    assert {p["clave"] for p in comun.PARAMETROS} - set(comun.RANGOS) - set(comun.LISTAS) == {
        "juego_linea_ayuda",
        *(f"juego_linea_ayuda_{p}" for p in ("br", "ec", "mx", "pe", "us")),
    }


def test_un_limite_por_periodo_y_moneda(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 200_000))
    m.laura.u.pais = "MX"
    servicio.poner_limite(db, m.laura.u, "mes", 5_000)
    m.laura.u.pais = "CO"
    db.commit()
    assert [x.moneda for x in db.scalars(select(LimiteGasto).order_by(LimiteGasto.moneda))] == ["COP", "MXN"]
    error(reservar(cliente, m.rifa, m.laura, [1, 2, 3]), 409, "LIMITE_DE_GASTO")
