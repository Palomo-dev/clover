"""Las piezas del lector, sin fotos: código de barras, zona mecánica, fechas y lugares."""

from datetime import date

import pytest

from app.modulos.identidad import barras, lugares, mecanica
from tests.identidad import fabrica as f

HOY = date(2026, 12, 28)


def test_codigo_de_barras_da_todos_los_datos() -> None:
    d = barras.interpretar(f.codigo_de_barras(f.Persona()))
    assert d is not None
    assert (d.numero, d.primer_apellido, d.segundo_apellido) == ("1017234567", "RESTREPO", "PEÑA")
    assert (d.primer_nombre, d.segundo_nombre, d.genero) == ("MARIA", "FERNANDA", "femenino")
    assert d.fecha_nacimiento == date(1994, 3, 28)


@pytest.mark.parametrize("contenido", [b"", b"hola", b"https://ejemplo.com/factura", bytes(531), b"PubDSK_1" * 60])
def test_otro_codigo_de_barras_no_es_una_cedula(contenido: bytes) -> None:
    assert barras.interpretar(contenido) is None


def test_zona_mecanica_y_sus_digitos() -> None:
    renglones = f.renglones_mecanicos(f.Persona())
    m = mecanica.interpretar(renglones, HOY)
    assert m is not None and m.completa and not m.extranjeria
    assert (m.numero, m.genero) == ("1017234567", "femenino")
    assert m.fecha_nacimiento == date(1994, 3, 28) and m.vencimiento == date(2034, 5, 9)
    # Un número cambiado a mano ya no cuadra con el dígito de control.
    malo = [renglones[0], renglones[1].replace("1017234567", "1017234568"), renglones[2]]
    m = mecanica.interpretar(malo, HOY)
    assert m is None or not m.completa


@pytest.mark.parametrize(
    ("texto", "esperada"),
    [
        ("28-MAR-1994", date(1994, 3, 28)),
        ("28 MAR 1994", date(1994, 3, 28)),
        ("O9 MAY 2O34", date(2034, 5, 9)),
        ("31-FEB-1994", None),
        ("MEDELLIN", None),
    ],
)
def test_fechas(texto: str, esperada: date | None) -> None:
    encontrada = lugares.fecha(texto)
    assert (encontrada[0] if encontrada else None) == esperada


def test_lugares_de_colombia() -> None:
    for texto, codigo in {
        "MEDELLIN (ANTIOQUIA)": "05001",
        "ENVIGADO": "05266",
        "BOGOTA D.C (CUNDINAMARCA)": "11001",
        "CALI (VALLE)": "76001",
    }.items():
        encontrado = lugares.lugar(texto)
        assert encontrado is not None and encontrado.municipio == codigo, texto
    assert lugares.lugar("XQZ WRT") is None
