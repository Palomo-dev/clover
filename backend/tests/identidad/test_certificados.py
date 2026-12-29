"""Leer la certificación bancaria y el certificado de Cámara, y compararlos con lo que se escribió."""

from datetime import date, timedelta

import pytest

from app.core.errores import ErrorClover
from app.modulos.identidad import certificados as c
from app.modulos.identidad import papel
from tests.identidad import papeles as f

BANCOS = ["Banco Ejemplo", "Banco de Ejemplo Dos", "Nu"]
YO, CC, CUENTA = "Laura María Restrepo Gómez", "1000004821", "12345678901"
EMPRESA, NIT = "Motos del Valle SAS", "900123456-8"


@pytest.fixture(autouse=True)
def _sin_memoria() -> None:
    papel.olvidar()


def _banco(contenido: bytes, **cambios: object) -> dict[str, str]:
    d = c.leer_banco(contenido, BANCOS, f.HOY)
    datos = {"titular": YO, "documento": CC, "empresa": False, "banco": "Banco Ejemplo", "tipo": "ahorros"}
    return {r.clave: str(r.estado) for r in c.comparar_banco(d, **{**datos, "numero": CUENTA, **cambios})}  # type: ignore[arg-type]


def _camara(contenido: bytes, **cambios: str) -> dict[str, str]:
    d = c.leer_camara(contenido, f.HOY)
    datos = {"razon_social": EMPRESA, "nit": NIT, "representante": YO, "cedula": CC, **cambios}
    return {r.clave: str(r.estado) for r in c.comparar_camara(d, **datos)}


def _motivo(funcion, *args) -> str:  # type: ignore[no-untyped-def]
    with pytest.raises(ErrorClover) as e:
        funcion(*args)
    assert e.value.codigo == "CERTIFICADO_NO_SIRVE"
    return e.value.detalles["motivo"]


# ---- Banco ----


def test_banco_lee_los_datos_del_pdf() -> None:
    d = c.leer_banco(f.banco(), BANCOS, f.HOY)
    assert (d.banco, d.tipo, d.numero, d.ultimos4, d.expedida) == ("Banco Ejemplo", "ahorros", CUENTA, "8901", f.HOY)
    assert not d.papel.de_foto
    assert CUENTA not in repr(d) and "RESTREPO" not in repr(d)  # nada de esto puede acabar en un registro


@pytest.mark.parametrize("giro", [0, 3, 90])
def test_banco_lee_una_foto(giro: float) -> None:
    d = c.leer_banco(f.foto(f.banco(), giro), BANCOS, f.HOY)
    assert d.papel.de_foto
    assert (d.tipo, d.numero, d.expedida) == ("ahorros", CUENTA, f.HOY)
    assert set(_banco(f.foto(f.banco(), giro)).values()) == {"coincide"}


def test_banco_todo_coincide_y_cada_dato_que_no() -> None:
    assert set(_banco(f.banco()).values()) == {"coincide"}
    casos = {
        "numero": {"numero": "98765432109"},
        "tipo": {"tipo": "corriente"},
        "titular": {"titular": "Carlos Andrés Restrepo Gómez", "documento": "71000222"},
    }
    for clave, cambio in casos.items():
        r = _banco(f.banco(), **cambio)
        assert r.pop(clave) == "no_coincide", clave
        assert set(r.values()) == {"coincide"}
    assert _banco(f.banco(nombre="Banco de Ejemplo Dos"))["banco"] == "no_coincide"


def test_banco_no_inventa_lo_que_no_dice() -> None:
    r = _banco(f.banco(nombre="Financiera Nueva", numero="********8901"))
    assert r["banco"] == "sin_leer" and r["numero"] == "coincide"
    assert _banco(f.banco(numero="********8901"), numero="99999991234")["numero"] == "no_coincide"
    assert c.leer_banco(f.banco(numero="********8901"), BANCOS, f.HOY).numero is None


def test_banco_titular_sin_documento_se_compara_por_nombre() -> None:
    papel_ = f.banco(titular="RESTREPO GOMEZ LAURA MARIA", documento="CC ****4821")
    assert _banco(papel_)["titular"] == "coincide"
    assert _banco(papel_, titular="Ana Lucía Restrepo Gómez")["titular"] == "no_coincide"


def test_banco_de_una_empresa() -> None:
    de_empresa = f.banco(titular="MOTOS DEL VALLE S.A.S.", documento="NIT 900.123.456-8")
    assert _banco(de_empresa, titular=EMPRESA, documento=NIT, empresa=True)["titular"] == "coincide"
    assert _banco(f.banco(), titular=EMPRESA, documento=NIT, empresa=True)["titular"] == "no_coincide"


def test_banco_rechaza_lo_que_no_es() -> None:
    assert _motivo(c.leer_banco, f.camara(), BANCOS, f.HOY) == "otro_documento"
    cuento = f.pdf([["Hola, esta es una carta cualquiera que no habla de bancos."] * 3])
    assert _motivo(c.leer_banco, cuento, BANCOS, f.HOY) == "otro_documento"
    assert _motivo(c.leer_banco, f.pdf([[""]]), BANCOS, f.HOY) == "ilegible"
    assert _motivo(c.leer_banco, b"%PDF-1.4 roto", BANCOS, f.HOY) == "no_abre"
    assert _motivo(c.leer_banco, f.pdf([["con clave"]], clave="1234"), BANCOS, f.HOY) == "con_clave"


def test_vigencia_de_30_dias() -> None:
    assert c.leer_banco(f.banco(fecha=f.HOY - timedelta(days=30)), BANCOS, f.HOY).expedida
    # La carta solo dice la ciudad y la fecha: sin «expedida el…» no se rechaza, queda para la persona que revisa.
    assert _banco(f.banco(fecha=f.HOY - timedelta(days=31)))["expedido"] == "sin_leer"
    assert _motivo(c.leer_camara, f.camara(fecha=f.HOY - timedelta(days=31)), f.HOY) == "vencido"


@pytest.mark.parametrize(
    "texto",
    [
        "SE EXPIDE EL 5 DE DICIEMBRE DE 2026",
        "SE EXPIDE A LOS CINCO (5) DIAS DEL MES DE DICIEMBRE DE 2026",
        "SE EXPIDE A LOS 05 DIAS DEL MES DE DICIEMBRE DEL ANO 2026",
        "FECHA DE EXPEDICION: 2026-12-05",
        "EXPEDIDO: 05/12/2026",
        "EXPEDIDA DICIEMBRE 5 DE 2026",
        "EMITIDO 05-DIC-2026",
    ],
)
def test_formas_de_escribir_la_fecha(texto: str) -> None:
    assert c.expedido(papel.Papel((texto,), False), f.HOY) == date(2026, 12, 5)


# ---- Cámara de Comercio ----


def test_camara_todo_coincide() -> None:
    d = c.leer_camara(f.camara(), f.HOY)
    assert (d.razon_social, d.nit, d.expedido) == ("MOTOS DEL VALLE S.A.S", "900123456", f.HOY)
    assert set(_camara(f.camara()).values()) == {"coincide"}


def test_camara_lee_paginas_escaneadas() -> None:
    import io

    import pypdfium2 as pdfium

    doc = pdfium.PdfDocument(f.camara())
    hojas = [doc[i].render(scale=2.2).to_pil().convert("RGB") for i in range(len(doc))]
    salida = io.BytesIO()
    hojas[0].save(salida, "PDF", save_all=True, append_images=hojas[1:], resolution=158)
    assert c.leer_camara(salida.getvalue(), f.HOY).papel.de_foto
    assert set(_camara(salida.getvalue()).values()) == {"coincide"}


def test_camara_cada_dato_que_no_coincide() -> None:
    casos = {
        "nit": {"nit": "901555444-1"},
        "razon_social": {"razon_social": "Motos del Norte SAS"},
        "representante": {"cedula": "71000222"},
    }
    for clave, cambio in casos.items():
        r = _camara(f.camara(), **cambio)
        assert r.pop(clave) == "no_coincide", clave
        assert set(r.values()) == {"coincide"}


def test_camara_no_vale_el_nit_del_revisor_fiscal() -> None:
    assert _camara(f.camara(), nit="800999888-2")["nit"] == "no_coincide"


def test_camara_rechaza_lo_que_no_es() -> None:
    assert _motivo(c.leer_camara, f.banco(), f.HOY) == "otro_documento"
