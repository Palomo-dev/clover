"""Devoluciones (A7): siempre dos aprobaciones de personas distintas a quien pidió; regla «ganador no vendido» que
devuelve a los compradores; pago aprobado sin boleto; reintento tras una falla de la pasarela; el libro cuadra y
el aviso repetido de la pasarela no devuelve dos veces."""

from datetime import timedelta

from sqlalchemy import func, select

from app.modulos.dinero_entrega.modelos import AsientoIdempotente, Devolucion
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas.modelos import Rifa
from tests.dinero_entrega import ayudas as a


def _regla(db, rifa_id, regla: str) -> None:
    rifa = db.get(Rifa, rifa_id)
    rifa.parametros_congelados = {**rifa.parametros_congelados, "regla_ganador_no_vendido": regla}
    db.commit()


def _aprobar(cliente, codigo, quien, **k):
    return cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json=k)


def _pasarela(cliente, codigo, quien, resultado="hecha"):
    return cliente.post(
        f"/ensayo/pasarela/devoluciones/{codigo}/resultado", headers=quien.h, json={"resultado": resultado}
    )


def test_ganador_no_vendido_con_regla_devolver(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)  # vendidos: 0–9 y 427
    _regla(db, esc.rifa.id, "devolver_a_compradores")
    r = a.sortear(cliente, db, esc, numero="5888")  # gana el 888: no se vendió
    assert r["resultado"] == "ganador_no_vendido"
    estado = cliente.get(f"/admin/rifas/{esc.rifa.codigo}/ganador-no-vendido", headers=esc.eq.daniel.h).json()
    assert estado["regla"] == "devolver_a_compradores" and estado["resolucion"]["origen"] == "regla"
    devs = cliente.get("/admin/finanzas/devoluciones", headers=esc.eq.camila.h).json()
    assert devs["total"] == 1
    fila = devs["items"][0]
    assert fila["tipo"] == "compradores_rifa" and fila["destinatarios"] == 11 and fila["valor"] == 11 * 80_000
    codigo = fila["id"]
    det = cliente.get(f"/admin/finanzas/devoluciones/{codigo}", headers=esc.eq.camila.h).json()
    assert det["pidio"]["actor"] == {"tipo": "sistema"} and det["comision"] == 0
    assert "Clover no cobra comisión" in det["texto"]

    # Dos aprobaciones de personas distintas; no sale dinero con una sola.
    r = _aprobar(cliente, codigo, esc.eq.camila)
    assert r.status_code == 200 and r.json()["estado"] == "aprobacion_1"
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == 0
    r = _aprobar(cliente, codigo, esc.eq.camila)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    r = _aprobar(cliente, codigo, esc.eq.sofia)
    assert r.status_code == 200 and r.json()["estado"] == "en_pago"
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == -880_000

    # La pasarela confirma; repetir el aviso no devuelve dos veces.
    assert _pasarela(cliente, codigo, esc.eq.camila).status_code == 200
    assert _pasarela(cliente, codigo, esc.eq.camila).json()["avisos"] == []  # ya no hay pagos en curso
    det = cliente.get(f"/admin/finanzas/devoluciones/{codigo}", headers=esc.eq.camila.h).json()
    assert det["estado"] == "devuelta" and all(x["estado"] == "devuelta" for x in det["lista"])
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == 0
    assert a.saldo(db, "banco_clover", esc.rifa.id) == -880_000
    db.expire_all()
    assert (
        db.scalar(
            select(func.count())
            .select_from(AsientoIdempotente)
            .where(AsientoIdempotente.clave.like("devolucion:%:pagada"))
        )
        == 11
    )
    a.libro_cuadra(db)


def test_ganador_no_vendido_lo_decide_el_panel(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=5)
    _regla(db, esc.rifa.id, "decide_panel")
    a.sortear(cliente, db, esc, numero="5888")
    estado = cliente.get(f"/admin/rifas/{esc.rifa.codigo}/ganador-no-vendido", headers=esc.eq.daniel.h).json()
    assert estado["sin_resolver"] is True and estado["resolucion"] is None
    # Sortear de nuevo necesita el contrato de sorteos (pedido en INTEGRAR.md).
    r = cliente.post(
        f"/admin/rifas/{esc.rifa.codigo}/ganador-no-vendido/resolucion",
        headers=esc.eq.daniel.h,
        json={"opcion": "sortear_de_nuevo"},
    )
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "MODULO_NO_DISPONIBLE"
    # Finanzas no decide sorteos.
    r = cliente.post(
        f"/admin/rifas/{esc.rifa.codigo}/ganador-no-vendido/resolucion",
        headers=esc.eq.camila.h,
        json={"opcion": "devolver_a_compradores"},
    )
    assert r.status_code == 403
    r = cliente.post(
        f"/admin/rifas/{esc.rifa.codigo}/ganador-no-vendido/resolucion",
        headers=esc.eq.daniel.h,
        json={"opcion": "devolver_a_compradores", "nota": "Decisión del comité"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["resolucion"]["origen"] == "panel" and r.json()["efecto"]["devolucion"]
    r = cliente.post(
        f"/admin/rifas/{esc.rifa.codigo}/ganador-no-vendido/resolucion",
        headers=esc.eq.daniel.h,
        json={"opcion": "devolver_a_compradores"},
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "YA_RESUELTO"
    # Daniel la pidió: no da ninguna de las dos aprobaciones.
    codigo = (
        r.json()["error"]["detalles"].get("devolucion")
        or cliente.get("/admin/finanzas/devoluciones", headers=esc.eq.camila.h).json()["items"][0]["id"]
    )
    r = _aprobar(cliente, codigo, esc.eq.daniel)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"


def test_con_la_regla_actual_sorteos_programa_otro_intento(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=5)
    a.sortear(cliente, db, esc, numero="5888")
    estado = cliente.get(f"/admin/rifas/{esc.rifa.codigo}/ganador-no-vendido", headers=esc.eq.daniel.h).json()
    assert estado["regla"] == "sortear_de_nuevo" and estado["nuevo_intento"]["intento"] == 2
    assert estado["sin_resolver"] is False
    assert cliente.get("/admin/finanzas/devoluciones", headers=esc.eq.camila.h).json()["total"] == 0
    assert cliente.get("/premios", headers=esc.laura.h).json() == []


def test_pago_aprobado_sin_boleto_se_devuelve(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    # Laura reserva, crea el pago y la reserva vence antes del aviso: el pago queda «por devolver».
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [500]}, headers=esc.laura.h)
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=esc.laura.h).json()
    a.ir_a(a.reloj.ahora() + timedelta(minutes=11))
    db.expire_all()
    from app.modulos.pagos import servicio as pagos

    pago = pagos.obtener_pago(db, p["referencia"])
    cuerpo, firma = pagos.aviso_simulado(pago, "aprobado")
    assert (
        cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma}).json()["efecto"]
        == "por_devolver"
    )
    devs = cliente.get("/admin/finanzas/devoluciones", headers=esc.eq.camila.h).json()["items"]
    assert len(devs) == 1 and devs[0]["tipo"] == "pago_sin_boleto" and devs[0]["valor"] == 80_000
    codigo = devs[0]["id"]
    _aprobar(cliente, codigo, esc.eq.camila)
    assert _aprobar(cliente, codigo, esc.eq.daniel).json()["estado"] == "en_pago"
    # pagos ya había dejado el dinero en «devoluciones por pagar»: aprobar no asienta de nuevo.
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == -80_000
    _pasarela(cliente, codigo, esc.eq.camila)
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == 0
    db.expire_all()
    assert db.get(Pago, pago.id).estado in (
        "por_devolver",
        "devuelto",
    )  # «devuelto» cuando exista pagos.marcar_devuelto
    a.libro_cuadra(db)


def test_devolucion_de_un_boleto_con_tres_personas_y_reintento(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    a.sortear(cliente, db, esc, numero="5111")  # gana un número no vendido; Laura sigue con su boleto
    from app.modulos.boletos.modelos import Boleto

    boleto = db.scalar(select(Boleto).where(Boleto.pago_id == esc.pago.id))
    r = cliente.post(
        "/admin/finanzas/devoluciones",
        headers=esc.eq.camila.h,
        json={
            "tipo": "boleto",
            "boletos": [str(boleto.id)],
            "motivo_codigo": "comprador_menor",
            "motivo_detalle": "La compradora demostró ser menor de edad",
        },
    )
    assert r.status_code == 201, r.text
    codigo = r.json()["id"]
    # Pedir dos veces lo mismo no abre dos devoluciones.
    r2 = cliente.post(
        "/admin/finanzas/devoluciones",
        headers=esc.eq.camila.h,
        json={
            "tipo": "boleto",
            "boletos": [str(boleto.id)],
            "motivo_codigo": "comprador_menor",
            "motivo_detalle": "La compradora demostró ser menor de edad",
        },
    )
    assert r2.json()["id"] == codigo
    assert _aprobar(cliente, codigo, esc.eq.camila).json()["error"]["codigo"] == "MISMA_PERSONA"
    assert _aprobar(cliente, codigo, esc.eq.sofia).json()["estado"] == "aprobacion_1"
    r = _aprobar(cliente, codigo, esc.eq.sofia)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    assert _aprobar(cliente, codigo, esc.eq.daniel).json()["estado"] == "en_pago"
    # Moderación no tiene permisos de dinero; fiscalización solo lee.
    assert _aprobar(cliente, codigo, esc.eq.fiscal).json()["error"]["codigo"] == "SOLO_LECTURA"
    # La pasarela falla y se reintenta.
    _pasarela(cliente, codigo, esc.eq.camila, "fallida")
    det = cliente.get(f"/admin/finanzas/devoluciones/{codigo}", headers=esc.eq.camila.h).json()
    assert det["estado"] == "fallida" and det["acciones"]["reintentar"] is True
    r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/reintento", headers=esc.eq.camila.h)
    assert r.json()["estado"] == "en_pago"
    _pasarela(cliente, codigo, esc.eq.camila)
    assert cliente.get(f"/admin/finanzas/devoluciones/{codigo}", headers=esc.eq.camila.h).json()["estado"] == "devuelta"
    db.expire_all()
    dev = db.scalar(select(Devolucion).where(Devolucion.codigo == codigo))
    assert dev.pagada_en is not None
    a.libro_cuadra(db)
