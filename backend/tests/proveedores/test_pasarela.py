"""C1: todo lo que Clover le pide a la pasarela pasa por una sola interfaz, y cuál es se elige por configuración."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.core.externos import OrdenRechazada
from app.modulos.boletos.modelos import Boleto
from app.modulos.dinero_entrega import conciliacion, ordenes
from app.modulos.dinero_entrega.modelos import Contracargo, DestinatarioDevolucion, LineaCorte
from app.modulos.pagos import pasarela
from app.modulos.pagos.modelos import Pago
from tests.dinero_entrega import ayudas as a
from tests.dinero_entrega.test_fallas_devoluciones import _boletos, _pedir

AVISOS = "/pasarela/notificaciones"


def _pagar(cliente, esc, numero: int = 500):
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [numero]}, headers=esc.laura.h)
    return cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=esc.laura.h)


def _avisar(cliente, otra, *args, **datos):
    cuerpo, cabeceras = otra.aviso(*args, **datos)
    return cliente.post(AVISOS, content=cuerpo, headers=cabeceras)


def _comprado(cliente, db, otra, esc, numero: int = 500) -> Pago:
    p = _pagar(cliente, esc, numero).json()
    r = _avisar(
        cliente, otra, f"ev-{numero}", "charge.paid", reference=p["referencia"], charge=f"ch_{p['referencia']}",
        amount_in_cents=p["monto"] * 100,
    )  # fmt: skip
    assert r.status_code == 200 and r.json()["estado_pago"] == "aprobado", r.text
    db.expire_all()
    return db.scalar(select(Pago).where(Pago.referencia == p["referencia"]))


def test_se_paga_con_la_pasarela_configurada(cliente, db, esc, otra_pasarela):
    r = _pagar(cliente, esc)
    p = r.json()
    assert r.status_code == 201 and p["url_pasarela"] == f"https://pagos.prueba.test/c/{p['referencia']}"
    cobro = otra_pasarela.cobros[0]
    assert (cobro.referencia, cobro.monto, cobro.moneda, cobro.medio) == (p["referencia"], p["monto"], "COP", "pse")
    pago = db.scalar(select(Pago).where(Pago.referencia == p["referencia"]))
    assert (pago.pasarela, pago.referencia_pasarela) == ("prueba", f"ch_{p['referencia']}")
    # La misma dirección si vuelve a mirar el pago: no se abre otro cobro.
    assert cliente.get(f"/pagos/{p['referencia']}", headers=esc.laura.h).json()["url_pasarela"] == p["url_pasarela"]
    assert len(otra_pasarela.cobros) == 1


@pytest.mark.parametrize(
    ("falla", "estado", "codigo"),
    [(TimeoutError("x"), 503, "PASARELA_NO_RESPONDE"), (OrdenRechazada("No va."), 409, "PAGO_NO_ABIERTO")],
)
def test_si_no_se_puede_abrir_el_cobro_se_intenta_de_nuevo(cliente, db, esc, otra_pasarela, falla, estado, codigo):
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [500]}, headers=esc.laura.h).json()
    otra_pasarela.falla = falla
    url = f"/reservas/{r['id']}/pagos"
    malo = cliente.post(url, json={"medio": "pse"}, headers=esc.laura.h)
    assert malo.status_code == estado and malo.json()["error"]["codigo"] == codigo
    assert db.scalar(select(Pago.estado).order_by(Pago.creado_en.desc()).limit(1)) == "rechazado"
    otra_pasarela.falla = None
    assert cliente.post(url, json={"medio": "pse"}, headers=esc.laura.h).status_code == 201


@pytest.mark.parametrize("cambio", [{"entorno": Entorno.PRODUCCION}, {"pasarela": "una-que-no-existe"}])
def test_sin_pasarela_real_no_se_cobra(cliente, db, esc, monkeypatch, cambio):
    antes = db.scalar(select(func.count()).select_from(Pago))
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [500]}, headers=esc.laura.h).json()
    for nombre, valor in cambio.items():
        monkeypatch.setattr(obtener_settings(), nombre, valor)
    assert pasarela.activas() == []
    pago = cliente.post(
        f"/reservas/{r['id']}/pagos",
        json={"medio": "pse", "ubicacion": {"latitud": 6.2442, "longitud": -75.5812, "precision_m": 20}},
        headers=esc.laura.h,
    )
    assert pago.status_code == 503 and pago.json()["error"]["codigo"] == "PASARELA_NO_CONFIGURADA", pago.text
    aviso = cliente.post(AVISOS, content=b"{}", headers={"X-Firma-Pasarela": "x"})
    assert aviso.status_code == 503 and aviso.json()["error"]["codigo"] == "PASARELA_NO_CONFIGURADA"
    assert db.scalar(select(func.count()).select_from(Pago)) == antes


def test_todos_los_avisos_entran_por_una_sola_direccion(cliente, db, esc, otra_pasarela):
    pago = _comprado(cliente, db, otra_pasarela, esc)
    assert db.scalar(select(func.count()).select_from(Boleto).where(Boleto.pago_id == pago.id)) == 1
    disputa = {"dispute": "dp_1", "reference": pago.referencia, "amount_in_cents": pago.monto * 100}
    r = _avisar(cliente, otra_pasarela, "ev-d", "dispute.opened", reason="No la reconoce", **disputa)
    assert r.json() == {
        "evento_id": "prueba:ev-d",
        "duplicada": False,
        "efecto": "contracargo_registrado",
        "estado_pago": None,
    }
    r = _avisar(cliente, otra_pasarela, "ev-d", "dispute.opened", reason="No la reconoce", **disputa)
    assert r.json()["duplicada"] is True
    db.expire_all()
    assert db.scalar(select(Contracargo.valor).where(Contracargo.referencia_contracargo == "dp_1")) == pago.monto
    # Uno que a Clover no le sirve se recibe sin hacer nada: si se rechaza, la pasarela lo repite sin parar.
    r = _avisar(cliente, otra_pasarela, "ev-x", "customer.updated")
    assert r.status_code == 200 and r.json()["efecto"] == "ignorado"
    a.libro_cuadra(db)


def test_devuelve_la_pasarela_que_cobro(cliente, db, esc, otra_pasarela, monkeypatch):
    pago = _comprado(cliente, db, otra_pasarela, esc)
    url = f"/admin/finanzas/devoluciones/{_pedir(cliente, esc, _boletos(db, pago)).json()['id']}"
    monkeypatch.setattr(obtener_settings(), "pasarela", "simulada")  # Clover cambió de pasarela después de la compra
    for quien in (esc.eq.sofia, esc.eq.daniel):
        cliente.post(f"{url}/aprobacion", headers=quien.h, json={})
    assert ordenes.enviar(db) == 1
    orden = otra_pasarela.devoluciones[0]
    assert (orden.pago_referencia, orden.pago_referencia_pasarela, orden.valor) == (
        pago.referencia,
        f"ch_{pago.referencia}",
        pago.monto,
    )
    db.expire_all()
    assert orden.referencia == db.scalar(select(DestinatarioDevolucion.referencia_pasarela))


def test_el_reporte_del_dia_lo_da_la_pasarela(cliente, db, esc, otra_pasarela):
    pago = _comprado(cliente, db, otra_pasarela, esc)
    linea = pasarela.LineaReporte("cobro", pago.referencia, "ch_1", pago.monto, reloj.ahora(), costo=2_900)
    otra_pasarela.lineas.append(linea)
    corte = conciliacion.leer_corte(db, None)
    db.commit()
    assert corte.origen == "varias"  # el escenario ya traía un pago de la simulada
    guardada = db.scalar(select(LineaCorte).where(LineaCorte.pasarela == "prueba"))
    assert (guardada.referencia_pago, guardada.monto, guardada.costo) == (pago.referencia, pago.monto, 2_900)
    assert guardada.rifa_codigo == esc.rifa.codigo


@pytest.mark.parametrize("mal", [{"tipo": "propina"}, {"monto": 0}, {"monto": 10.5}, {"moneda": "USD"}])
def test_un_reporte_que_no_se_entiende_no_se_guarda(cliente, db, esc, otra_pasarela, mal):
    bien = {"tipo": "cobro", "referencia_pago": "PG-1", "referencia_pasarela": "ch_1", "monto": 80_000}
    otra_pasarela.lineas.append(pasarela.LineaReporte(**{**bien, "ocurrido_en": reloj.ahora(), **mal}))
    antes = db.scalar(select(func.count()).select_from(LineaCorte))
    assert conciliacion.trabajo_leer_cortes(db) == 0
    otra_pasarela.lineas.clear()
    otra_pasarela.falla = TimeoutError("no contesta")
    reloj.fijar_desplazamiento(timedelta(days=1))
    assert conciliacion.trabajo_leer_cortes(db) == 0  # y si no contesta, se vuelve a pedir después
    assert db.scalar(select(func.count()).select_from(LineaCorte)) == antes
