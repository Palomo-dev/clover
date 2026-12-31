"""A4 y A5 (revisión de dinero, 2026-12): lo que de verdad cobró la pasarela se compara con lo pedido, y un pago
rechazado que después se aprueba no se pierde: se devuelve, una sola vez."""

import json
import uuid

import pytest
from sqlalchemy import func, select

from app.core.config import obtener_settings
from app.core.seguridad import firmar
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto, NumeroRifa
from app.modulos.dinero_entrega.modelos import Devolucion
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import NotificacionPasarela, Pago
from tests.dinero_entrega import ayudas as a


def _avisar(cliente, pago: Pago, resultado: str = "aprobado", evento: str | None = None, **cambios):
    datos = {
        "evento_id": evento or f"EV-{uuid.uuid4().hex[:12]}",
        "referencia": pago.referencia,
        "resultado": resultado,
        "monto": pago.monto,
        **cambios,
    }
    cuerpo = json.dumps({k: v for k, v in datos.items() if v is not None}).encode()
    firma = firmar(cuerpo, obtener_settings().pasarela_secreto)
    return cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})


def _pendiente(cliente, db, esc, numeros: list[int]) -> Pago:
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": numeros}, headers=esc.laura.h)
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "tarjeta"}, headers=esc.laura.h)
    assert p.status_code == 201, p.text
    db.expire_all()
    return pagos.obtener_pago(db, p.json()["referencia"])


def _boletos_de(db, pago) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Boleto).where(Boleto.pago_id == pago.id))


def _devoluciones(db) -> list[Devolucion]:
    db.expire_all()
    return list(db.scalars(select(Devolucion)))


def _pagar(cliente, esc, codigo: str) -> None:
    for quien in (esc.eq.sofia, esc.eq.daniel):
        r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json={})
        assert r.status_code == 200, r.text
    ruta = f"/ensayo/pasarela/devoluciones/{codigo}/resultado"
    assert cliente.post(ruta, headers=esc.eq.camila.h, json={"resultado": "hecha"}).status_code == 200


# ---- A4 ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("cobrado", [80_000, 1, 200_000])
def test_la_pasarela_cobro_otro_valor(cliente, db, cobrado):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = _pendiente(cliente, db, esc, [500, 501])  # $160.000
    r = _avisar(cliente, pago, monto=cobrado)
    assert r.status_code == 200 and r.json()["efecto"] == "por_devolver", r.text
    assert _boletos_de(db, pago) == 0
    estados = set(db.scalars(select(NumeroRifa.estado).where(NumeroRifa.numero.in_([500, 501]))))
    assert estados == {"disponible"}  # los números vuelven a la venta
    assert pago.estado == "por_devolver" and pago.detalle["monto_por_devolver"] == cobrado
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == -cobrado
    [dev] = _devoluciones(db)
    assert dev.valor == cobrado
    _pagar(cliente, esc, dev.codigo)
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == 0
    a.libro_cuadra(db)


def test_aprobado_sin_valor_no_se_aplica(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = _pendiente(cliente, db, esc, [500])
    for malo in (None, "", "ochenta mil", 0, -80_000, 79_999.5, True):
        r = _avisar(cliente, pago, monto=malo)
        assert r.status_code == 400 and r.json()["error"]["codigo"] == "NOTIFICACION_INVALIDA", (malo, r.text)
    assert _boletos_de(db, pago) == 0 and pago.estado == "pendiente"
    assert (
        db.scalar(
            select(func.count()).select_from(EventoAuditoria).where(EventoAuditoria.accion == "pago.aviso_sin_valor")
        )
        == 7
    )
    # Un rechazo no necesita valor.
    assert _avisar(cliente, pago, "rechazado", monto=None).json()["estado_pago"] == "rechazado"


def test_moneda_distinta_no_emite_y_queda_para_revisar(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = _pendiente(cliente, db, esc, [500])
    r = _avisar(cliente, pago, moneda="USD")
    assert r.status_code == 200 and r.json()["efecto"] == "por_revisar", r.text
    assert _boletos_de(db, pago) == 0 and pago.estado == "pendiente" and pago.detalle["por_revisar"]
    # Con la moneda correcta sigue su camino.
    assert _avisar(cliente, pago, moneda="COP").json()["efecto"] == "boletos_emitidos"
    assert _boletos_de(db, pago) == 1 and not pago.detalle.get("por_revisar")


# ---- A5 ---------------------------------------------------------------------------------------------


def test_rechazado_y_despues_aprobado_se_devuelve_una_vez(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = _pendiente(cliente, db, esc, [500])
    assert _avisar(cliente, pago, "rechazado").json()["efecto"] == "reserva_sigue_activa"
    r = _avisar(cliente, pago, evento="EV-TARDE")
    assert r.json() == {
        "evento_id": "EV-TARDE",
        "duplicada": False,
        "efecto": "por_devolver",
        "estado_pago": "por_devolver",
    }
    for evento in ("EV-TARDE", "EV-OTRO", "EV-OTRO-MAS"):
        assert _avisar(cliente, pago, evento=evento).json()["duplicada"] is True
    assert _boletos_de(db, pago) == 0
    [dev] = _devoluciones(db)
    assert dev.valor == 80_000 and dev.estado == "por_aprobar"
    assert a.saldo(db, "devoluciones_por_pagar", esc.rifa.id) == -80_000
    a.libro_cuadra(db)


def test_rechazo_despues_de_aprobado_no_cambia_nada_y_avisa(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    r = _avisar(cliente, esc.pago, "rechazado")
    assert r.json()["efecto"] == "sin_cambios" and r.json()["estado_pago"] == "aprobado"
    assert _boletos_de(db, esc.pago) == 1 and _devoluciones(db) == []
    alerta = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "pago.aviso_contradictorio"))
    assert alerta.entidad_id == esc.pago.referencia
    assert db.scalar(select(func.count()).select_from(NotificacionPasarela)) == 2


def test_pago_previo_del_rifador_por_otro_valor(cliente, db):
    from tests.fabricas import crear_rifa, crear_rifador

    esc = a.escenario(cliente, db, vendidos_extra=0)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    pago = pagos.crear_pago(db, "pago_previo_rifa", 17_600_000, "pse", rifador, rifa_id=rifa.id)
    db.commit()
    assert _avisar(cliente, pago, monto=1_760_000).json()["efecto"] == "por_devolver"
    db.expire_all()
    [dev] = _devoluciones(db)
    assert dev.tipo == "pago_previo_rifador" and dev.valor == 1_760_000
    assert a.saldo(db, "devoluciones_por_pagar", rifa.id) == -1_760_000
    assert rifa.estado == "borrador"
    _pagar(cliente, esc, dev.codigo)
    a.libro_cuadra(db)
