"""Pagar con la llave: lo que se pide, lo que se espera y lo que pasa cuando llega la plata."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto, Reserva
from app.modulos.breb import cobros
from app.modulos.breb.modelos import BrebCobro, BrebTransferencia
from app.modulos.dinero_entrega.modelos import Devolucion, OrdenDinero
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import NotificacionPasarela, Pago
from tests.breb.ayudas import correo, cuadra, numero, pedir, persona, poner, reservar, rifa_en_venta, saldo, ver
from tests.fabricas import ir_a


def _pago(db, c) -> Pago:
    db.expire_all()
    return db.scalar(select(Pago).where(Pago.referencia == c.referencia))


def _medios(cliente, reserva, quien) -> list[str]:
    r = cliente.get(f"/reservas/{reserva}", headers=quien.h)
    assert r.status_code == 200, r.text
    return [m["clave"] for m in r.json()["medios_pago"]]


# ---- ofrecerla ----------------------------------------------------------------------------------------------------


def test_apagada_de_fabrica(cliente, db):
    quien = persona(db)
    reserva = reservar(cliente, rifa_en_venta(db), quien, [1])
    assert _medios(cliente, reserva, quien) == ["pse", "tarjeta", "nequi", "daviplata"]
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "bre_b"}, headers=quien.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "BREB_NO_DISPONIBLE"
    assert db.scalar(select(func.count()).select_from(Pago)) == 0


def test_lista_sale_despues_de_nequi(cliente, db, listo):
    quien = persona(db)
    reserva = reservar(cliente, rifa_en_venta(db), quien, [1])
    assert _medios(cliente, reserva, quien) == ["nequi", "bre_b", "daviplata", "pse", "tarjeta"]


@pytest.mark.parametrize("falta", ["correo", "llave", "formato"])
def test_sin_todo_listo_no_sale(cliente, db, listo, falta, monkeypatch):
    if falta == "correo":
        listo.correo.estado = "desconectado"
    elif falta == "llave":
        listo.llave.estado = "retirada"
    else:
        from app.modulos.breb import bancos

        monkeypatch.delitem(bancos.FORMATOS, "ejemplo")
    db.commit()
    quien = persona(db)
    assert "bre_b" not in _medios(cliente, reservar(cliente, rifa_en_venta(db), quien, [1]), quien)


def test_lo_que_ve_quien_paga(cliente, db, listo):
    listo.llave.qr_texto = "000201QR-DEL-BANCO-TAL-CUAL"
    db.commit()
    c = pedir(cliente, db)
    t = c.transferencia
    assert t["estado"] == "esperando" and t["llave"] == "@CLOVERPRUEBA" and t["titular"] == "Clover"
    assert 160_000 - 99 <= t["valor"] <= 159_999 and t["precio"] == 160_000 and t["aporte"] == 160_000 - t["valor"]
    assert t["moneda"] == "COP" and t["qr"] == "000201QR-DEL-BANCO-TAL-CUAL" and 890 <= t["segundos_restantes"] <= 900
    db.expire_all()
    reserva = db.scalar(select(Reserva))
    assert reserva.expira_en == db.scalar(select(BrebCobro.vence_en))
    assert ver(cliente, c)["valor"] == t["valor"]
    assert cliente.get(f"/pagos/{c.referencia}/transferencia", headers=persona(db).h).status_code == 404


def test_pedirla_otra_vez_muestra_la_misma(cliente, db, listo):
    c = pedir(cliente, db)
    otra = cliente.post(f"/reservas/{c.reserva}/pagos", json={"medio": "bre_b"}, headers=c.persona.h)
    assert otra.json()["referencia"] == c.referencia and otra.json()["transferencia"]["valor"] == c.valor


def test_el_tiempo_no_pasa_del_cierre_de_ventas(cliente, db, listo):
    rifa = rifa_en_venta(db)
    ir_a(rifa.cierre_ventas_en - timedelta(minutes=5))
    db.expire_all()
    for x in (listo.correo, listo.llave):
        db.refresh(x)
    c = pedir(cliente, db, rifa)
    assert c.transferencia["segundos_restantes"] <= 300
    cliente.post(f"/pagos/{c.referencia}/transferencia/aviso", headers=c.persona.h)
    db.expire_all()
    assert db.scalar(select(Reserva.expira_en)) <= rifa.cierre_ventas_en


# ---- a tiempo ----------------------------------------------------------------------------------------------------


def test_llega_el_correo_y_salen_los_boletos(cliente, db, listo):
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(c.valor, comprobante="M8841207"))
    assert t.estado == "confirmada" and not t.tarde and [r["pasa"] for r in t.revisiones] == [True] * 6
    assert t.nombre == "Laura Restrepo" and t.texto is None
    pago = _pago(db, c)
    assert pago.estado == "aprobado" and pago.monto == c.valor and pago.aporte == 160_000 - c.valor
    boletos = db.scalars(select(Boleto)).all()
    assert [b.precio_pagado for b in boletos] == [80_000, 80_000]  # al rifador le llega el precio completo
    assert saldo(db, "custodia_compradores") == -160_000
    assert saldo(db, "pasarela_costos") == pago.aporte and cuadra(db)
    assert ver(cliente, c)["estado"] == "pagada"
    r = cliente.get(f"/reservas/{c.reserva}/resultado", headers=c.persona.h).json()
    assert r["transferencia"]["estado"] == "pagada"
    # Nada de quien pagó queda en los avisos de la pasarela.
    assert "Laura" not in str(db.scalar(select(NotificacionPasarela.cuerpo)))


def test_ya_transferi_alarga_los_numeros(cliente, db, listo):
    c = pedir(cliente, db)
    r = cliente.post(f"/pagos/{c.referencia}/transferencia/aviso", headers=c.persona.h)
    assert r.status_code == 200 and r.json()["estado"] == "buscando" and not r.json()["puede_avisar"]
    assert 2_090 <= r.json()["segundos_restantes"] <= 2_100
    ir_a(reloj.ahora() + timedelta(minutes=30))
    numeros.liberar_reservas_vencidas(db)
    cobros.vencer(db)
    assert numero(db, c.rifa, 427) == "reservado"
    hasta = db.scalar(select(BrebCobro.hasta))
    cliente.post(f"/pagos/{c.referencia}/transferencia/aviso", headers=c.persona.h)  # tocarlo otra vez no suma más
    db.expire_all()
    assert db.scalar(select(BrebCobro.hasta)) == hasta
    [t] = listo.caja.leer(db, correo(c.valor))
    assert t.estado == "confirmada" and not t.tarde


def test_dos_correos_de_la_misma_transferencia_pagan_una_vez(cliente, db, listo):
    c = pedir(cliente, db)
    hora = reloj.ahora()
    uno = correo(c.valor, hora, "M1", id_="a")
    otros = [uno, correo(c.valor, hora, "M1", id_="b"), correo(c.valor, hora + timedelta(seconds=9), "M1", id_="c")]
    todas = listo.caja.leer(db, uno, *otros)
    assert sorted(t.estado for t in todas) == ["confirmada", "repetida", "repetida", "repetida"]
    assert db.scalar(select(func.count()).select_from(Boleto)) == 2 and cuadra(db)


# ---- tarde ----------------------------------------------------------------------------------------------------


def _vence(db, minutos: int = 16) -> None:
    ir_a(reloj.ahora() + timedelta(minutes=minutos))
    numeros.liberar_reservas_vencidas(db)
    cobros.vencer(db)
    db.expire_all()


def test_tarde_con_los_numeros_libres_se_entregan(cliente, db, listo):
    c = pedir(cliente, db)
    _vence(db)
    assert numero(db, c.rifa, 427) == "disponible" and ver(cliente, c)["estado"] == "vencida"
    [t] = listo.caja.leer(db, correo(c.valor))
    assert t.estado == "confirmada" and t.tarde and _pago(db, c).estado == "aprobado"
    assert numero(db, c.rifa, 427) == "vendido" and cuadra(db)


def test_tarde_y_sin_los_numeros_se_devuelve(cliente, db, listo):
    c = pedir(cliente, db)
    _vence(db)
    reservar(cliente, c.rifa, persona(db, "Otra", "Persona"), [512])
    [t] = listo.caja.leer(db, correo(c.valor))
    assert t.estado == "confirmada" and _pago(db, c).estado == "por_devolver"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 0
    dev = db.scalar(select(Devolucion))
    assert dev.valor == c.valor
    v = ver(cliente, c)
    assert v["estado"] == "por_devolver" and v["devolucion"]["estado"] == "falta_llave" and v["puede_dar_llave"]
    url = f"/pagos/{c.referencia}/transferencia/devolucion"
    assert cliente.post(url, json={"llave": "no sirve"}, headers=c.persona.h).status_code == 422
    r = cliente.post(url, json={"llave": "300 123 4567"}, headers=c.persona.h)
    assert r.json()["devolucion"] == {
        "estado": "en_tramite",
        "valor": c.valor,
        "valor_texto": r.json()["valor_texto"],
        "llave": "300•••567",
    }
    db.expire_all()
    guardada = db.scalar(select(BrebCobro.llave_devolucion))
    assert "3001234567" not in str(guardada)
    _devolver(cliente, db, listo, dev, c)


def _devolver(cliente, db, listo, dev, c) -> None:
    """Dos personas la aprueban y queda por transferir: ninguna pasarela la puede hacer."""
    from app.modulos.dinero_entrega import ordenes

    for quien in (listo.eq.camila, listo.eq.daniel):
        r = cliente.post(f"/admin/finanzas/devoluciones/{dev.codigo}/aprobacion", headers=quien.h, json={})
        assert r.status_code == 200, r.text
    db.expire_all()
    orden = db.scalar(select(OrdenDinero))
    assert orden.estado == "por_transferir" and orden.valor == c.valor
    ordenes.enviar(db)
    ordenes.preguntar(db)
    db.expire_all()
    assert db.scalar(select(OrdenDinero.estado)) == "por_transferir"
    lista = cliente.get("/admin/finanzas/breb/por-transferir", headers=listo.eq.camila.h).json()
    assert lista["items"][0]["orden"] == orden.referencia and lista["items"][0]["llave"] == "300•••567"
    from app.modulos.breb import vistas

    assert vistas.llave_para_devolver(db, orden) == "3001234567"
    ordenes.cerrar_por_transferir(db, orden.referencia, True)
    db.commit()
    assert ver(cliente, c)["estado"] == "devuelta" and cuadra(db)
    with pytest.raises(Exception, match="ya se cerró"):
        ordenes.cerrar_por_transferir(db, orden.referencia, True)


def test_a_las_24_horas_se_cierra_lo_que_no_llego(cliente, db, listo):
    c = pedir(cliente, db)
    _vence(db)
    assert _pago(db, c).estado == "pendiente"
    _vence(db, 24 * 60)
    assert _pago(db, c).estado == "rechazado" and ver(cliente, c)["estado"] == "dejada"


# ---- cambiar de idea -----------------------------------------------------------------------------------------------


def test_pagar_de_otra_forma_deja_la_transferencia(cliente, db, listo):
    c = pedir(cliente, db)
    r = cliente.post(f"/reservas/{c.reserva}/pagos", json={"medio": "pse"}, headers=c.persona.h)
    assert r.status_code == 201 and r.json()["transferencia"] is None
    assert _pago(db, c).estado == "rechazado"
    # Y si la plata llega igual, no da boletos: se devuelve.
    [t] = listo.caja.leer(db, correo(c.valor))
    assert t.estado == "confirmada" and _pago(db, c).estado == "por_devolver"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 0


def test_si_ya_dijo_que_transfirio_no_paga_dos_veces(cliente, db, listo):
    c = pedir(cliente, db)
    cliente.post(f"/pagos/{c.referencia}/transferencia/aviso", headers=c.persona.h)
    r = cliente.post(f"/reservas/{c.reserva}/pagos", json={"medio": "pse"}, headers=c.persona.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "BREB_YA_TRANSFERISTE"
    assert _pago(db, c).estado == "pendiente"


def test_cancelar_la_reserva(cliente, db, listo):
    c = pedir(cliente, db)
    cliente.post(f"/pagos/{c.referencia}/transferencia/aviso", headers=c.persona.h)
    r = cliente.delete(f"/reservas/{c.reserva}", headers=c.persona.h)
    assert r.status_code in (200, 204), r.text
    assert numero(db, c.rifa, 427) == "disponible" and _pago(db, c).estado == "rechazado"


def test_no_se_guardan_los_numeros_sin_fin(cliente, db, listo):
    """Dejarla y pedirla otra vez no reinicia la cuenta: en total, 35 minutos desde la primera."""
    c = pedir(cliente, db)
    for _ in range(2):
        ir_a(reloj.ahora() + timedelta(minutes=12))
        otro = cliente.post(f"/reservas/{c.reserva}/pagos", json={"medio": "pse"}, headers=c.persona.h).json()
        db.expire_all()
        cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, otro["referencia"]), "rechazado")
        cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
        r = cliente.post(f"/reservas/{c.reserva}/pagos", json={"medio": "bre_b"}, headers=c.persona.h)
    assert r.status_code == 201, r.text
    assert r.json()["transferencia"]["segundos_restantes"] <= 11 * 60


def test_maximo_tres_esperando_por_persona(cliente, db, listo):
    rifa, quien = rifa_en_venta(db), persona(db)
    for n in (1, 2, 3):
        pedir(cliente, db, rifa, quien, (n,))
    r = cliente.post(f"/reservas/{reservar(cliente, rifa, quien, [4])}/pagos", json={"medio": "bre_b"}, headers=quien.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "BREB_MUCHAS_ESPERANDO"


# ---- valores únicos -----------------------------------------------------------------------------------------------


def test_con_los_99_ocupados_no_se_ofrece(cliente, db, listo):
    poner(db, "breb_cobros_por_persona", "200")
    rifa, quien = rifa_en_venta(db), persona(db)
    valores = {pedir(cliente, db, rifa, quien, (n,)).valor for n in range(99)}
    assert valores == set(range(80_000 - 99, 80_000))
    otra = reservar(cliente, rifa, quien, [500])
    assert "bre_b" not in _medios(cliente, otra, quien)
    r = cliente.post(f"/reservas/{otra}/pagos", json={"medio": "bre_b"}, headers=quien.h)
    assert r.status_code in (409, 422), r.text
    # Otro precio tiene sus propios valores.
    quien = persona(db)
    dos = reservar(cliente, rifa, quien, [501, 502])
    assert "bre_b" in _medios(cliente, dos, quien)
    assert db.scalar(select(func.count()).select_from(BrebTransferencia)) == 0


def test_solo_para_rifas_en_pesos_colombianos(cliente, db, listo):
    poner(db, "bancolombia_activo", "true")
    rifa, quien = rifa_en_venta(db), persona(db)
    reserva = reservar(cliente, rifa, quien, [1])
    assert {"bre_b", "bancolombia"} <= set(_medios(cliente, reserva, quien))
    rifa.moneda = "MXN"
    db.commit()
    assert not {"bre_b", "bancolombia"} & set(_medios(cliente, reserva, quien))
    for medio in ("bre_b", "bancolombia"):
        r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": medio}, headers=quien.h)
        assert r.status_code == 422, r.text
