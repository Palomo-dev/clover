"""El respaldo de entrega, el reporte de respaldos y cómo se eligió un regalo."""

import csv
import io

import pytest

from app.core import modulos
from tests import fabricas as f
from tests.dinero_entrega import ayudas as dinero
from tests.documentos.ayudas import EXCEL, baja, falla, leer, lista, todo_lo_disponible

pytestmark = pytest.mark.skipif(
    not {"respaldo", "regalos"} <= set(modulos.nombres_activos()), reason="sin los módulos de respaldo y regalos"
)


def test_el_respaldo_se_baja_por_su_codigo(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=0)
    codigo = esc.rifa.codigo.replace("RF-", "RC-")
    ruta = f"/respaldos/{codigo}/documento.pdf"
    falla(cliente, ruta, 404, "RESPALDO_NO_EXISTE")  # sin emitir no hay documento, ni sale en ninguna lista
    assert "respaldo" not in lista(cliente, f"/rifas/{esc.rifa.codigo}/documentos")
    f.respaldar(db, esc.rifa)
    leer(textos)
    baja(cliente, ruta)
    t = leer(textos)
    assert codigo in t and "$ 32.000.000" in t and "Activo" in t and esc.rifa.nombre_premio in t
    assert "Laura" not in t
    for url, h in (
        (f"/rifas/{esc.rifa.codigo}/documentos", {}),
        (f"/rifador/rifas/{esc.rifa.codigo}/documentos", esc.rifador.h),
        (f"/admin/rifas/{esc.rifa.codigo}/documentos", esc.eq.andrea.h),
        (f"/admin/rifas/{esc.rifa.codigo}/documentos", esc.eq.fiscal.h),
    ):
        documentos = lista(cliente, url, h)
        assert documentos["respaldo"]["ruta"] == ruta and documentos["respaldo"]["disponible"]
        todo_lo_disponible(cliente, documentos, h)
    leer(textos)
    baja(cliente, f"/rifas/{esc.rifa.codigo}/reglamento.pdf")
    assert codigo in leer(textos)


def test_reporte_de_respaldos(cliente, db):
    esc = dinero.escenario(cliente, db, vendidos_extra=0)
    f.respaldar(db, esc.rifa)
    ruta = "/admin/respaldos/reporte"
    baja(cliente, f"{ruta}.pdf", esc.eq.andrea.h)
    baja(cliente, f"{ruta}.xlsx", esc.eq.fiscal.h, EXCEL)
    texto = baja(cliente, f"{ruta}.csv", esc.eq.camila.h, "text/csv").decode("utf-8-sig")
    filas = [x for x in csv.reader(io.StringIO(texto), delimiter=";" if ";" in texto else ",") if x]
    assert any(esc.rifa.codigo in x and "32000000" in x for x in filas), texto
    assert cliente.get(f"{ruta}.pdf", headers=esc.laura.h).status_code == 403


def test_la_prueba_del_regalo(cliente, db, textos):
    from tests.regalos import ayudas as regalos

    esc = regalos.escenario(db)
    r = regalos.bien(regalos.programar(cliente, esc), 201)
    ruta = f"/regalos/{r['codigo']}/documento.pdf"
    falla(cliente, ruta, 409, "REGALO_SIN_ELEGIR")
    regalos.pasar(db, days=1)
    regalos.pasar(db, segundos=100)
    leer(textos)
    baja(cliente, ruta)
    t = leer(textos)
    p = cliente.get(f"/regalos/{r['codigo']}/prueba").json()
    assert "2 bonos de $ 100.000" in t and "6 personas" in t
    # El diseño aprobado no imprime el código en la hoja: va en el nombre del archivo.
    assert r["codigo"].lower() in cliente.get(ruta).headers["content-disposition"]
    assert all(g["alias"] in t and g["boleto"] in t for g in p["ganadores"])
    assert p["huella_lista"][:8] in t.replace(" ", "")
    assert f"regalo_{r['codigo'][-1]}" in lista(cliente, f"/rifador/rifas/{esc.rifa.codigo}/documentos", esc.rifador.h)
    assert "regalo_1" not in lista(cliente, f"/rifas/{esc.rifa.codigo}/documentos")  # un regalo no se usa para vender
