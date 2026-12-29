"""C2: el banco se elige por configuración, avisa a su manera y el valor que dice se compara con el que se le pidió."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.dinero_entrega import ordenes, proveedores
from app.modulos.dinero_entrega.modelos import Desembolso, OrdenDinero
from tests.dinero_entrega import ayudas as a

AVISOS = "/dinero/avisos/banco"


@pytest.fixture
def enviado(cliente, db, por_pagar, otro_banco):
    esc, url = por_pagar
    r = cliente.post(f"{url}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 200, r.text
    assert ordenes.enviar(db) == 1
    db.expire_all()
    return db.scalar(select(Desembolso))


def _avisar(cliente, evento: str, codigo: str, **datos):
    cuerpo, cabeceras = proveedores.BANCOS["prueba"].aviso(evento, codigo, **datos)
    return cliente.post(AVISOS, content=cuerpo, headers=cabeceras)


def _estado(db) -> str:
    db.expire_all()
    return db.scalar(select(Desembolso.estado))


def _acciones(db, accion: str) -> int:
    return db.scalar(select(func.count()).select_from(EventoAuditoria).where(EventoAuditoria.accion == accion)) or 0


def test_paga_el_banco_configurado_y_avisa_a_su_manera(cliente, db, por_pagar, otro_banco, enviado):
    orden = otro_banco.ordenes[0]
    assert (orden.referencia, orden.valor) == (enviado.referencia_banco, enviado.valor)
    r = _avisar(cliente, "m-1", "00", ref=enviado.referencia_banco, valor=f"{enviado.valor}.00")
    assert r.status_code == 200 and r.json()["efecto"] == "desembolso_transferido", r.text
    assert _avisar(cliente, "m-1", "00", ref=enviado.referencia_banco, valor=enviado.valor).json()["duplicado"] is True
    assert _estado(db) == "transferido" and a.saldo(db, "banco_clover", por_pagar[0].rifa.id) == -enviado.valor
    a.libro_cuadra(db)


def test_si_el_banco_pago_otro_valor_lo_mira_una_persona(cliente, db, por_pagar, enviado):
    esc, _ = por_pagar
    ref = enviado.referencia_banco
    r = _avisar(cliente, "m-1", "00", ref=ref, valor=enviado.valor - 1)
    assert r.status_code == 200 and r.json()["efecto"] == "por_revisar", r.text
    assert _estado(db) == "en_transferencia" and a.saldo(db, "banco_clover", esc.rifa.id) == 0
    assert _acciones(db, "desembolso.valor_distinto") == 1
    fila = cliente.get("/admin/finanzas/pagos-por-revisar", headers=esc.eq.camila.h).json()
    assert fila["total"] == 1 and fila["items"][0]["referencia"] == ref
    assert fila["items"][0]["motivo"]["codigo"] == "banco_otro_valor"
    assert cliente.get("/admin/finanzas/resumen", headers=esc.eq.camila.h).json()["pagos_por_revisar"] == 1
    # El banco corrige con otro aviso.
    r = _avisar(cliente, "m-2", "00", ref=ref, valor=enviado.valor)
    assert r.json()["efecto"] == "desembolso_transferido" and _estado(db) == "transferido"
    assert cliente.get("/admin/finanzas/pagos-por-revisar", headers=esc.eq.camila.h).json()["total"] == 0
    a.libro_cuadra(db)


def test_un_aviso_sin_valor_no_da_por_hecho_el_pago(cliente, db, enviado):
    r = _avisar(cliente, "m-1", "00", ref=enviado.referencia_banco)
    assert r.status_code == 400 and r.json()["error"]["codigo"] == "AVISO_INVALIDO"
    assert _estado(db) == "en_transferencia"
    # El mismo aviso, ahora completo, sí vale. Y una devolución no necesita valor.
    r = _avisar(cliente, "m-1", "91", ref=enviado.referencia_banco, causa="Cuenta cerrada")
    assert r.json()["efecto"] == "desembolso_devuelto" and _estado(db) == "devuelto_banco"


@pytest.mark.parametrize(("dice", "queda"), [("pagada", "transferido"), ("devuelta", "devuelto_banco")])
def test_si_el_aviso_no_llega_se_le_pregunta_al_banco(cliente, db, otro_banco, enviado, dice, queda):
    ref = enviado.referencia_banco
    otro_banco.estados[ref] = proveedores.EstadoTransferencia(dice, enviado.valor, "Cuenta cerrada")
    assert ordenes.preguntar(db) == 0 and _estado(db) == "en_transferencia"  # recién enviada: se espera el aviso
    reloj.fijar_desplazamiento(reloj.desplazamiento() + timedelta(hours=2))
    otro_banco.falla = TimeoutError("no contesta")
    assert ordenes.preguntar(db) == 0 and _estado(db) == "en_transferencia"
    otro_banco.falla = None
    assert ordenes.preguntar(db) == 0  # y tampoco se le pregunta sin parar
    reloj.fijar_desplazamiento(reloj.desplazamiento() + timedelta(hours=2))
    assert ordenes.preguntar(db) == 1 and _estado(db) == queda
    assert ordenes.preguntar(db) == 0
    aviso = _avisar(cliente, "m-1", "00", ref=ref, valor=enviado.valor)  # el aviso llega tarde: ya no cambia nada
    assert aviso.json()["efecto"] == "sin_cambios" and _estado(db) == queda
    a.libro_cuadra(db)


@pytest.mark.parametrize("cambio", [{"entorno": Entorno.PRODUCCION}, {"banco": "uno-que-no-existe"}])
def test_sin_banco_real_no_se_paga(cliente, db, por_pagar, monkeypatch, cambio):
    esc, url = por_pagar
    for nombre, valor in cambio.items():
        monkeypatch.setattr(obtener_settings(), nombre, valor)
    r = cliente.post(f"{url}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "BANCO_NO_CONFIGURADO", r.text
    aviso = cliente.post(AVISOS, content=b"{}", headers={"X-Firma": "x"})
    assert aviso.status_code == 503 and aviso.json()["error"]["codigo"] == "BANCO_NO_CONFIGURADO"
    assert _estado(db) == "por_aprobar" and db.scalar(select(func.count()).select_from(OrdenDinero)) == 0
