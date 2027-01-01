"""Contracargos y conciliación (A7). El libro cuadra en cada caso; un contracargo repetido se registra una vez;
un contracargo abierto o una partida abierta frenan el desembolso."""

from datetime import timedelta

from sqlalchemy import func, select

from app.modulos.dinero_entrega.modelos import Contracargo, Partida
from tests.dinero_entrega import ayudas as a


def _contracargo(cliente, esc, ref="CB-0001", **k):
    return cliente.post(
        "/ensayo/pasarela/contracargos",
        headers=esc.eq.camila.h,
        json={"pago_referencia": esc.pago.referencia, "referencia_contracargo": ref, **k},
    )


def _hasta_desembolso_pedido(cliente, db, esc):
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    a.liquidar(cliente, esc)
    assert (
        cliente.post(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/solicitud", headers=esc.eq.camila.h).status_code
        == 200
    )


def test_contracargo_repetido_respondido_y_ganado(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    r1 = _contracargo(cliente, esc)
    r2 = _contracargo(cliente, esc)  # mismo contracargo, otro aviso
    assert r1.json()["efecto"] == "contracargo_registrado" and r2.json()["efecto"] == "sin_cambios"
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Contracargo)) == 1
    assert a.saldo(db, "contracargos_en_disputa", esc.rifa.id) == 80_000
    assert a.saldo(db, "pasarela_por_cobrar", esc.rifa.id) == 0  # 80.000 cobrados − 80.000 retenidos
    a.libro_cuadra(db)

    cola = cliente.get("/admin/finanzas/contracargos", headers=esc.eq.camila.h).json()
    assert cola["total"] == 1 and cola["items"][0]["estado"] == "por_responder" and cola["items"][0]["boleto"] == 427
    codigo = cola["items"][0]["id"]
    det = cliente.get(f"/admin/finanzas/contracargos/{codigo}", headers=esc.eq.camila.h).json()
    assert {e["codigo"]: e["disponible"] for e in det["evidencias"]}["boleto_nominativo"] is True

    # Con el contracargo abierto, el desembolso no se aprueba.
    _hasta_desembolso_pedido(cliente, db, esc)
    r = cliente.post(
        f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True}
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CONTRACARGO_ABIERTO"

    r = cliente.post(
        f"/admin/finanzas/contracargos/{codigo}/respuesta",
        headers=esc.eq.camila.h,
        json={"evidencias": ["boleto_visto"]},
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "EVIDENCIA_NO_DISPONIBLE"
    r = cliente.post(
        f"/admin/finanzas/contracargos/{codigo}/respuesta",
        headers=esc.eq.camila.h,
        json={"evidencias": ["boleto_nominativo", "segundo_paso"]},
    )
    assert r.status_code == 200 and r.json()["estado"] == "respondido"
    r = cliente.post(
        f"/ensayo/pasarela/contracargos/{codigo}/resultado", headers=esc.eq.camila.h, json={"resultado": "ganado"}
    )
    assert r.json()["efecto"] == "contracargo_ganado"
    assert a.saldo(db, "contracargos_en_disputa", esc.rifa.id) == 0
    r = cliente.post(
        f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True}
    )
    assert r.status_code == 200, r.text
    a.libro_cuadra(db)


def test_contracargo_aceptado_se_descuenta_del_desembolso(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    liq = a.liquidar(cliente, esc)
    codigo = (
        _contracargo(cliente, esc, motivo="Fraude con tarjeta").json()
        and cliente.get("/admin/finanzas/contracargos", headers=esc.eq.camila.h).json()["items"][0]["id"]
    )
    r = cliente.post(
        f"/admin/finanzas/contracargos/{codigo}/aceptacion",
        headers=esc.eq.camila.h,
        json={"motivo_codigo": "suplantacion_demostrada", "motivo_detalle": "El titular denunció el robo"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "aceptado" and r.json()["cargado_a"] == "rifador_por_pagar"
    assert r.json()["anulacion_boleto"] in ("hecha", "pendiente_integracion")
    d = cliente.get(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert d["valor"] == liq["desembolso"] - 80_000 and d["liquidacion"]["contracargos_y_devoluciones"] == 80_000
    r17 = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/desembolso", headers=esc.rifador.h).json()
    assert r17["descuentos"] == [{"concepto": f"Contracargo {codigo}", "valor": 80_000}]
    # Se paga lo que queda y la cuenta del rifador termina en cero.
    cliente.post(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/solicitud", headers=esc.eq.camila.h)
    d = cliente.post(
        f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True}
    ).json()
    a.aviso_banco(cliente, d["movimiento"], esc.eq.camila)
    assert a.saldo(db, "rifador_por_pagar", esc.rifa.id) == 0
    assert a.saldo(db, "contracargos_en_disputa", esc.rifa.id) == 0
    a.libro_cuadra(db)


def test_contracargo_perdido_despues_de_pagar_es_perdida_de_clover(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    _hasta_desembolso_pedido(cliente, db, esc)
    d = cliente.post(
        f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True}
    ).json()
    a.aviso_banco(cliente, d["movimiento"], esc.eq.camila)
    _contracargo(cliente, esc, ref="CB-TARDE")
    codigo = cliente.get("/admin/finanzas/contracargos", headers=esc.eq.camila.h).json()["items"][0]["id"]
    r = cliente.post(
        f"/ensayo/pasarela/contracargos/{codigo}/resultado", headers=esc.eq.camila.h, json={"resultado": "perdido"}
    )
    assert r.json()["efecto"] == "contracargo_perdido"
    assert a.saldo(db, "perdidas_contracargos", esc.rifa.id) == 80_000
    a.libro_cuadra(db)


def test_conciliacion_con_cobro_duplicado_y_pago_sin_boleto(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    # Un pago tardío (la reserva venció): la pasarela lo cobró pero no hay boleto.
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [600]}, headers=esc.laura.h)
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=esc.laura.h).json()
    a.ir_a(a.reloj.ahora() + timedelta(minutes=21))
    from app.modulos.pagos import servicio as pagos

    db.expire_all()
    tarde = pagos.obtener_pago(db, p["referencia"])
    cuerpo, firma = pagos.aviso_simulado(tarde, "aprobado")
    cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    # Cierran las ventas y al día siguiente se lee el corte, con un cobro duplicado del pago de Laura.
    a.ir_a(esc.rifa.cierre_ventas_en)
    assert cliente.post(f"/admin/rifas/{esc.rifa.codigo}/cierre-ventas", headers=esc.eq.julian.h).status_code == 200
    a.ir_a(a.reloj.ahora() + timedelta(days=1))
    r = cliente.post("/ensayo/pasarela/corte", headers=esc.eq.camila.h, json={"duplicados": [esc.pago.referencia]})
    assert r.status_code == 200, r.text

    det = cliente.get(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert det["estado"] == "con_diferencia"
    assert det["clover"] == {"boletos": 1, "valor": 80_000}
    assert det["pasarela"]["pagos"] == 3 and det["pasarela"]["valor"] == 240_000
    assert det["diferencia"] == 160_000
    tipos = {x["tipo"]: x for x in det["lista"]}
    assert set(tipos) == {"cobro_duplicado", "pago_sin_boleto"}
    assert det["acciones"]["conciliar"] == {"razon": "partidas_abiertas", "cantidad": 2}
    r = cliente.post(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/cierre", headers=esc.eq.camila.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PARTIDAS_ABIERTAS"
    # El cobro duplicado quedó como «por identificar» en el libro.
    assert a.saldo(db, "cobros_por_identificar", esc.rifa.id) == -80_000

    base = f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/partidas"
    r = cliente.post(
        f"{base}/{tipos['cobro_duplicado']['id']}/devolucion",
        headers=esc.eq.camila.h,
        json={"motivo_codigo": "cobro_duplicado", "motivo_detalle": "La pasarela cobró dos veces el mismo pago"},
    )
    assert r.status_code == 200, r.text
    assert "MV-" in r.json()["mensaje"]
    r = cliente.post(
        f"{base}/{tipos['pago_sin_boleto']['id']}/explicacion",
        headers=esc.eq.camila.h,
        json={"motivo_codigo": "devolucion_en_tramite", "motivo_detalle": "Devolución automática en trámite"},
    )
    assert r.status_code == 200
    # Releer el corte no reabre partidas ni duplica asientos.
    cliente.post("/ensayo/pasarela/corte", headers=esc.eq.camila.h, json={"duplicados": [esc.pago.referencia]})
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Partida)) == 2
    r = cliente.post(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/cierre", headers=esc.eq.camila.h)
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "conciliado"
    # La pasarela liquidó todo lo cobrado al banco (menos su comisión del 2,9 %).
    assert a.saldo(db, "pasarela_por_cobrar", esc.rifa.id) == 0
    assert a.saldo(db, "banco_clover", esc.rifa.id) == 240_000 - 6_960
    # La devolución del duplicado sale de «por identificar».
    devs = cliente.get("/admin/finanzas/devoluciones", headers=esc.eq.camila.h).json()["items"]
    dup = next(x for x in devs if x["tipo"] == "cobro_duplicado")
    cliente.post(f"/admin/finanzas/devoluciones/{dup['id']}/aprobacion", headers=esc.eq.sofia.h, json={})
    cliente.post(f"/admin/finanzas/devoluciones/{dup['id']}/aprobacion", headers=esc.eq.daniel.h, json={})
    cliente.post(
        f"/ensayo/pasarela/devoluciones/{dup['id']}/resultado", headers=esc.eq.camila.h, json={"resultado": "hecha"}
    )
    assert a.saldo(db, "cobros_por_identificar", esc.rifa.id) == 0
    libro = cliente.get(f"/admin/finanzas/libro?rifa={esc.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert libro["cuadra"] is True
    a.libro_cuadra(db)


def test_partida_abierta_frena_el_desembolso(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    _hasta_desembolso_pedido(cliente, db, esc)
    cliente.post("/ensayo/pasarela/corte", headers=esc.eq.camila.h, json={"duplicados": [esc.pago.referencia]})
    cliente.get(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}", headers=esc.eq.camila.h)
    d = cliente.get(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}", headers=esc.eq.sofia.h).json()
    assert d["acciones"]["aprobar"] == {"razon": "partidas_abiertas", "cantidad": 1}
    # Lo recaudado es lo que reportó la pasarela (el pago de Laura, cobrado dos veces; los demás boletos no pasaron
    # por ella): no se copia de lo vendido.
    assert d["liquidacion"]["vendido"] == 880_000 and d["liquidacion"]["recaudado_pasarela"] == 160_000
    r = cliente.post(
        f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True}
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PARTIDAS_ABIERTAS"
    # Operaciones no concilia (lo hace quien tiene finanzas.aprobar).
    r = cliente.post(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/cierre", headers=esc.eq.andrea.h)
    assert r.status_code == 403
