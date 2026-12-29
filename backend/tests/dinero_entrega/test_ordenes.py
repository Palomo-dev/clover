"""A8 (revisión de dinero, 2026-12): una orden de dinero se guarda ANTES de salir, con su referencia. Si algo se corta,
se repite con la misma, así que el banco o la pasarela paga una sola vez."""

import contextlib
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app import trabajos
from app.core import reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.dinero_entrega import proveedores
from app.modulos.dinero_entrega.modelos import Desembolso, DestinatarioDevolucion
from app.modulos.pagos.pasarela import PasarelaSimulada
from tests.dinero_entrega import ayudas as a
from tests.dinero_entrega.test_fallas_devoluciones import _pedir


class Corte(BaseException):
    """El proceso se muere: nadie alcanza a guardar nada."""


class Proveedor:
    """El banco o la pasarela: con una referencia que ya conoce, no vuelve a pagar."""

    def __init__(self) -> None:
        self.pagos: dict[str, int] = {}
        self.llamadas: list[str] = []
        self.falla: BaseException | None = None  # después de pagar
        self.caido = False  # antes de pagar

    def recibir(self, orden) -> str:
        self.llamadas.append(orden.referencia)
        if self.caido:
            raise TimeoutError("sin respuesta")
        self.pagos.setdefault(orden.referencia, orden.valor)
        if self.falla is not None:
            falla, self.falla = self.falla, None
            raise falla
        return f"EXT-{orden.referencia}"


@pytest.fixture
def proveedor(monkeypatch):
    p = Proveedor()
    monkeypatch.setattr(proveedores.BancoSimulado, "transferir", lambda _, orden: p.recibir(orden))
    monkeypatch.setattr(PasarelaSimulada, "devolver", lambda _, orden: p.recibir(orden))
    yield p
    reloj.fijar_desplazamiento(timedelta(0))


def _turno() -> None:
    """Lo que hace el servidor solo, un buen rato después de la última vez."""
    reloj.fijar_desplazamiento(reloj.desplazamiento() + timedelta(hours=2))
    with contextlib.suppress(Corte):
        trabajos.ejecutar_carril("dinero")


def _aprobar(cliente, url: str, *quienes) -> None:
    for quien in quienes:
        try:
            r = cliente.post(url, headers=quien.h, json={"revisado": True} if "desembolsos" in url else {})
            assert r.status_code == 200, r.text
        except (Corte, TimeoutError):
            pass


def _devolucion(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = a.comprar(cliente, db, esc.rifa, esc.laura, [700])
    from tests.dinero_entrega.test_fallas_devoluciones import _boletos

    codigo = _pedir(cliente, esc, _boletos(db, pago)).json()["id"]
    return esc, codigo, f"/admin/finanzas/devoluciones/{codigo}"


def _desembolso(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    a.liquidar(cliente, esc)
    url = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}"
    assert cliente.post(f"{url}/solicitud", headers=esc.eq.camila.h).status_code == 200
    return esc, url


def _aviso_devolucion(cliente, db, codigo: str, resultado: str) -> str:
    from app.modulos.dinero_entrega import avisos

    db.expire_all()
    ref = db.scalar(select(DestinatarioDevolucion.referencia_pasarela))
    datos = {"tipo": "devolucion", "referencia": ref, "resultado": resultado}
    return avisos.procesar(db, "pasarela", *proveedores.aviso_firmado(datos))["efecto"]


@pytest.mark.parametrize("como", [Corte, TimeoutError])
def test_se_corta_justo_despues_de_devolver(cliente, db, proveedor, como):
    esc, codigo, url = _devolucion(cliente, db)
    proveedor.falla = como()
    _aprobar(cliente, f"{url}/aprobacion", esc.eq.sofia, esc.eq.daniel)
    _turno()
    estado = cliente.get(url, headers=esc.eq.camila.h).json()["estado"]
    if estado not in ("en_pago", "devuelta"):  # sin la orden guardada, la persona vuelve a aprobar
        _aprobar(cliente, f"{url}/aprobacion", esc.eq.daniel)
    _turno()
    _turno()
    assert len(proveedor.pagos) == 1 and len(proveedor.llamadas) == 2
    assert _aviso_devolucion(cliente, db, codigo, "hecha") == "devolucion_pagada"
    a.libro_cuadra(db)


@pytest.mark.parametrize("como", [Corte, TimeoutError])
def test_se_corta_justo_despues_de_transferir(cliente, db, proveedor, como):
    esc, url = _desembolso(cliente, db)
    proveedor.falla = como()
    _aprobar(cliente, f"{url}/aprobacion", esc.eq.sofia)
    _turno()
    # El banco ya pagó y avisa, aunque aquí no quedó anotada su respuesta.
    d = cliente.get(url, headers=esc.eq.camila.h).json()
    assert d["referencia_banco"] in proveedor.pagos
    assert a.aviso_banco(cliente, d["movimiento"], esc.eq.camila).json()["efecto"] == "desembolso_transferido"
    _turno()
    assert len(proveedor.pagos) == 1 and len(proveedor.llamadas) == 1  # ya se sabe que pagó: no se repite
    a.libro_cuadra(db)


def test_la_referencia_solo_cambia_si_el_proveedor_confirmo_que_fallo(cliente, db, proveedor):
    esc, codigo, url = _devolucion(cliente, db)
    _aprobar(cliente, f"{url}/aprobacion", esc.eq.sofia, esc.eq.daniel)
    _turno()
    _turno()
    assert len(proveedor.llamadas) == 1
    assert _aviso_devolucion(cliente, db, codigo, "fallida") == "devolucion_fallida"
    r = cliente.post(f"{url}/reintento", headers=esc.eq.camila.h)
    assert r.status_code == 200, r.text
    _turno()
    primera, segunda = proveedor.llamadas
    assert primera != segunda and primera.rsplit("-", 1)[0] == segunda.rsplit("-", 1)[0]
    assert [segunda.rsplit("-", 1)[1], primera.rsplit("-", 1)[1]] == ["2", "1"]


def test_proveedor_caido_se_insiste_con_la_misma_y_se_avisa(cliente, db, proveedor):
    from app.modulos.dinero_entrega import ordenes

    esc, url = _desembolso(cliente, db)
    proveedor.caido = True
    _aprobar(cliente, f"{url}/aprobacion", esc.eq.sofia)
    ordenes.enviar(db)
    ordenes.enviar(db)  # enseguida no insiste
    assert len(proveedor.llamadas) == 1
    for _ in range(5):
        _turno()
    assert len(proveedor.llamadas) == 6 and len(set(proveedor.llamadas)) == 1 and proveedor.pagos == {}
    db.expire_all()
    assert db.scalar(select(Desembolso.estado)) == "en_transferencia"
    accion = EventoAuditoria.accion == "orden_dinero.sin_salir"
    assert db.scalar(select(func.count()).select_from(EventoAuditoria).where(accion)) == 1
    assert ordenes.sin_salir(db) == 1
    proveedor.caido = False
    _turno()
    assert len(proveedor.pagos) == 1 and ordenes.sin_salir(db) == 0


def test_el_banco_la_rechaza_de_una(cliente, db, monkeypatch):
    from app.modulos.dinero_entrega import ordenes

    esc, url = _desembolso(cliente, db)

    def rechazar(_, orden):
        raise proveedores.OrdenRechazada("La cuenta está cerrada.")

    monkeypatch.setattr(proveedores.BancoSimulado, "transferir", rechazar)
    _aprobar(cliente, f"{url}/aprobacion", esc.eq.sofia)
    assert ordenes.enviar(db) == 1
    d = cliente.get(url, headers=esc.eq.camila.h).json()
    assert d["estado"] == "devuelto_banco" and d["devuelto_motivo"] == "La cuenta está cerrada."
    assert ordenes.enviar(db) == 0


def test_sin_proveedor_real_no_se_aprueba_nada(cliente, db, monkeypatch):
    esc, url = _desembolso(cliente, db)
    monkeypatch.setattr("app.modulos.dinero_entrega.desembolsos.banco", proveedores.BancoNoConfigurado)
    r = cliente.post(f"{url}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "BANCO_NO_CONFIGURADO"
    db.expire_all()
    assert db.scalar(select(Desembolso.estado)) == "por_aprobar"
