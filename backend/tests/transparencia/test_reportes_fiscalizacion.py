"""Los tres reportes que el módulo aporta a Fiscalización, por la misma ruta que los demás."""

import csv
import hashlib
import io
from datetime import timedelta

import pytest
from openpyxl import load_workbook
from sqlalchemy import select

from app.documentos import reportes
from app.modulos.soporte_control.modelos import SopExportacion
from app.modulos.transparencia import transmision
from app.modulos.transparencia.modelos import Huella, SorteoGna, TipoHuella
from tests import fabricas
from tests.fabricas import cabeceras, crear_fiscalizador
from tests.test_sorteos import _sesion_larga
from tests.transparencia import ayudas

REPORTES = ("sorteos-y-pruebas", "boletos-sellados", "transmisiones")


@pytest.fixture(autouse=True)
def _sesiones_largas(monkeypatch):
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)


def _pedir(cliente, h, reporte, formato="csv", **k):
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": reporte, "formato": formato, **k}, headers=h)
    assert r.status_code == 200, r.text
    assert r.headers["X-Huella"] == hashlib.sha256(r.content).hexdigest()
    assert f"reporte-{reporte}" in r.headers["Content-Disposition"]
    return r


def _filas(r) -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(r.content.decode("utf-8-sig")), delimiter=_separador(r)))


def _separador(r) -> str:
    return ";" if ";" in r.content.decode("utf-8-sig").splitlines()[0] else ","


def _escena_sorteada(cliente, db):
    e = ayudas.escena(db, vendidos=[7, 52, 427, 611])
    e.rifa.radicado = "RAD-SIM-PRUEBA"
    db.commit()
    ayudas.sellar_todo(db)
    db.refresh(e.rifa)
    fabricas.ir_a(e.rifa.fecha_sorteo - timedelta(hours=3))
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=98_765_432_427))
    ayudas.armar(cliente, e)
    fabricas.ir_a(e.rifa.fecha_sorteo - timedelta(minutes=5))
    transmision.vigilar(db)
    ayudas.sortear(db, e)
    r = cliente.post(f"/admin/transparencia/transmisiones/{e.rifa.codigo}/fin", headers=e.h("andrea"))
    assert r.status_code == 200, r.text
    return e


def test_los_tres_reportes_en_los_tres_formatos(cliente, db):
    e = _escena_sorteada(cliente, db)
    _, token = crear_fiscalizador(db)
    h = cabeceras(token)
    s = db.scalars(select(SorteoGna).where(SorteoGna.rifa_id == e.rifa.id)).one()

    for reporte in REPORTES:
        assert _pedir(cliente, h, reporte, "pdf").content[:4] == b"%PDF"
        xlsx = _pedir(cliente, h, reporte, "xlsx")
        assert xlsx.headers["content-type"] == reportes.TIPO["xlsx"] and load_workbook(io.BytesIO(xlsx.content))

    (f,) = _filas(_pedir(cliente, h, "sorteos-y-pruebas"))
    assert list(f) == ["codigo", "nombre", "lista", "pedido", "recibido", "ganador", "prueba", "transaccion"]
    assert f["codigo"] == e.rifa.codigo and f["ganador"].endswith("427") and f["transaccion"] == s.respuesta_ref
    assert f["prueba"] == f"PS-{e.rifa.codigo.removeprefix('RF-')}"

    filas = _filas(_pedir(cliente, h, "boletos-sellados"))
    huellas = set(db.scalars(select(Huella.huella).where(Huella.tipo == TipoHuella.BOLETO)))
    assert {x["huella"] for x in filas} == huellas and len(filas) == 4
    assert {x["estado"] for x in filas} == {"Sellado"} and all(x["bloque"] and x["lote"] for x in filas)

    (t,) = _filas(_pedir(cliente, h, "transmisiones"))
    assert t["senal"] == "Principal" and t["cortes"] == "0" and t["fin"]
    assert t["cortes_principal"] == t["cortes_alterna"] == "0" and t["grabacion"].startswith("Guardada hasta el ")

    # Cada archivo quedó registrado con quién lo pidió.
    db.expire_all()
    assert {x.reporte for x in db.scalars(select(SopExportacion))} == set(REPORTES)


def test_filtran_por_su_propia_fecha_y_por_rifa(cliente, db):
    e = _escena_sorteada(cliente, db)
    _, token = crear_fiscalizador(db)
    h = cabeceras(token)
    dia = f"{fabricas.reloj.en_zona(e.rifa.fecha_sorteo):%Y-%m-%d}"
    assert len(_filas(_pedir(cliente, h, "sorteos-y-pruebas", desde=dia, hasta=dia))) == 1
    # Las compras fueron más de un mes antes que el sorteo.
    assert _filas(_pedir(cliente, h, "boletos-sellados", desde=dia, hasta=dia)) == []
    assert _filas(_pedir(cliente, h, "sorteos-y-pruebas", q="RF-99999")) == []


def test_una_rifa_sin_operador_no_sale_en_fiscalizacion(cliente, db):
    e = ayudas.escena(db)
    e.rifa.radicado = None
    db.commit()
    _, token = crear_fiscalizador(db)
    for reporte in REPORTES:
        assert _filas(_pedir(cliente, cabeceras(token), reporte)) == []


def test_reporte_que_no_existe_dice_las_opciones(cliente, db):
    ayudas.activar()
    _, token = crear_fiscalizador(db)
    r = cliente.post(
        "/fiscalizacion/exportaciones", json={"reporte": "nada", "formato": "pdf"}, headers=cabeceras(token)
    )
    assert r.status_code == 422 and set(REPORTES) <= set(r.json()["error"]["detalles"]["opciones"])
