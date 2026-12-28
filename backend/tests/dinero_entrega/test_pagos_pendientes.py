"""A7 (revisión de dinero, 2026-12): si el aviso de la pasarela se pierde, se le pregunta. El resultado entra por el
mismo camino que el aviso, y se aplica una sola vez aunque lleguen los dos."""

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import func, select, update

from app.core.db import nueva_sesion
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.pagos import pasarela, pendientes
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import NotificacionPasarela, Pago
from tests.dinero_entrega import ayudas as a


@pytest.fixture(autouse=True)
def _limpia():
    pasarela.PasarelaSimulada.estados.clear()
    yield
    pasarela.PasarelaSimulada.estados.clear()


def _pendiente(cliente, db, esc, numero: int, hace: timedelta) -> Pago:
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [numero]}, headers=esc.laura.h)
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=esc.laura.h)
    ref = p.json()["referencia"]
    db.execute(update(Pago).where(Pago.referencia == ref).values(creado_en=func.now() - hace))
    db.commit()
    db.expire_all()
    return pagos.obtener_pago(db, ref)


def _dice(pago: Pago, resultado: str, monto: int | None = 80_000) -> None:
    pasarela.PasarelaSimulada.estados[pago.referencia] = pasarela.EstadoCobro(
        resultado, monto, "COP", f"SIM-{pago.referencia}", None if resultado == "aprobado" else "Fondos insuficientes."
    )


def _boletos(db, pago) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Boleto).where(Boleto.pago_id == pago.id))


def test_aviso_perdido_se_recupera(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    viejo = _pendiente(cliente, db, esc, 500, timedelta(minutes=6))
    rechazado = _pendiente(cliente, db, esc, 501, timedelta(minutes=6))
    reciente = _pendiente(cliente, db, esc, 502, timedelta(minutes=1))
    callado = _pendiente(cliente, db, esc, 503, timedelta(minutes=6))
    otro_valor = _pendiente(cliente, db, esc, 504, timedelta(minutes=6))
    _dice(viejo, "aprobado")
    _dice(rechazado, "rechazado", None)
    _dice(reciente, "aprobado")
    _dice(otro_valor, "aprobado", 8_000)
    assert pendientes.preguntar(db) == 3
    assert _boletos(db, viejo) == 1
    assert [p.estado for p in (viejo, rechazado, reciente, callado, otro_valor)] == [
        "aprobado",
        "rechazado",
        "pendiente",
        "pendiente",
        "por_devolver",
    ]
    assert pendientes.preguntar(db) == 0  # al que no respondió no se le pregunta sin parar
    a.libro_cuadra(db)


@pytest.mark.parametrize("primero", ["aviso", "pregunta"])
def test_llegan_el_aviso_y_la_respuesta(cliente, db, primero):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = _pendiente(cliente, db, esc, 500, timedelta(minutes=6))
    _dice(pago, "aprobado")
    pasos = [
        lambda: pagos.procesar_notificacion(db, *pagos.aviso_simulado(pago, "aprobado")),
        lambda: pendientes.preguntar(db),
    ]
    for paso in pasos if primero == "aviso" else pasos[::-1]:
        paso()
    assert _boletos(db, pago) == 1
    a.libro_cuadra(db)
    assert a.saldo(db, "custodia_compradores", esc.rifa.id) == -160_000


def test_llegan_a_la_vez(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = _pendiente(cliente, db, esc, 500, timedelta(minutes=6))
    _dice(pago, "aprobado")
    cuerpo, firma = pagos.aviso_simulado(pago, "aprobado")
    db.commit()
    barrera = threading.Barrier(4)

    def correr(i: int) -> None:
        with nueva_sesion() as s:
            barrera.wait(timeout=30)
            pagos.procesar_notificacion(s, cuerpo, firma) if i % 2 else pendientes.preguntar(s)

    with ThreadPoolExecutor(4) as ex:
        list(ex.map(correr, range(4)))
    assert _boletos(db, pago) == 1
    a.libro_cuadra(db)


def test_pasado_el_plazo_queda_para_revisar_y_no_se_da_por_rechazado(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = _pendiente(cliente, db, esc, 500, timedelta(hours=25))
    pendientes.preguntar(db)
    db.expire_all()
    assert pago.estado == "pendiente" and pago.detalle["por_revisar"] == "sin_respuesta"
    accion = EventoAuditoria.accion == "pago.por_revisar"
    assert db.scalar(select(func.count()).select_from(EventoAuditoria).where(accion)) == 1
    r = cliente.get("/admin/finanzas/pagos-por-revisar", headers=esc.eq.camila.h)
    assert r.status_code == 200, r.text
    assert [(x["referencia"], x["motivo"]["codigo"], x["valor"]) for x in r.json()["items"]] == [
        (pago.referencia, "sin_respuesta", 80_000)
    ]
    assert cliente.get("/admin/finanzas/resumen", headers=esc.eq.camila.h).json()["pagos_por_revisar"] == 1
    # Si por fin responde, se aplica y sale de la lista.
    _dice(pago, "rechazado")
    detalle = {**pago.detalle, "consulta": {"veces": 1, "cuando": "2020-01-01T00:00:00+00:00"}}
    db.execute(update(Pago).where(Pago.id == pago.id).values(detalle=detalle))
    db.commit()
    assert pendientes.preguntar(db) == 1
    assert cliente.get("/admin/finanzas/pagos-por-revisar", headers=esc.eq.camila.h).json()["items"] == []


def test_una_pasarela_caida_no_frena_a_los_demas(cliente, db, monkeypatch):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    malo = _pendiente(cliente, db, esc, 500, timedelta(minutes=8))
    bueno = _pendiente(cliente, db, esc, 501, timedelta(minutes=6))
    _dice(bueno, "aprobado")
    normal = pasarela.PasarelaSimulada.consultar_pago

    def consultar(self, referencia, referencia_pasarela):
        if referencia == malo.referencia:
            raise TimeoutError("la pasarela no contesta")
        return normal(self, referencia, referencia_pasarela)

    monkeypatch.setattr(pasarela.PasarelaSimulada, "consultar_pago", consultar)
    assert pendientes.preguntar(db) == 1
    assert _boletos(db, bueno) == 1 and malo.estado == "pendiente"
    assert db.scalar(select(func.count()).select_from(NotificacionPasarela)) == 2
