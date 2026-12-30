"""Lo que pide el panel para la autoridad (acta y declaración) y para Finanzas (corte y partidas)."""

import csv
import io
from datetime import timedelta

from openpyxl import load_workbook

from app.core import reloj
from tests.dinero_entrega import ayudas as dinero
from tests.documentos.ayudas import EXCEL, baja, falla, leer, lista, todo_lo_disponible
from tests.fabricas import crear_rifa, ir_a
from tests.soporte_control.ayudas import eventos_bitacora


def _filas(datos: bytes) -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(datos.decode("utf-8-sig"))))


def test_acta_y_declaracion_para_la_autoridad(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=10)
    base, fiscal = f"/admin/rifas/{esc.rifa.codigo}", esc.eq.fiscal.h
    falla(cliente, f"{base}/acta-entrega.pdf", 404, "ENTREGA_NO_ENCONTRADA", fiscal)
    dinero.sortear(cliente, db, esc)
    falla(cliente, f"{base}/declaracion.pdf", 404, "ACTA_NO_REGISTRADA", fiscal)
    dinero.hasta_acta(cliente, db, esc)
    leer(textos)
    for ruta in ("acta-entrega", "declaracion"):
        baja(cliente, f"{base}/{ruta}.pdf", fiscal)
        t = leer(textos)
        assert "Laura Restrepo" in t and "•••• 4821" in t and "1000004821" not in t, ruta
        assert dinero.ACTA["serial"] in t
    assert [(e.entidad_id, e.datos["documento"]) for e in eventos_bitacora(db, "documento.descargado")] == [
        (esc.rifa.codigo, "acta_entrega"),
        (esc.rifa.codigo, "declaracion"),
    ]
    docs = lista(cliente, f"{base}/documentos", fiscal)
    todo_lo_disponible(cliente, docs, fiscal)
    assert {"derechos", "reporte_previo_autoridad", "acta_entrega", "declaracion"} <= {
        k for k, d in docs.items() if d["disponible"]
    }
    for h in (esc.rifador.h, esc.laura.h):
        falla(cliente, f"{base}/acta-entrega.pdf", 403, "SIN_PERMISO", h)
    assert cliente.get(f"{base}/declaracion.pdf").status_code == 401


def _comprobante(cliente, esc):
    ficha = cliente.get(f"/fiscalizacion/rifas/{esc.rifa.codigo}", headers=esc.eq.fiscal.h).json()
    return next(c for c in ficha["comprobantes"] if c["tipo"] == "acta_entrega")


def test_la_ficha_de_fiscalizacion_ofrece_el_acta_cuando_existe(cliente, db):
    esc = dinero.escenario(cliente, db, vendidos_extra=10)
    dinero.sortear(cliente, db, esc)
    c = _comprobante(cliente, esc)
    assert (c["disponible"], c["referencia"]) == (False, None)
    dinero.hasta_acta(cliente, db, esc)
    c = _comprobante(cliente, esc)
    assert c["disponible"] is True and c["fecha"]
    baja(cliente, c["referencia"], esc.eq.fiscal.h)


def test_corte_y_partidas(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=0)
    camila = esc.eq.camila.h
    base = f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/partidas"
    falla(cliente, "/admin/finanzas/corte.csv", 404, "CORTE_SIN_LEER", camila)
    assert _filas(baja(cliente, f"{base}.csv", camila, "text/csv")) == []
    leer(textos)
    baja(cliente, f"{base}.pdf", camila)
    t = leer(textos)
    assert "No hay registros" in t and "no se ha comparado" in t and "$ 0" not in t

    ir_a(reloj.ahora() + timedelta(days=1))
    r = cliente.post("/ensayo/pasarela/corte", headers=camila, json={"duplicados": [esc.pago.referencia]})
    assert r.status_code == 200, r.text
    fecha = r.json()["corte"]["fecha"] if isinstance(r.json().get("corte"), dict) else r.json()["fecha"]
    r = cliente.get("/admin/finanzas/corte.csv", headers=camila)
    assert r.headers["content-disposition"] == f'attachment; filename="clover-corte-pasarela-{fecha}.csv"'
    (fila,) = _filas(r.content)
    assert fila == {
        "codigo": esc.rifa.codigo,
        "nombre": esc.rifa.nombre_premio,
        "boletos": "1",
        "valor": "80000",
        "pagos": "2",
        "pasarela": "160000",
        "contracargos": "0",
        "diferencia": "80000",
        "partidas_abiertas": "1",
    }
    r = cliente.get(f"{base}.csv", headers=camila)
    hoy = reloj.hoy_bogota().isoformat()
    nombre = f"clover-partidas-{esc.rifa.codigo.lower()}-{hoy}.csv"
    assert r.headers["content-disposition"] == f'attachment; filename="{nombre}"'
    (p,) = _filas(r.content)
    assert list(p) == ["codigo", "usuario", "detalle", "valor", "estado", "nota"]
    assert (p["valor"], p["estado"]) == ("80000", "Abierta") and p[
        "usuario"
    ] == esc.laura.u.nombre_publico  # no tiene alias

    leer(textos)
    for ruta in ("/admin/finanzas/corte", base):
        baja(cliente, f"{ruta}.pdf", camila)
        t = leer(textos)
        assert "$ 80.000" in t and "Restrepo" not in t and "4821" not in t
        libro = load_workbook(io.BytesIO(baja(cliente, f"{ruta}.xlsx", camila, EXCEL)))
        assert "Acerca de" in libro.sheetnames
        acerca = str([[c.value for c in f] for f in libro["Acerca de"].iter_rows()])
        assert f"Clover · {esc.eq.camila.u.usuario_panel or esc.eq.camila.u.codigo}" in acerca
    hechos = eventos_bitacora(db, "documento.descargado")
    assert {(e.entidad_id, e.datos["documento"], e.datos["formato"]) for e in hechos} >= {
        (fecha, "corte_pasarela", "csv"),
        (fecha, "corte_pasarela", "pdf"),
        (esc.rifa.codigo, "partidas", "xlsx"),
    }


def test_quien_baja_lo_de_finanzas(cliente, db):
    esc = dinero.escenario(cliente, db, vendidos_extra=0)
    ir_a(reloj.ahora() + timedelta(days=1))
    assert cliente.post("/ensayo/pasarela/corte", headers=esc.eq.camila.h, json={}).status_code == 200
    partidas = f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/partidas.csv"
    for ruta in ("/admin/finanzas/corte.csv", partidas):
        for h in (esc.rifador.h, esc.laura.h):
            falla(cliente, ruta, 403, "SIN_PERMISO", h)
        assert cliente.get(ruta).status_code == 401
        baja(cliente, ruta, esc.eq.fiscal.h, "text/csv")
    assert cliente.get("/admin/finanzas/corte.docx", headers=esc.eq.camila.h).status_code == 422
    # La autoridad solo ve rifas radicadas; Finanzas, todas las que tienen ventas.
    otra = crear_rifa(db, esc.rifador.u, nivel="verificada", nombre="Bicicleta")
    corte = "/admin/finanzas/corte.csv"
    suyas = {f["codigo"] for f in _filas(baja(cliente, corte, esc.eq.fiscal.h, "text/csv"))}
    todas = {f["codigo"] for f in _filas(baja(cliente, corte, esc.eq.camila.h, "text/csv"))}
    assert otra.codigo in todas and otra.codigo not in suyas
    ruta = f"/admin/finanzas/conciliacion/{otra.codigo}/partidas.csv"
    falla(cliente, ruta, 404, "RIFA_NO_ENCONTRADA", esc.eq.fiscal.h)
    borrador = crear_rifa(db, esc.rifador.u, estado="en_revision", nombre="Otra moto")
    ruta = f"/admin/finanzas/conciliacion/{borrador.codigo}/partidas.csv"
    falla(cliente, ruta, 404, "RIFA_SIN_CONCILIACION", esc.eq.camila.h)


def test_reportes_de_derechos_comisiones_y_compradores(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=10)
    camila, fiscal = esc.eq.camila.h, esc.eq.fiscal.h
    for que in ("derechos", "comisiones", "compradores"):
        base = f"/admin/finanzas/{que}"
        leer(textos)
        baja(cliente, f"{base}.pdf", camila)
        assert "ensayo" not in leer(textos).lower()
        libro = load_workbook(io.BytesIO(baja(cliente, f"{base}.xlsx", camila, EXCEL)))
        assert libro.active.max_row > 1
        filas = _filas(baja(cliente, f"{base}.csv", camila, "text/csv"))
        assert filas, que
        for h in (esc.rifador.h, esc.laura.h):
            falla(cliente, f"{base}.csv", 403, "SIN_PERMISO", h)
        assert cliente.get(f"{base}.csv").status_code == 401
        falla(cliente, f"{base}.csv?desde=2026-02-02&hasta=2026-01-01", 422, "RANGO_INVALIDO", camila)
    texto = baja(cliente, "/admin/finanzas/compradores.csv", camila, "text/csv").decode("utf-8-sig")
    assert "Restrepo" not in texto and "4821" not in texto  # alias, sin apellidos ni documento
    assert cliente.get("/admin/finanzas/compradores.csv", headers=fiscal).status_code == 403
    baja(cliente, "/admin/finanzas/derechos.csv", fiscal, "text/csv")
    for segmento in ("todos", "por_liquidar", "por_girar", "girados", "devueltos"):  # las pestañas del panel
        baja(cliente, f"/admin/finanzas/derechos.pdf?segmento={segmento}", camila)
    notas = [e for e in eventos_bitacora(db, "documento.descargado") if e.entidad == "reporte_finanzas"]
    assert len(notas) == 3 * 3 + 2 + 5


def test_los_reportes_suman_lo_mismo_que_la_pantalla(cliente, db):
    esc = dinero.escenario(cliente, db, vendidos_extra=10)
    h = esc.eq.camila.h
    for que in ("derechos", "comisiones"):
        pantalla = cliente.get(f"/admin/finanzas/{que}", headers=h).json()
        filas = _filas(baja(cliente, f"/admin/finanzas/{que}.csv", h, "text/csv"))
        assert len([f for f in filas if f["codigo"].startswith("RF-")]) == pantalla["total"], que
