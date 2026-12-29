"""Cada rifa va en la moneda de su país: lo que ve quien rifa, el equipo y quien compra, los avisos y los PDF."""

import ast
from datetime import date
from pathlib import Path

import pytest

from app.core.dinero import en_moneda, formato_pesos
from app.documentos import datos, rifadores
from app.modulos.avisos import negocio
from app.modulos.documentos import armar
from app.modulos.respaldo import servicio as respaldo
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import EstadoRifa
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador

APP = Path(__file__).parents[1] / "app"


def _mexicana(db, **k):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, **k)
    rifa.pais, rifa.moneda = "MX", "MXN"
    db.commit()
    return rifa, token


def _montos(valor) -> list[str]:
    """Los textos que dicen un monto en pesos colombianos."""
    if isinstance(valor, dict):
        return [t for v in valor.values() for t in _montos(v)]
    if isinstance(valor, list):
        return [t for v in valor for t in _montos(v)]
    return [valor] if isinstance(valor, str) and "$ " in valor else []


def test_dentro_de_una_rifa_el_dinero_sale_en_su_moneda():
    assert formato_pesos(1_500) == datos.pesos(1_500) == "$ 1.500"
    with en_moneda("MXN"):
        assert formato_pesos(1_500) == datos.pesos(1_500) == "MXN 1.500"
        assert datos.pesos(-1_500) == "− MXN 1.500" and datos.pesos(None) == "—"
        with en_moneda("PEN"):
            assert formato_pesos(20) == "PEN 20"
        assert formato_pesos(20) == "MXN 20" and formato_pesos(20, "COP") == "$ 20"
    with pytest.raises(RuntimeError), en_moneda("MXN"):
        raise RuntimeError
    assert formato_pesos(1_500) == "$ 1.500"


@pytest.mark.parametrize("estado", [EstadoRifa.APROBADA, EstadoRifa.EN_VENTA])
def test_quien_rifa_y_el_equipo_la_ven_en_su_moneda(cliente, db, estado):
    rifa, token = _mexicana(db, estado=estado)
    _, admin = crear_admin(db)
    for ruta, t in ((f"/rifador/rifas/{rifa.codigo}", token), (f"/admin/rifas/{rifa.codigo}", admin)):
        r = cliente.get(ruta, headers=cabeceras(t))
        assert r.status_code == 200, r.text
        assert "MXN " in r.text and r.json()["moneda"] == "MXN"
        assert _montos(r.json()) == []


def test_quien_compra_la_ve_en_su_moneda(cliente, db):
    rifa, _ = _mexicana(db)
    r = cliente.get(f"/rifas/{rifa.codigo}")
    assert r.json()["moneda"] == "MXN" and _montos(r.json()) == []


def test_los_avisos_y_los_premios_tambien(db):
    rifa, _ = _mexicana(db)
    assert premios.texto_suma([], rifa.moneda) == "0 premios por MXN 0"
    tope = respaldo.texto_tope(db, rifa)
    assert "MXN " in tope and "$" not in tope
    pago = type("P", (), {"monto": 1_500})()
    assert "Pagaste MXN 1.500." in negocio._texto_compra(pago, rifa, [], ["0001"])


def test_los_pdf_salen_en_la_moneda_de_la_rifa(db, monkeypatch):
    rifa, _ = _mexicana(db)
    d = armar.rifa(db, rifa)
    assert d.moneda == "MXN"
    vistos = []
    monkeypatch.setattr(rifadores, "pesos", lambda v: vistos.append(datos.pesos(v)) or vistos[-1])
    rifadores.reglamento(d, date(2026, 12, 28))
    assert vistos and all(v.startswith("MXN ") for v in vistos)
    assert datos.pesos(5) == "$ 5"


# Lo que no dice la moneda ahí mismo. Una función nueva que hable de UNA rifa no entra: lleva `@en_su_moneda`.
# - Reglas y piezas de los PDF: escriben en la moneda de la rifa que las llama.
# - Montos de Clover o de varias rifas a la vez (topes, consumo, totales, regalos, simulador): en pesos colombianos.
SIN_DECIRLA = {
    "documentos/ejemplos.py": {"reportes"},
    "documentos/personas.py": {"pintar"},
    "documentos/reportes.py": {"ver", "_filas_de_total"},
    "documentos/rifadores.py": {"extracto"},
    "modulos/asistente/calidad.py": {"consumo", "_consumo_usuario"},
    "modulos/asistente/herramientas.py": {"buscar_rifas"},
    "modulos/dinero_entrega/comun.py": {"pesos"},
    "modulos/dinero_entrega/desembolsos_automaticos.py": {"estado"},
    "modulos/documentos/de_finanzas.py": {"derechos", "comisiones", "hacer"},
    "modulos/documentos/de_garantias.py": {"reporte_respaldos", "hacer"},
    "modulos/documentos/de_rifador.py": {"extracto", "extracto_datos", "hacer"},
    "modulos/regalos/comun.py": {"que_es"},
    "modulos/regalos/entrega.py": {"_leer"},
    "modulos/regalos/servicio.py": {"_validar"},
    "modulos/respaldo/fondo.py": {"resumen"},
    "modulos/respaldo/servicio.py": {"freno"},
    "modulos/rifas/reglas.py": {"mensaje", "compra_minima_salida", "problema_compra_minima", "_pesos"},
    "modulos/rifas/servicio.py": {"_filas_pago", "texto_tope_combo", "_ayuda_precio", "regla_40_salida", "simular"},
    "modulos/social_contenido/gustos.py": {"ver"},
    "modulos/soporte_control/fiscalizacion.py": {"resumen"},
    "modulos/sorteos/servicio.py": {"_doble_aprobacion"},
}


def test_ningun_texto_de_una_rifa_se_queda_en_pesos():
    faltan: dict[str, set[str]] = {}
    for ruta in sorted(APP.rglob("*.py")):
        for f in ast.walk(ast.parse(ruta.read_text(encoding="utf-8"))):
            if not isinstance(f, ast.FunctionDef) or f.name.startswith("formato"):
                continue
            if any(getattr(d, "id", "") == "en_su_moneda" for d in f.decorator_list):
                continue
            nombres = {"formato_pesos", "_pesos"} | ({"pesos"} if "documentos" in ruta.parts else set())
            sin_moneda = [
                c
                for c in ast.walk(f)
                if isinstance(c, ast.Call) and getattr(c.func, "id", "") in nombres and len(c.args) < 2
            ]
            if sin_moneda:
                faltan.setdefault(ruta.relative_to(APP).as_posix(), set()).add(f.name)
    assert faltan == SIN_DECIRLA
