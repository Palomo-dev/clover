"""El comprobante de un regalo se lee de verdad. Lo que no se alcanza a leer no se inventa."""

from datetime import date, time

import pytest

from app.modulos.identidad import comprobante as lector
from tests.identidad import papeles as p

HOY = date(2026, 12, 29)
NEQUI = {"medio": "nequi", "numero": "3001234567", "titular": "Laura María Restrepo Gómez"}
CUENTA = {
    "medio": "cuenta",
    "banco": "Banco Ejemplo",
    "numero": "12345678901",
    "documento": "1000004821",
    "titular": "Laura María Restrepo Gómez",
}


def _leer(renglones: list[str], foto: bool = True) -> lector.DatosComprobante:
    return lector.leer(p.pantalla(renglones) if foto else p.pdf([renglones]), HOY)


def test_un_envio_desde_la_billetera() -> None:
    d = _leer(p.billetera())
    assert (d.valor, d.dia, d.hora, d.referencia) == (100_000, HOY, time(8, 12), "M12345678")
    assert d.legible_pb >= 8_500 and not d.sin_terminar
    assert lector.llego(d, "dinero", NEQUI)
    assert not lector.llego(d, "dinero", {**NEQUI, "numero": "3109998877", "titular": "Otra Persona Cualquiera"})


@pytest.mark.parametrize("foto", [True, False])
def test_una_transferencia_no_confunde_el_valor_con_el_costo_ni_con_el_saldo(foto: bool) -> None:
    d = _leer(p.transferencia(), foto)
    assert (d.valor, d.dia, d.hora) == (100_000, date(2026, 12, 28), time(20, 12))
    assert d.referencia == "0000098765"
    assert lector.llego(d, "dinero", CUENTA)
    assert not lector.llego(d, "dinero", {**CUENTA, "numero": "12345670000", "titular": "Otra Persona Cualquiera"})


def test_por_la_llave_o_por_el_nombre_completo() -> None:
    d = _leer(["Envío exitoso", "Llave @laura.restrepo", "Valor $ 100.000", "29/12/2026", "Laura María Restrepo Gómez"])
    assert lector.llego(d, "dinero", {"medio": "llave", "llave": "@laura.restrepo", "titular": "Nadie Conocido Aquí"})
    assert lector.llego(d, "dinero", {**NEQUI, "numero": "3000000000"})


def test_dos_valores_o_dos_fechas_no_se_adivinan() -> None:
    d = _leer(["Comprobante de pago", "Valor $ 100.000", "Valor $ 90.000", "Hecho 28/12/2026", "Revisado 29/12/2026"])
    assert d.valor is None and d.dia is None


def test_una_transferencia_programada_no_es_una_entrega() -> None:
    assert _leer(p.transferencia("Transferencia programada")).sin_terminar
    assert _leer(p.transferencia("Transacción rechazada")).sin_terminar


def test_el_bono_no_confunde_hasta_cuando_sirve_con_el_dia_del_envio() -> None:
    d = _leer(
        ["Bono de regalo", "Tienda de ejemplo", "Valor del bono $ 100.000", "Enviado el 29/12/2026", "Vence 28/12/2027"]
    )
    assert d.valor == 100_000 and d.dia == HOY


def test_la_guia_de_un_envio() -> None:
    d = _leer(p.guia())
    assert d.es_guia and d.dia == HOY and d.referencia == "2200456789"
    assert lector.llego(d, "producto", {"direccion": "Calle 00 # 00-00", "ciudad": "Medellín"})
    assert not lector.llego(d, "producto", {"direccion": "Calle 00 # 00-00", "ciudad": "Barranquilla"})


def test_borrosa_se_lee_con_dificultad_o_no_se_lee() -> None:
    from app.core.errores import ErrorClover

    try:
        d = lector.leer(p.pantalla(p.billetera(), borrosa=9), HOY)
    except ErrorClover:
        return
    assert d.legible_pb < 8_500 or d.valor != 100_000
