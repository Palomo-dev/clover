"""Desembolsos (A7, R17): una aprobación hasta el umbral, dos por encima; quien pide no aprueba; retención
con «Deshacer»; banco que devuelve; segunda aprobación rechazada en /admin/aprobaciones; nunca antes de cerrar
la entrega."""

import threading
import time
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.dinero_entrega import desembolsos
from app.modulos.dinero_entrega.modelos import AsientoIdempotente, Desembolso
from app.modulos.dinero_entrega.proveedores import aviso_firmado
from tests.dinero_entrega import ayudas as a


def _hasta_liquidar(cliente, db, vendidos_extra=899, **k):
    esc = a.escenario(cliente, db, vendidos_extra=vendidos_extra, **k)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    liq = a.liquidar(cliente, esc)
    return esc, liq


def _url(esc, accion=""):
    return f"/admin/finanzas/desembolsos/{esc.rifa.codigo}{accion}"


APRUEBA = {
    "revisado": True,
    "motivo_codigo": "entrega_cerrada_conciliado",
    "motivo_detalle": "Todo revisado sin hallazgos",
}


def test_no_se_pide_antes_de_cerrar_la_entrega(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    a.liquidar(cliente, esc)  # liquidar antes de la entrega es posible; pagar no
    d = cliente.get(_url(esc), headers=esc.eq.camila.h).json()
    assert d["estado"] == "retenido" and d["retencion"]["causa"] == "entrega"
    assert d["acciones"]["pedir"] == {"razon": "entrega_abierta"}
    r = cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "ENTREGA_ABIERTA"
    r17 = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/desembolso", headers=esc.rifador.h).json()
    assert r17["estado"] == "Espera la entrega del premio" and "valide la entrega" in r17["en_revision_texto"]


def test_hasta_el_umbral_basta_una_aprobacion_de_otra_persona(cliente, db):
    # 10 vendidos + 1 de Laura: el desembolso queda muy por debajo de $ 20.000.000.
    esc, liq = _hasta_liquidar(cliente, db, vendidos_extra=10)
    assert liq["desembolso"] < 20_000_000
    # Sin ningún corte leído no se dice cuánto recaudó la pasarela.
    d = cliente.get(_url(esc), headers=esc.eq.camila.h).json()
    assert d["liquidacion"]["recaudado_pasarela"] is None and d["liquidacion"]["vendido"] == 880_000

    def lo_que_ve_el_rifador() -> str:
        d = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/liquidacion", headers=esc.rifador.h).json()
        return d["estado_desembolso"]

    assert cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h).status_code == 200
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.camila.h, json={"revisado": True})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json={"revisado": False})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "REVISION_REQUERIDA"
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "en_transferencia" and r.json()["aprobaciones_requeridas"] == 1
    assert lo_que_ve_el_rifador() == "pendiente_aprobacion"
    assert a.aviso_banco(cliente, r.json()["movimiento"], esc.eq.sofia).json()["efecto"] == "desembolso_transferido"
    assert lo_que_ve_el_rifador() == "transferido"
    assert a.saldo(db, "rifador_por_pagar", esc.rifa.id) == 0
    a.libro_cuadra(db)


def test_sobre_el_umbral_la_segunda_desde_aprobaciones_y_rechazo(cliente, db):
    esc, _ = _hasta_liquidar(cliente, db)
    assert cliente.post(_url(esc, "/solicitud"), headers=esc.eq.andrea.h).status_code == 200  # operaciones pide
    # Operaciones no aprueba (matriz de A11).
    assert cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.andrea.h, json=APRUEBA).status_code == 403
    # Sin motivo no hay aprobación 1 sobre el umbral.
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.camila.h, json={"revisado": True})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.camila.h, json=APRUEBA)
    assert r.status_code == 200 and r.json()["estado"] == "aprobacion_1"
    codigo_da = r.json()["doble"]["aprobacion"]
    # La segunda se rechaza en /admin/aprobaciones: vuelve a «por aprobar» y no sale dinero.
    r = cliente.post(
        f"/admin/aprobaciones/{codigo_da}/rechazo",
        headers=esc.eq.daniel.h,
        json={"motivo_codigo": "otro", "motivo_detalle": "Falta revisar la cuenta de destino"},
    )
    assert r.status_code == 200, r.text
    d = cliente.get(_url(esc), headers=esc.eq.camila.h).json()
    assert d["estado"] == "por_aprobar" and d["doble"] is None
    # Nueva ronda: aprobación 1 de Sofía y aprobación 2 de Daniel desde /admin/aprobaciones.
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json=APRUEBA)
    codigo_da = r.json()["doble"]["aprobacion"]
    r = cliente.post(f"/admin/aprobaciones/{codigo_da}/aprobacion", headers=esc.eq.daniel.h, json={"nota": "ok"})
    assert r.status_code == 200, r.text
    d = cliente.get(_url(esc), headers=esc.eq.camila.h).json()
    assert d["estado"] == "en_transferencia" and d["doble"]["segunda"]["quien"]["nombre"] == "Daniel Cárdenas"
    a.libro_cuadra(db)


def test_quien_pide_no_da_la_segunda_aunque_tenga_permiso(cliente, db):
    esc, _ = _hasta_liquidar(cliente, db)
    assert cliente.post(_url(esc, "/solicitud"), headers=esc.eq.daniel.h).status_code == 200
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.camila.h, json=APRUEBA)
    codigo_da = r.json()["doble"]["aprobacion"]
    r = cliente.post(f"/admin/aprobaciones/{codigo_da}/aprobacion", headers=esc.eq.daniel.h, json={})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    db.expire_all()
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == esc.rifa.id))
    assert d.estado == "aprobacion_1" and d.referencia_banco is None
    assert a.saldo(db, "banco_clover", esc.rifa.id) == 0


def test_retener_y_liberar(cliente, db):
    esc, _ = _hasta_liquidar(cliente, db, vendidos_extra=10)
    cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h)
    r = cliente.post(
        _url(esc, "/retencion"),
        headers=esc.eq.camila.h,
        json={"motivo_codigo": "investigacion_fraude", "motivo_detalle": "Alerta de fraude abierta en A9"},
    )
    assert r.status_code == 200 and r.json()["estado"] == "retenido" and r.json()["retencion"]["causa"] == "manual"
    r = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "DESEMBOLSO_RETENIDO"
    r17 = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/desembolso", headers=esc.rifador.h).json()
    assert r17["en_revision_texto"] == "Clover está revisando tu desembolso."  # sin el detalle
    r = cliente.delete(
        _url(esc, "/retencion?motivo_codigo=revision_terminada&motivo_detalle=Revisión%20terminada%20sin%20hallazgos"),
        headers=esc.eq.camila.h,
    )
    assert r.status_code == 200 and r.json()["estado"] == "por_aprobar"
    assert cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json={"revisado": True}).status_code == 200


def test_el_banco_devuelve_la_transferencia(cliente, db):
    esc, _ = _hasta_liquidar(cliente, db, vendidos_extra=10)

    def cuenta() -> dict:
        return cliente.get("/rifador/cuenta-bancaria", headers=esc.rifador.h).json()

    assert cuenta()["estado"] == "confirmada"
    cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h)
    d = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json={"revisado": True}).json()
    r = a.aviso_banco(cliente, d["movimiento"], esc.eq.camila, "devuelta")
    assert r.json()["efecto"] == "desembolso_devuelto"
    r17 = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/desembolso", headers=esc.rifador.h).json()
    assert r17["estado"] == "Pago devuelto" and r17["pago_devuelto"]["accion"] == "Revisar datos bancarios"
    assert a.saldo(db, "banco_clover", esc.rifa.id) == 0  # no salió dinero
    c = cuenta()  # la cuenta dice lo mismo que el pago
    assert (c["estado"], c["estado_visible"]) == ("devuelta", "Por corregir")
    assert c["devuelta_en"] and c["motivo_devolucion"] == r17["pago_devuelto"]["motivo"]
    # Se pide de nuevo y sale con otra referencia.
    assert cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h).status_code == 200
    assert cuenta()["estado"] == "confirmada"
    d2 = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json={"revisado": True}).json()
    assert d2["referencia_banco"] != d["referencia_banco"]
    assert a.aviso_banco(cliente, d2["movimiento"], esc.eq.camila).json()["efecto"] == "desembolso_transferido"
    a.libro_cuadra(db)


def test_aviso_del_banco_a_la_vez_desde_dos_hilos(cliente, db, app):
    esc, liq = _hasta_liquidar(cliente, db, vendidos_extra=10)
    cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h)
    d = cliente.post(_url(esc, "/aprobacion"), headers=esc.eq.sofia.h, json={"revisado": True}).json()
    cuerpo, firma = aviso_firmado(
        {
            "tipo": "transferencia",
            "referencia": d["referencia_banco"],
            "resultado": "pagada",
            "valor": liq["desembolso"],
        },
        "EV-HILOS",
    )
    barrera = threading.Barrier(2)

    def enviar(_: int):
        propio = TestClient(app)
        barrera.wait(timeout=30)
        return propio.post("/dinero/avisos/banco", content=cuerpo, headers={"X-Firma": firma})

    with ThreadPoolExecutor(max_workers=2) as ex:
        respuestas = list(ex.map(enviar, range(2)))
    assert all(r.status_code == 200 for r in respuestas), [r.text for r in respuestas]
    assert sorted(r.json()["duplicado"] for r in respuestas) == [False, True]
    db.expire_all()
    assert (
        db.scalar(
            select(func.count()).select_from(AsientoIdempotente).where(AsientoIdempotente.clave.like("desembolso:%"))
        )
        == 1
    )
    assert a.saldo(db, "banco_clover", esc.rifa.id) == -liq["desembolso"]
    a.libro_cuadra(db)


def _firmar_a_la_vez(monkeypatch, nombre: str, codigo: str, quienes) -> list[str]:
    """Dos personas firman al mismo tiempo. La primera se demora con su firma a medio guardar: ahí llega la otra."""
    dueno, atributo = {"pedir": (desembolsos.aprobaciones, "pedir"), "transferir": (desembolsos, "_transferir")}[nombre]
    original = getattr(dueno, atributo)

    def _con_pausa(*x, **k):
        salida = original(*x, **k)
        time.sleep(0.7)
        return salida

    monkeypatch.setattr(dueno, atributo, _con_pausa)
    barrera = threading.Barrier(len(quienes))

    def intento(ident) -> str:
        with nueva_sesion() as s:
            actor = s.get(Usuario, ident)
            barrera.wait(timeout=30)
            try:
                return desembolsos.aprobar(s, actor, codigo, APRUEBA)["estado"]
            except ErrorClover as e:
                return f"{e.estado_http} {e.codigo}"

    with ThreadPoolExecutor(len(quienes)) as ex:
        return sorted(ex.map(intento, quienes))


def test_dos_primeras_firmas_a_la_vez(cliente, db, monkeypatch):
    esc, _ = _hasta_liquidar(cliente, db)
    assert cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h).status_code == 200
    quienes = [esc.eq.sofia.u.id, esc.eq.daniel.u.id]
    db.commit()
    salida = _firmar_a_la_vez(monkeypatch, "pedir", esc.rifa.codigo, quienes)
    assert salida == ["409 YA_FIRMADA", "aprobacion_1"]
    db.expire_all()
    d = db.scalar(select(Desembolso))
    assert d.aprobacion_id is not None and d.referencia_banco is None


def test_dos_firmas_a_la_vez_cuando_basta_una_pagan_una_sola_vez(cliente, db, monkeypatch):
    esc, _ = _hasta_liquidar(cliente, db, vendidos_extra=10)
    assert cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h).status_code == 200
    quienes = [esc.eq.sofia.u.id, esc.eq.daniel.u.id]
    db.commit()
    salida = _firmar_a_la_vez(monkeypatch, "transferir", esc.rifa.codigo, quienes)
    assert salida == ["409 DESEMBOLSO_NO_POR_APROBAR", "en_transferencia"]


def test_aviso_sin_firma_valida(cliente, db):
    cuerpo, _ = aviso_firmado({"tipo": "transferencia", "referencia": "TR-1", "resultado": "pagada"})
    r = cliente.post("/dinero/avisos/banco", content=cuerpo, headers={"X-Firma": "falsa"})
    assert r.status_code == 401 and r.json()["error"]["codigo"] == "FIRMA_INVALIDA"
    cuerpo, firma = aviso_firmado({"tipo": "otro"})
    r = cliente.post("/dinero/avisos/banco", content=cuerpo, headers={"X-Firma": firma})
    assert r.status_code == 400 and r.json()["error"]["codigo"] == "AVISO_INVALIDO"


def test_cola_de_desembolsos_por_segmento(cliente, db):
    esc, _ = _hasta_liquidar(cliente, db)
    cola = cliente.get("/admin/finanzas/desembolsos?segmento=abiertos", headers=esc.eq.camila.h).json()
    assert (
        cola["total"] == 1 and cola["items"][0]["estado"] == "por_pedir" and cola["items"][0]["mas_del_umbral"] is True
    )
    cliente.post(_url(esc, "/solicitud"), headers=esc.eq.camila.h)
    cola = cliente.get(
        "/admin/finanzas/desembolsos?segmento=por_aprobar&mas_del_umbral=true", headers=esc.eq.camila.h
    ).json()
    assert cola["total"] == 1 and cola["segmentos"]["por_aprobar"] == 1
    resumen = cliente.get("/admin/finanzas/resumen", headers=esc.eq.camila.h).json()
    assert resumen["desembolsos_por_aprobar"] == 1
    # Fiscalización lee; moderación no.
    assert cliente.get("/admin/finanzas/desembolsos", headers=esc.eq.fiscal.h).status_code == 200
    r = cliente.post(
        _url(esc, "/retencion"),
        headers=esc.eq.fiscal.h,
        json={"motivo_codigo": "investigacion_fraude", "motivo_detalle": "x" * 12},
    )
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
