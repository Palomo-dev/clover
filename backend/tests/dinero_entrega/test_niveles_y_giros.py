"""Una «Verificada por Clover» y una autorizada, lado a lado: derechos, liquidación, autoridad y riesgo. El giro de los
derechos al operador, los cortes leídos y el número de consultas de Finanzas."""

from contextlib import contextmanager

import pytest
from sqlalchemy import event

from app.core import reloj
from app.core.db import motor
from app.modulos.asistente import riesgo
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas import reglas
from app.modulos.rifas.modelos import Rifa
from scripts import muestras
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a
from tests.documentos.ayudas import baja, falla, leer
from tests.fabricas import crear_rifa, ir_a
from tests.soporte_control.ayudas import equipo_que_entra, eventos_bitacora
from tests.test_archivos import PDF, _subir


@pytest.fixture
def textos(monkeypatch):
    """Lo escrito en cada PDF (igual que en tests/documentos)."""
    from reportlab.pdfgen.textobject import PDFTextObject

    salida: list[str] = []
    original = PDFTextObject._formatText
    monkeypatch.setattr(
        PDFTextObject, "_formatText", lambda yo, t, *a, **k: (salida.append(str(t)), original(yo, t, *a, **k))[1]
    )
    return salida


@contextmanager
def consultas():
    n = [0]

    def contar(*_):
        n[0] += 1

    event.listen(motor(), "before_cursor_execute", contar)
    try:
        yield n
    finally:
        event.remove(motor(), "before_cursor_execute", contar)


def _con_pago_previo(db, rifa: Rifa) -> None:
    previo = reglas.pago_previo(catalogo.parametros(db), rifa.cantidad_boletos, rifa.precio_boleto, rifa.valor_premio)
    muestras.pago_previo(db, rifa, previo, reloj.ahora(), "000000")
    db.commit()


def _verificada(db, esc: a.Escenario, **k) -> Rifa:
    return crear_rifa(db, esc.rifador.u, nivel="verificada", nombre="Nevera Haceb", **k)


def _por_nivel(cliente, db, vendidos: int = 10) -> tuple[a.Escenario, Rifa]:
    esc = a.escenario(cliente, db, vendidos_extra=vendidos)
    _con_pago_previo(db, esc.rifa)
    return esc, _verificada(db, esc)


def _get(cliente, ruta: str, h):
    r = cliente.get(ruta, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


# ---- Derechos: solo las autorizadas -------------------------------------------------------------------------------


def test_la_cola_y_el_reporte_de_derechos_solo_traen_autorizadas(cliente, db, textos):
    esc, verificada = _por_nivel(cliente, db)
    for h in (esc.eq.camila.h, esc.eq.fiscal.h):
        r = _get(cliente, "/admin/finanzas/derechos", h)
        assert [x["rifa"]["codigo"] for x in r["items"]] == [esc.rifa.codigo] and r["total"] == 1
        assert r["resumen"]["totales"]["pagado"] == esc.rifa.derechos_pagados
        assert r["resumen"]["conteos"]["todos"] == 1
    assert verificada.codigo not in baja(cliente, "/admin/finanzas/derechos.csv", esc.eq.camila.h, "text/csv").decode()
    leer(textos)
    baja(cliente, "/admin/finanzas/derechos.pdf", esc.eq.camila.h)
    t = leer(textos)
    assert esc.rifa.codigo in t and verificada.codigo not in t
    a.libro_cuadra(db)


def test_la_autoridad_solo_ve_las_autorizadas(cliente, db):
    esc, verificada = _por_nivel(cliente, db)
    todas = str(_get(cliente, "/fiscalizacion/rifas", esc.eq.fiscal.h))
    assert esc.rifa.codigo in todas and verificada.codigo not in todas
    assert cliente.get(f"/fiscalizacion/rifas/{verificada.codigo}", headers=esc.eq.fiscal.h).status_code == 404


@pytest.mark.nivel("verificada")
def test_la_liquidacion_de_una_verificada_no_resta_ni_devuelve_derechos(cliente, db):
    eq, rifador = a.equipo(db), a.Persona(*f.crear_rifador(db))
    rifa = crear_rifa(db, rifador.u, nivel="verificada", valor_premio=16_000_000)
    laura = a.Persona(*f.crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821"))
    esc = a.Escenario(eq, rifa, rifador, laura, a.comprar(cliente, db, rifa, laura, [427]))
    otro, _ = f.crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    f.vender_masivo(db, rifa, 899, otro, excepto={427})
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    a.liquidar(cliente, esc)
    liq = _get(cliente, f"/admin/finanzas/desembolsos/{rifa.codigo}", eq.camila.h)["liquidacion"]
    assert liq["aplica_derechos"] is False
    assert (liq["derechos_pagados"], liq["derechos_causados"], liq["devolucion_derechos"]) == (0, 0, 0)
    assert a.saldo(db, "derechos_por_pagar_operador", rifa.id) == 0
    a.libro_cuadra(db)
    r = _girar(cliente, esc, 100_000)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_SIN_DERECHOS"


def test_el_riesgo_mira_el_nivel_de_cada_rifa(cliente, db):
    esc, verificada = _por_nivel(cliente, db)
    for rifa in (esc.rifa, verificada):
        textos_ = [s["texto"] for s in riesgo.senales_rifa(db, rifa)]
        assert not any("erechos" in t or "ólizas" in t for t in textos_), (rifa.codigo, textos_)
    # A la autorizada sí le cuenta que falten: a la otra, nunca.
    esc.rifa.derechos_pagados, esc.rifa.pago_previo_referencia = 0, None
    db.commit()
    assert any("erechos" in s["texto"] for s in riesgo.senales_rifa(db, esc.rifa))
    assert not any("erechos" in s["texto"] for s in riesgo.senales_rifa(db, verificada))


# ---- Giro al operador -----------------------------------------------------------------------------------------------


def _girar(cliente, esc, valor: int, quien=None, **k):
    quien = quien or esc.eq.camila
    ref = k.pop("soporte_ref", None) or _subir(cliente, quien.t, PDF, "soporte_giro").json()["referencia"]
    cuerpo = {"valor": valor, "fecha": reloj.hoy_bogota().isoformat(), "referencia": "TRF-884201", "soporte_ref": ref}
    return cliente.post(f"/admin/finanzas/derechos/{esc.rifa.codigo}/giro", headers=quien.h, json={**cuerpo, **k})


def _liquidada(cliente, db) -> tuple[a.Escenario, int]:
    esc = a.escenario(cliente, db)
    _con_pago_previo(db, esc.rifa)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    a.liquidar(cliente, esc)
    return esc, -a.saldo(db, "derechos_por_pagar_operador", esc.rifa.id)


def test_giro_de_derechos_con_dos_personas(cliente, db):
    esc, falta = _liquidada(cliente, db)
    eq, ruta = esc.eq, f"/admin/finanzas/derechos/{esc.rifa.codigo}/giro"
    _, segunda = equipo_que_entra(db, "finanzas", "Paula", "Rincón")
    assert falta > 0

    def fila():
        return _get(cliente, "/admin/finanzas/derechos", eq.fiscal.h)["items"][0]

    assert (fila()["estado"], fila()["por_girar"]) == ("por_girar", falta)
    # Quien no pide dinero no registra giros; tampoco la autoridad.
    for quien in (eq.fiscal, esc.rifador, esc.laura):
        r = cliente.post(ruta, headers=quien.h, json={"valor": falta, "fecha": "2026-12-01", "referencia": "TRF-1",
                                                      "soporte_ref": "x"})  # fmt: skip
        assert r.status_code == 403, r.text
    r = _girar(cliente, esc, falta - 1)
    assert r.status_code == 422 and r.json()["error"]["detalles"]["por_girar"] == falta
    manana = (reloj.hoy_bogota() + reloj.timedelta(days=1)).isoformat()
    assert _girar(cliente, esc, falta, fecha=manana).json()["error"]["codigo"] == "FECHA_INVALIDA"

    r = _girar(cliente, esc, falta)
    assert r.status_code == 201, r.text
    ap = r.json()
    assert fila()["estado"] == "por_girar" and fila()["giro_pedido"]["codigo"] == ap["codigo"]
    assert a.saldo(db, "derechos_por_pagar_operador", esc.rifa.id) == -falta  # pedirlo no asienta nada
    assert _girar(cliente, esc, falta).status_code == 409  # ya hay uno esperando
    aprobar = f"/admin/aprobaciones/{ap['id']}/aprobacion"
    r = cliente.post(aprobar, headers=eq.camila.h, json={})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    r = cliente.post(aprobar, headers=segunda, json={})
    assert r.status_code == 200, r.text

    x = fila()
    assert (x["estado"], x["por_girar"], x["giro"]["valor"]) == ("girados", 0, falta)
    assert x["girado_en"] == reloj.hoy_bogota().isoformat() and x["giro"]["referencia"] == "TRF-884201"
    assert _get(cliente, "/admin/finanzas/derechos?segmento=girados", eq.camila.h)["total"] == 1
    assert a.saldo(db, "derechos_por_pagar_operador", esc.rifa.id) == 0
    a.libro_cuadra(db)
    assert [e.entidad_id for e in eventos_bitacora(db, "derechos.giro_registrado")] == [esc.rifa.codigo]
    r = _girar(cliente, esc, falta)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "GIRO_YA_REGISTRADO"
    # La autoridad lo ve en la ficha y abre el soporte; quien rifa, no.
    ficha = _get(cliente, f"/fiscalizacion/rifas/{esc.rifa.codigo}", eq.fiscal.h)
    c = next(c for c in ficha["comprobantes"] if c["tipo"] == "giro_operador")
    assert c["disponible"] is True
    assert cliente.get(x["giro"]["soporte"], headers=eq.fiscal.h).status_code == 200
    assert cliente.get(x["giro"]["soporte"], headers=esc.rifador.h).status_code in (403, 404)


def test_no_se_gira_antes_de_liquidar(cliente, db):
    esc, _ = _por_nivel(cliente, db)
    r = _girar(cliente, esc, 1_000)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_SIN_LIQUIDAR"


# ---- Cortes y consultas -------------------------------------------------------------------------------------------


def test_lista_de_cortes_leidos(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    assert _get(cliente, "/admin/finanzas/cortes", esc.eq.camila.h)["total"] == 0
    ir_a(reloj.en_bogota(reloj.hoy_bogota() + reloj.timedelta(days=1), reloj.time(12)))
    hoy = reloj.hoy_bogota()
    for _ in range(2):  # leerlo dos veces no lo repite
        r = cliente.post("/admin/finanzas/cortes", headers=esc.eq.camila.h, json={"fecha": hoy.isoformat()})
        assert r.status_code == 200, r.text
    for h in (esc.eq.camila.h, esc.eq.fiscal.h):
        r = _get(cliente, "/admin/finanzas/cortes", h)
        assert r["total"] == 1 and r["items"][0]["fecha"] == hoy.isoformat()
        assert r["items"][0]["neto"] == 80_000
    despues = f"/admin/finanzas/cortes?desde={(hoy + reloj.timedelta(days=5)).isoformat()}"
    assert _get(cliente, despues, esc.eq.camila.h)["total"] == 0
    falla(cliente, "/admin/finanzas/cortes", 403, "SIN_PERMISO", esc.rifador.h)


RUTAS = (
    "/admin/finanzas/resumen",
    "/admin/pendientes",
    "/admin/finanzas/derechos",
    "/admin/finanzas/comisiones",
    "/admin/finanzas/conciliacion",
)


def test_las_consultas_no_crecen_con_las_rifas(cliente, db):
    esc, _ = _por_nivel(cliente, db)
    h = esc.eq.daniel.h

    def medir() -> dict[str, int]:
        salida = {}
        for ruta in RUTAS:
            _get(cliente, ruta, h)
            with consultas() as n:
                _get(cliente, ruta, h)
            salida[ruta] = n[0]
        return salida

    antes = medir()
    carlos, _ = f.crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    for i in range(6):
        otro, _ = f.crear_rifador(db)
        r = crear_rifa(db, otro, estado="en_venta", nivel="cinco_garantias" if i % 2 else "verificada", nombre=f"M{i}")
        if i % 2:
            _con_pago_previo(db, r)
        f.vender(db, r, [1, 2, 3], carlos)
        crear_rifa(db, otro, estado="en_revision", nombre=f"R{i}")
    despues = medir()
    print("CONSULTAS", antes)
    assert despues == antes
