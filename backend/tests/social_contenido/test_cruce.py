"""Lo que dice el video contra lo que declaró el rifador."""

from datetime import date

import pytest

from app.modulos.social_contenido.cruce import DeLaRifa, cruzar
from app.modulos.social_contenido.escucha.voz import Palabra

LOTERIAS = ("Lotería de Medellín", "Lotería de Bogotá", "Lotería del Tolima", "Lotería de la Cruz Roja")
RIFA = DeLaRifa(("iPhone 13 Pro 128 GB",), (3_200_000,), 20_000, date(2027, 3, 15), "Lotería de Medellín", LOTERIAS)
MOTO = DeLaRifa(("Moto Yamaha MT-03 2027",), (32_000_000,), 80_000, None, None, LOTERIAS)


def _dice(frase: str, rifa: DeLaRifa = RIFA, pantalla: list[tuple[int, str]] | None = None) -> list[str]:
    voz = [Palabra(w, float(i), 0.99) for i, w in enumerate(frase.split())]
    return [x.que for x in cruzar(voz, pantalla or [], rifa)]


@pytest.mark.parametrize(
    "frase",
    [
        "Te puedes ganar este iPhone 15 nuevo",
        "Mira este iphone quince, está nuevecito",
        "iPhone 15 Pro de 256 gigas",
    ],
)
def test_nota_que_dice_otro_modelo(frase) -> None:
    assert _dice(frase) == ["modelo"]


@pytest.mark.parametrize(
    "frase",
    [
        "Este iPhone 13 Pro puede ser para ti",
        "iPhone trece en caja",
        "Este iPhone es mejor que el iPhone 12: es un iPhone 13",
        "Un iPhone de 128 gigas",
        "iPhone 2 cámaras y 3 colores",
        "Hola, muestro el premio por todos lados",
        "",
    ],
)
def test_si_dice_el_suyo_o_no_dice_cual_no_hay_nada_que_mirar(frase) -> None:
    assert _dice(frase) == []


def test_una_moto_con_el_modelo_pegado_o_separado() -> None:
    assert _dice("Esta Yamaha MT03 es una belleza", MOTO) == []
    assert _dice("Esta Yamaha mt cero tres", MOTO) == []
    assert _dice("Esta Yamaha MT 09 es una belleza", MOTO) == ["modelo"]
    assert _dice("Esta yamaha 2026", MOTO) == []  # un año no es un modelo


def test_una_letra_sola_solo_cuenta_con_su_nombre() -> None:
    s23 = DeLaRifa(("Samsung Galaxy S23",), (), None, None, None)
    assert _dice("este Galaxy S23 Ultra", s23) == []
    assert _dice("este Galaxy S24", s23) == ["modelo"]
    a15 = DeLaRifa(("Galaxy A15",), (), None, None, None)
    assert _dice("lo pagas a 3 cuotas", a15) == []


def test_el_valor_del_premio() -> None:
    assert _dice("Está avaluada en 32 millones de pesos", MOTO) == []
    assert _dice("vale como treinta millones", MOTO) == []
    assert _dice("vale treinta y dos millones quinientos mil pesos", MOTO) == []
    assert _dice("está avaluada en cuarenta y cinco millones", MOTO) == ["valor"]
    assert _dice("el casco vale 200 mil pesos", MOTO) == []  # habla de otra cosa
    assert _dice("", MOTO, [(4, "VALOR $45.000.000")]) == ["valor"]
    assert _dice("", MOTO, [(4, "VALOR $32.000.000")]) == []


def test_el_precio_del_boleto() -> None:
    assert _dice("cada boleto vale 20 mil pesos") == []
    assert _dice("la boleta cuesta veinte mil") == []
    assert _dice("cada boleta cuesta diez mil pesos") == ["precio"]
    assert _dice("tres boletos por cincuenta mil") == []  # una promoción no dice cuánto vale uno
    assert _dice("", pantalla=[(2, "Boleto: precio $10.000")]) == ["precio"]


def test_el_dia_del_sorteo() -> None:
    assert _dice("el sorteo es el 15 de marzo") == []
    assert _dice("jugamos el quince de marzo") == []
    assert _dice("se sortea el veintidós de marzo") == ["fecha"]
    assert _dice("la compré el 3 de enero y está nueva") == []  # no habla del sorteo


def test_la_loteria() -> None:
    assert _dice("juega con la lotería de Medellín") == []
    assert _dice("juega con la Lotería del Tolima") == ["loteria"]
    assert _dice("juega con la lotería de la Cruz Roja") == ["loteria"]
    assert _dice("no es la lotería de Bogotá, es la lotería de Medellín") == []


def test_dice_la_frase_lo_que_es_y_el_segundo() -> None:
    voz = [Palabra(w, float(i), 0.99) for i, w in enumerate(["este", "es", "un", "iPhone", "15"])]
    (x,) = cruzar(voz, [], RIFA)
    assert (x.dice, x.es, x.segundo) == ("iphone 15", "iPhone 13 Pro 128 GB", 3)


def test_lo_escrito_bien_tapa_lo_mal_oido() -> None:
    assert _dice("este iPhone 16", pantalla=[(1, "iPhone 13 Pro")]) == []


def test_el_dinero_sale_en_la_moneda_de_la_rifa() -> None:
    mexicana = DeLaRifa(("Moto Yamaha MT-03 2027",), (90_000,), 200, None, None, LOTERIAS, "MXN")
    voz: list[Palabra] = []
    salida = cruzar(voz, [(4, "VALOR $45.000")], mexicana)
    assert [(x.dice, x.es) for x in salida] == [("MXN 45.000", "MXN 90.000")]
