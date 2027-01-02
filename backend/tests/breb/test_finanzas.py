"""Lo que Finanzas resuelve a mano: unir, devolver, descartar. Siempre dos personas cuando se mueve plata."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.avisos.modelos import Aviso
from app.modulos.boletos.modelos import Boleto
from app.modulos.breb import cobros
from app.modulos.breb.modelos import BrebTransferencia
from app.modulos.dinero_entrega import ordenes
from app.modulos.dinero_entrega.modelos import Devolucion, OrdenDinero
from app.modulos.pagos.modelos import Pago
from tests.breb.ayudas import aprobar, correo, cuadra, numero, pedir, persona, saldo, ver
from tests.fabricas import ir_a

PANEL = "/admin/finanzas/breb"


def _una(db) -> BrebTransferencia:
    db.expire_all()
    return db.scalar(select(BrebTransferencia))


def _pago(db, c) -> Pago:
    db.expire_all()
    return db.scalar(select(Pago).where(Pago.referencia == c.referencia))


def _unir(cliente, t, c, quien):
    cuerpo = {"referencia": c.referencia, "motivo_codigo": "nombre_coincide"}
    return cliente.post(f"{PANEL}/transferencias/{t.id}/unir", json=cuerpo, headers=quien.h)


def _pedir_devolver(cliente, t, quien, motivo="lo_pidio"):
    return cliente.post(f"{PANEL}/transferencias/{t.id}/devolver", json={"motivo_codigo": motivo}, headers=quien.h)


# ---- valor distinto ------------------------------------------------------------------------------------------------


def test_mando_el_precio_completo_y_se_une(cliente, db, listo):
    """Lo más común: transfiere $ 160.000 en vez del valor exacto."""
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(160_000))
    assert t.estado == "valor_distinto" and t.pago_id == _pago(db, c).id
    assert saldo(db, "cobros_por_identificar") == -160_000
    v = ver(cliente, c)
    assert v["estado"] == "valor_distinto" and v["recibido"]["diferencia"] == 160_000 - c.valor
    assert v["recibido"]["diferencia_texto"].startswith("Sobraron") and v["puede_pedir_devolucion"]
    assert db.scalar(select(func.count()).select_from(Aviso).where(Aviso.titulo == "Llegó otro valor")) == 1
    # Los números siguen apartados mientras se revisa.
    ir_a(reloj.ahora() + timedelta(hours=3))
    from app.modulos.boletos import numeros

    numeros.liberar_reservas_vencidas(db)
    cobros.vencer(db)
    assert numero(db, c.rifa, 427) == "reservado"

    d = cliente.get(f"{PANEL}/transferencias/{t.id}", headers=listo.eq.camila.h).json()
    [candidato] = d["candidatos"]
    assert candidato["referencia"] == c.referencia and candidato["se_puede_unir"] and candidato["mismo_nombre"]
    assert candidato["numeros"] == ["0427", "0512"] and "de más" in candidato["diferencia_texto"]

    r = _unir(cliente, t, c, listo.eq.camila)
    assert r.status_code == 201, r.text
    assert aprobar(cliente, r.json()["id"], listo.eq.camila).status_code in (403, 409)  # nadie aprueba lo suyo
    assert _pago(db, c).estado == "pendiente"
    assert _unir(cliente, t, c, listo.eq.sofia).status_code == 409  # ya hay un pedido
    assert _pedir_devolver(cliente, t, listo.eq.sofia).status_code == 409
    ok = aprobar(cliente, r.json()["id"], listo.eq.sofia)
    assert ok.status_code == 200, ok.text
    pago = _pago(db, c)
    assert (pago.estado, pago.monto, pago.aporte) == ("aprobado", 160_000, 0)
    assert numero(db, c.rifa, 427) == "vendido"
    assert saldo(db, "cobros_por_identificar") == 0 and saldo(db, "custodia_compradores") == -160_000 and cuadra(db)
    assert ver(cliente, c)["estado"] == "pagada"


def test_si_pidio_la_devolucion_no_se_le_vende(cliente, db, listo):
    """Aunque la plata alcance, y aunque la unión ya se hubiera pedido: decide quien pagó."""
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(160_000))
    ap = _unir(cliente, t, c, listo.eq.camila).json()
    url = f"/pagos/{c.referencia}/transferencia/devolucion"
    assert cliente.post(url, json={"llave": "3001234567"}, headers=c.persona.h).status_code == 200
    r = aprobar(cliente, ap["id"], listo.eq.sofia)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PIDIO_DEVOLUCION", r.text
    assert _pago(db, c).estado == "pendiente" and _una(db).estado == "valor_distinto" and cuadra(db)
    d = cliente.get(f"{PANEL}/transferencias/{t.id}", headers=listo.eq.camila.h).json()["pago_detalle"]
    assert d["pidio_devolucion_en"] and not d["se_puede_unir"]


def test_falto_plata_y_la_persona_pide_que_se_la_devuelvan(cliente, db, listo):
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(150_000))
    assert t.estado == "valor_distinto"
    url = f"/pagos/{c.referencia}/transferencia/devolucion"
    assert cliente.post(url, json={}, headers=c.persona.h).json()["error"]["codigo"] == "LLAVE_REQUERIDA"
    r = cliente.post(url, json={"llave": "laura@correo.com"}, headers=c.persona.h).json()
    assert r["devolucion"]["estado"] == "en_tramite" and r["devolucion"]["llave"] == "la•••@correo.com"
    r = _unir(cliente, t, c, listo.eq.camila)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PIDIO_DEVOLUCION"
    ap = _pedir_devolver(cliente, t, listo.eq.camila).json()
    lista = cliente.get(f"{PANEL}/por-aprobar", headers=listo.eq.sofia.h).json()
    assert lista[0]["aprobacion"]["id"] == ap["id"] and lista[0]["transferencia"]["valor"] == 150_000
    assert aprobar(cliente, ap["id"], listo.eq.sofia).status_code == 200
    assert _pago(db, c).estado == "rechazado" and _una(db).estado == "por_devolver"
    assert ver(cliente, c)["estado"] == "por_devolver"
    # Solo sale una vez: por la orden de la transferencia, no también como devolución del pago.
    assert db.scalar(select(func.count()).select_from(Devolucion)) == 0
    orden = db.scalar(select(OrdenDinero))
    assert orden.estado == "por_transferir" and orden.valor == 150_000 and orden.transferencia_id == t.id
    assert saldo(db, "cobros_por_identificar") == 0 and saldo(db, "devoluciones_por_pagar") == -150_000
    # No se pudo: nace otra orden y la primera queda fallida.
    ordenes.cerrar_por_transferir(db, orden.referencia, False, "La llave no existe")
    db.commit()
    nueva = db.scalar(select(OrdenDinero).where(OrdenDinero.estado == "por_transferir"))
    assert nueva.referencia.endswith("-2") and _una(db).estado == "por_devolver"
    ordenes.cerrar_por_transferir(db, nueva.referencia, True)
    db.commit()
    assert _una(db).estado == "devuelta" and ver(cliente, c)["estado"] == "devuelta"
    assert saldo(db, "devoluciones_por_pagar") == 0 and saldo(db, "banco_clover") == 0 and cuadra(db)
    from app.modulos.boletos import numeros

    numeros.liberar_reservas_vencidas(db)
    assert numero(db, c.rifa, 427) == "disponible"


@pytest.mark.parametrize(("valor", "nombre"), [(1_000, "Laura Restrepo"), (150_000, "Otra Persona"), (150_000, "")])
def test_sin_saber_de_quien_es_no_se_apartan_numeros(cliente, db, listo, valor, nombre):
    """Con unos pocos pesos nadie aparta números un día entero, y el nombre tiene que ser el de la compra."""
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(valor, nombre=nombre or "x"))
    assert t.estado == "por_identificar" and ver(cliente, c)["estado"] == "esperando"


def test_mientras_se_revisa_no_se_paga_otra_vez(cliente, db, listo):
    c = pedir(cliente, db)
    listo.caja.leer(db, correo(160_000))
    r = cliente.post(f"/reservas/{c.reserva}/pagos", json={"medio": "pse"}, headers=c.persona.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "BREB_EN_REVISION"


# ---- por identificar -----------------------------------------------------------------------------------------------


def test_unir_la_de_otra_persona(cliente, db, listo):
    """Paga la mamá, con otro nombre y el valor cerrado."""
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(160_000, nombre="Marta Gil"))
    assert t.estado == "por_identificar"
    d = cliente.get(f"{PANEL}/transferencias/{t.id}", headers=listo.eq.camila.h).json()
    assert d["candidatos"][0]["referencia"] == c.referencia and not d["candidatos"][0]["mismo_nombre"]
    ap = _unir(cliente, t, c, listo.eq.camila).json()
    assert aprobar(cliente, ap["id"], listo.eq.sofia).status_code == 200
    assert _pago(db, c).estado == "aprobado" and _una(db).estado == "confirmada" and cuadra(db)


def test_si_el_pago_se_resolvio_mientras_tanto_no_se_une(cliente, db, listo):
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(160_000, nombre="Marta Gil"))
    ap = _unir(cliente, t, c, listo.eq.camila).json()
    listo.caja.leer(db, correo(c.valor))
    r = aprobar(cliente, ap["id"], listo.eq.sofia)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_YA_RESUELTO"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 2 and cuadra(db)
    assert saldo(db, "cobros_por_identificar") == -160_000


def test_negar_deja_todo_igual(cliente, db, listo):
    [t] = listo.caja.leer(db, correo(60_000, nombre="Luz Dary Soto"))
    ap = _pedir_devolver(cliente, t, listo.eq.camila, "sin_compra").json()
    r = cliente.post(
        f"/admin/aprobaciones/{ap['id']}/rechazo",
        json={"motivo_codigo": "falta_informacion", "motivo_detalle": "Hay que llamar primero"},
        headers=listo.eq.sofia.h,
    )
    assert r.status_code == 200, r.text
    assert _una(db).estado == "por_identificar" and db.scalar(select(func.count()).select_from(OrdenDinero)) == 0
    assert _pedir_devolver(cliente, t, listo.eq.camila).status_code == 201


# ---- lo que se ve --------------------------------------------------------------------------------------------------


def test_listado_busqueda_y_resumen(cliente, db, listo):
    c = pedir(cliente, db)
    listo.caja.leer(db, correo(c.valor), correo(40_000, nombre="Óscar Betancur"), correo(5_000, firmado=False))
    h = listo.eq.camila.h
    r = cliente.get(f"{PANEL}/resumen", headers=h).json()
    assert r["pestanas"] == {
        "recibidas": 3,
        "por_identificar": 1,
        "valor_distinto": 0,
        "sospechosas": 1,
        "extracto": 0,
    }
    assert r["hoy"]["recibidas"] == 2 and r["hoy"]["confirmadas_solas"] == 1 and r["hoy"]["entro"] == c.valor + 40_000

    def buscar(**k):
        return cliente.post(f"{PANEL}/transferencias/buscar", json=k, headers=h).json()

    assert buscar()["total"] == 3
    assert [x["quien_paga"] for x in buscar(texto="betancur")["items"]] == ["Óscar Betancur"]
    assert buscar(texto="$ 40.000")["total"] == 1 and buscar(texto=c.referencia)["total"] == 1
    assert buscar(texto="%")["total"] == 0  # no es un comodín
    [s] = buscar(pestana="sospechosas")["items"]
    d = cliente.get(f"{PANEL}/transferencias/{s['id']}", headers=h).json()
    assert d["texto"] and d["puede_descartar"] and not d["puede_unir"] and len(d["revisiones"]) == 6


def test_descartar_y_abrir_un_caso(cliente, db, listo):
    [t] = listo.caja.leer(db, correo(5_000, firmado=False))
    h, url = listo.eq.camila.h, f"{PANEL}/transferencias/{t.id}"
    assert cliente.post(f"{url}/caso", json={"nota": "Ya van tres"}, headers=h).json()["caso"].startswith("CS-")
    assert cliente.post(f"{url}/caso", json={}, headers=h).status_code == 409
    assert cliente.post(f"{url}/descartar", json={}, headers=h).status_code == 422
    r = cliente.post(f"{url}/descartar", json={"motivo_codigo": "no_es_del_banco"}, headers=h)
    assert r.status_code == 200 and r.json()["estado"] == "descartada"


def test_lo_que_trae_plata_no_se_descarta(cliente, db, listo):
    [t] = listo.caja.leer(db, correo(5_000, nombre="Ana Gil"))
    r = cliente.post(
        f"{PANEL}/transferencias/{t.id}/descartar",
        json={"motivo_codigo": "repetido"},
        headers=listo.eq.camila.h,
    )
    assert r.status_code == 409


def test_permisos(cliente, db, listo):
    [t] = listo.caja.leer(db, correo(5_000, nombre="Ana Gil"))
    laura = persona(db)
    for h, espera in ((laura.h, 403), (listo.eq.fiscal.h, 200)):
        for ruta in ("resumen", "correos", "ajustes", "extracto", f"transferencias/{t.id}", "por-aprobar"):
            r = cliente.get(f"{PANEL}/{ruta}", headers=h)
            assert r.status_code == espera, (ruta, r.status_code)
    assert _pedir_devolver(cliente, t, listo.eq.fiscal).status_code == 403
    assert cliente.get(f"{PANEL}/resumen").status_code == 401


def test_a_los_30_dias_no_queda_el_texto(cliente, db, listo):
    from app.modulos.breb import transferencias

    listo.caja.leer(db, correo(5_000, firmado=False))
    transferencias.purgar(db)
    assert _una(db).texto
    ir_a(reloj.ahora() + timedelta(days=31))
    transferencias.purgar(db)
    assert _una(db).texto is None and _una(db).valor == 5_000
    assert list((listo.caja.raiz / "revisados").iterdir()) == []


def test_devolver_boletos_ya_pagados_cuadra(cliente, db, listo):
    """La rifa se cancela: a la persona vuelve lo que puso, y los pesos de Clover vuelven a Clover."""
    from app.modulos.dinero_entrega import devoluciones

    c = pedir(cliente, db)
    listo.caja.leer(db, correo(c.valor))
    db.refresh(c.rifa)
    devoluciones.para_rifa_cancelada(db, c.rifa, None)
    db.commit()
    dev = db.scalar(select(Devolucion))
    assert dev.valor == c.valor
    for quien in (listo.eq.camila, listo.eq.daniel):
        cliente.post(f"/admin/finanzas/devoluciones/{dev.codigo}/aprobacion", headers=quien.h, json={})
    db.expire_all()
    assert saldo(db, "pasarela_costos") == 0 and saldo(db, "devoluciones_por_pagar") == -c.valor and cuadra(db)
    assert {o.estado for o in db.scalars(select(OrdenDinero))} == {"por_transferir"}


def test_la_conciliacion_de_la_rifa_cuadra(cliente, db, listo):
    from app.modulos.dinero_entrega import conciliacion

    c = pedir(cliente, db)
    listo.caja.leer(db, correo(c.valor))
    ir_a(reloj.ahora() + timedelta(days=1))
    conciliacion.leer_corte(db, None)
    db.refresh(c.rifa)
    conc = conciliacion.calcular(db, c.rifa)
    assert conc.diferencia == 0, (conc.pasarela_valor, conc.clover_valor)
    assert cuadra(db)
