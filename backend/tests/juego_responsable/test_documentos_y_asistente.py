"""La constancia, el informe sin nombres y lo que el Asistente hace con «Tu control»."""

import io
from datetime import timedelta

from openpyxl import load_workbook

from app.core import reloj
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona
from tests.juego_responsable.ayudas import CONTROL, activar, bien, error, limite, mundo, reservar
from tests.test_documentos import textos  # noqa: F401 (es un fixture)


def _texto(r, hojas: list[str]) -> str:
    """Lo que se escribió en ese PDF. Deja la lista vacía para el siguiente."""
    assert r.status_code == 200 and r.content.startswith(b"%PDF"), r.text
    escrito = " ".join(" ".join(hojas).replace("\u00a0", " ").split())
    hojas.clear()
    return escrito


def test_la_constancia_es_solo_de_la_persona(cliente, db, textos):  # noqa: F811
    m = mundo(db)
    url = f"{CONTROL}/constancia.pdf"
    error(cliente.get(url, headers=m.laura.h), 404, "AUTOEXCLUSION_NO_ENCONTRADA")
    codigo = activar(cliente, m.laura)["autoexclusion"]["codigo"]
    r = cliente.get(url, headers=m.laura.h)
    t = _texto(r, textos)
    assert codigo in t and "Laura Restrepo" in t and "6 meses" in t and "Línea 106" in t
    assert m.laura.u.numero_documento not in t and m.laura.u.numero_documento[-4:] in t
    otra = Persona(*f.crear_usuario(db))
    error(cliente.get(url, headers=otra.h), 404, "AUTOEXCLUSION_NO_ENCONTRADA")
    panel = f"/admin/juego/autoexclusiones/{codigo}/constancia.pdf"
    assert cliente.get(panel, headers=otra.h).status_code == 403
    v = Persona(*f.crear_usuario(db, ("cumplimiento",), "Valentina", "Ortiz"))
    assert codigo in _texto(cliente.get(panel, headers=v.h), textos)


def test_el_informe_lleva_totales_y_ningun_nombre(cliente, db, textos):  # noqa: F811
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 100_000))
    error(reservar(cliente, m.rifa, m.laura, [1, 2]), 409, "LIMITE_DE_GASTO")
    codigo = activar(cliente, m.laura)["autoexclusion"]["codigo"]
    v = Persona(*f.crear_usuario(db, ("cumplimiento",), "Valentina", "Ortiz"))
    hoy = reloj.hoy_bogota()
    q = f"?desde={hoy:%Y-%m-01}&hasta={hoy}"
    csv = cliente.get(f"/admin/juego/informe.csv{q}", headers=v.h)
    assert csv.status_code == 200, csv.text
    pdf = _texto(cliente.get(f"/admin/juego/informe.pdf{q}", headers=v.h), textos)
    for texto in (csv.text, pdf):
        assert "Laura" not in texto and codigo not in texto and m.laura.u.codigo not in texto
    xlsx = cliente.get(f"/admin/juego/informe.xlsx{q}", headers=v.h)
    assert load_workbook(io.BytesIO(xlsx.content)).sheetnames
    fila = csv.text.strip().splitlines()[-1]
    assert f"{hoy:%m/%Y}" in fila and "160000" in fila
    error(
        cliente.get(f"/admin/juego/informe.csv?desde={hoy}&hasta={hoy - timedelta(days=3)}", headers=v.h),
        422,
        "FECHAS_INVALIDAS",
    )


def test_el_asistente_no_muestra_rifas_ni_reserva_en_pausa(cliente, db):
    from app.modulos.asistente.herramientas import HerramientasComprador, Recolector

    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 100_000))
    h = HerramientasComprador(db, m.laura.u, None, Recolector())
    pide = {"codigo": m.rifa.codigo, "numeros": [1, 2], "al_azar": 0}
    r = h.proponer_reserva(pide)
    assert r["codigo"] == "LIMITE_DE_GASTO" and "1" in r["error"]
    bien(cliente.post(f"{CONTROL}/pausa", headers=m.laura.h, json={"horas": 24}))
    db.expire_all()
    vacio = {"texto": None, "categorias": None, "precio_min": None, "precio_max": None}
    assert h.buscar_rifas(vacio)["pausado"] is True
    assert h.proponer_reserva({**pide, "numeros": [1]})["codigo"] == "CUENTA_EN_PAUSA"
