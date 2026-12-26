"""Prueba del sorteo y del sello: solo existen con el módulo `transparencia`."""

import io
import json
import zipfile
from datetime import timedelta

import pytest
from sqlalchemy import select

from tests.documentos.ayudas import baja, con_transparencia, falla, leer, lista, todo_lo_disponible
from tests.fabricas import cabeceras, crear_usuario, ir_a

if not con_transparencia():
    pytest.skip("transparencia no está activo", allow_module_level=True)

from app.modulos.transparencia import adaptadores
from app.modulos.transparencia.modelos import Ancla
from tests.transparencia import ayudas as sorteo


@pytest.fixture(autouse=True)
def _adaptadores_limpios():
    adaptadores.restablecer()
    yield
    adaptadores.restablecer()


def test_prueba_del_sorteo_con_numero_al_azar(cliente, db, textos):
    e = sorteo.escena(db)
    base = f"/rifas/{e.rifa.codigo}"
    falla(cliente, f"{base}/prueba-sorteo.pdf", 404, "SORTEO_GNA_NO_ENCONTRADO")
    falla(cliente, f"{base}/acta-resultado.pdf", 404, "ACTA_SOLO_CON_LOTERIA")
    sorteo.usar_generador(sorteo.GeneradorDoble(98765432109876543210427))
    sorteo.armar(cliente, e)
    sorteo.sortear(db, e)
    db.expire_all()
    docs = lista(cliente, f"{base}/documentos")
    assert "acta_resultado" not in docs and docs["prueba_sorteo"]["disponible"]
    assert docs["lista_vendidos"]["ruta"] == f"{base}/lista-vendidos.json"
    todo_lo_disponible(cliente, docs)
    leer(textos)
    pdf = baja(cliente, f"{base}/prueba-sorteo.pdf")
    t = leer(textos)
    assert "0427" in t and "Laura" not in t and "Restrepo" not in t and "ensayo" not in t.lower()
    paquete = zipfile.ZipFile(io.BytesIO(baja(cliente, f"{base}/prueba-sorteo.zip", tipo="application/zip")))
    c = e.rifa.codigo.lower()
    assert paquete.read(f"clover-prueba-sorteo-{c}.pdf") == pdf
    vendidos = json.loads(paquete.read(f"clover-lista-vendidos-{c}.json"))
    assert "Laura" not in json.dumps(vendidos)
    assert cliente.get(f"{base}/lista-vendidos.json").content == paquete.read(f"clover-lista-vendidos-{c}.json")


def test_prueba_del_sello(cliente, db, textos):
    e = sorteo.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[2]
    ruta = f"/boletos/{b.id}/prueba-sello.pdf"
    falla(cliente, ruta, 404, "SELLO_PENDIENTE", e.h("comprador"))
    ir_a(e.boletos[0].emitido_en + timedelta(hours=1))
    sorteo.sellar_todo(db)
    db.expire_all()
    # El sellador de desarrollo no escribe en Bitcoin: no se da por sellado en el registro público.
    falla(cliente, ruta, 409, "SELLO_SIN_REGISTRO", e.h("comprador"))
    for ancla in db.scalars(select(Ancla)):
        ancla.adaptador, ancla.altura_block, ancla.id_anchor = "opentimestamps", 975_310, "ab" * 32
    db.commit()
    leer(textos)
    baja(cliente, ruta, e.h("comprador"))
    t = leer(textos)
    assert "975310" in t and "0427" in t and "OpenTimestamps" in t and "ensayo" not in t.lower()
    _, otro = crear_usuario(db)
    falla(cliente, ruta, 404, "BOLETO_NO_ENCONTRADO", cabeceras(otro))


def test_los_boletos_llevan_su_huella(cliente, db, textos):
    """Con el sello activo, el PDF con todos los boletos trae la misma huella que se sella."""
    from app.modulos.documentos import servicio
    from app.modulos.transparencia import verificador

    e = sorteo.escena(db, tipo="loteria", cerrar=False)
    huella = verificador.huella_de_boleto(db, e.boletos[0]).huella
    assert servicio._huella(db, e.boletos[0]) == huella
