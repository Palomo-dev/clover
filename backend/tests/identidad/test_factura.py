"""La factura se lee de verdad: quién compró, por cuánto, cuándo y qué. Lo que no se lee no «coincide»."""

from datetime import date

import pytest

from app.core.errores import ErrorClover
from app.modulos.identidad import factura as lector
from app.modulos.identidad.certificados import Estado
from tests.identidad import papeles

EMPRESA = ("Motos del Valle S.A.S.", "900123456-8", True)
PERSONA = ("Laura María Restrepo Gómez", "1000004821", False)


def _estados(contenido: bytes, quien=EMPRESA, nombre="Moto Yamaha MT-03 2027", valor=32_000_000, serial=None):
    d = lector.leer(contenido, papeles.HOY)
    return {r.clave: r for r in lector.comparar(d, *quien, nombre, valor, serial)}


def test_lee_lo_que_dice_la_factura() -> None:
    d = lector.leer(papeles.factura(), papeles.HOY)
    assert (d.numero, d.fecha, d.total) == ("FE-1234", date(2026, 11, 3), 32_000_000)
    assert d.vendedor == "DISTRIBUIDORA DE EJEMPLO S.A.S." and d.vendedor_nit == "800111222"
    assert d.cufe == papeles.CUFE


def test_todo_coincide() -> None:
    r = _estados(papeles.factura(), serial="9FKRH0710T2000123")
    assert {k: x.estado for k, x in r.items()} == dict.fromkeys(
        ("comprador", "valor", "producto", "serial"), Estado.COINCIDE
    )


def test_una_persona_por_su_cedula_o_por_su_nombre() -> None:
    con_cedula = papeles.factura("LAURA M. RESTREPO", "C.C. 1.000.004.821")
    solo_nombre = papeles.factura("RESTREPO GOMEZ LAURA MARIA", "")
    assert _estados(con_cedula, PERSONA)["comprador"].estado == Estado.COINCIDE
    assert _estados(solo_nombre, PERSONA)["comprador"].estado == Estado.COINCIDE


def test_a_nombre_de_otro() -> None:
    r = _estados(papeles.factura("COMERCIALIZADORA AJENA LTDA", "NIT: 811222333-4"))["comprador"]
    assert r.estado == Estado.NO_COINCIDE and r.dice == "COMERCIALIZADORA AJENA LTDA"


def test_quien_vende_no_es_quien_compro() -> None:
    """La empresa sale en la factura, pero como vendedora: no se da por buena."""
    r = _estados(papeles.factura("CARLOS PEREZ LUNA", "C.C. 70.111.222", EMPRESA[0], "900.123.456-8"))["comprador"]
    assert r.estado != Estado.COINCIDE


def test_otro_valor_otro_premio_y_otro_serial() -> None:
    r = _estados(papeles.factura(total=30_500_000), nombre="Nevera Samsung 400 litros", serial="LB3PCK100T0000001")
    assert r["valor"].estado == Estado.NO_COINCIDE and r["valor"].dice == "$ 30.500.000"
    assert r["producto"].estado == Estado.SIN_LEER
    assert r["serial"].estado == Estado.NO_COINCIDE


def test_sin_serial_en_la_factura_no_se_inventa_nada() -> None:
    assert "serial" not in _estados(papeles.factura(serial=None), serial="9FKRH0710T2000123")


def test_no_toma_el_subtotal_ni_el_iva_por_el_total() -> None:
    d = lector.leer(papeles.factura(rotulo_total="Valor neto de la operación"), papeles.HOY)
    assert d.total is None


def test_una_foto_de_la_factura() -> None:
    r = _estados(papeles.foto(papeles.factura(), giro=1.5), serial="9FKRH0710T2000123")
    assert r["comprador"].estado == Estado.COINCIDE and r["valor"].estado == Estado.COINCIDE


@pytest.mark.parametrize(
    ("contenido", "motivo"),
    [
        (papeles.banco(), "otro_documento"),
        (papeles.pdf([["Hola"]]), "ilegible"),
        (papeles.pdf([["FACTURA"] * 20], clave="123"), "con_clave"),
        (b"%PDF-1.7 roto", "no_abre"),
    ],
)
def test_lo_que_no_es_una_factura(contenido: bytes, motivo: str) -> None:
    with pytest.raises(ErrorClover) as e:
        lector.leer(contenido, papeles.HOY)
    assert e.value.detalles["motivo"] == motivo
