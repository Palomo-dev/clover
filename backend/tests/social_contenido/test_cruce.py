"""Lo que dice el video contra lo que declaró el rifador."""

from dataclasses import replace
from datetime import date
from pathlib import Path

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


# ---- Otra cosa de más, otra marca, dinero --------------------------------------------------------------------------

COMBO = DeLaRifa(("iPhone 13 Pro", "iPhone 17 Pro Max"), (3_200_000, 7_000_000), 20_000, None, None, LOTERIAS)
MIXTO = DeLaRifa(("Moto Yamaha MT-03 2027", "Samsung Galaxy S24"), (32_000_000, 4_000_000), 80_000, None, None)
CON_AUDIFONOS = DeLaRifa(("iPhone 13 Pro", "Audífonos inalámbricos"), (3_200_000,), 20_000, None, None, LOTERIAS)
CON_PLATA = DeLaRifa(("iPhone 13 Pro", "Dos millones en efectivo"), (3_200_000,), 20_000, None, None, LOTERIAS)


@pytest.mark.parametrize(
    ("frase", "rifa", "que"),
    [
        ("Rifamos este Samsung Galaxy S24", RIFA, "marca"),
        ("Gánate un Xiaomi Redmi Note 13", RIFA, "marca"),
        ("El premio es un iPad", RIFA, "marca"),
        ("Rifamos esta Yamaha NMAX", MOTO, "marca"),
        ("Rifamos esta Honda", MOTO, "marca"),
        ("Te puedes ganar un iPhone 13 y un iPhone 17 Pro Max", RIFA, "modelo"),
        ("Un iPhone 13 y un iPhone 17 Pro Max", RIFA, "modelo"),
        ("Un iPhone 17 Pro Max y un iPhone 13 Pro", RIFA, "modelo"),
        ("Te llevas el iPhone 13 Pro de 128 gigas y el iPhone 17", RIFA, "modelo"),
        ("Te ganas un iPhone 13 y dos millones de pesos en efectivo", RIFA, "dinero"),
        ("Te llevas el iPhone 13 más quinientos mil pesos", RIFA, "dinero"),
        ("Gana este iPhone 13 y dinero en efectivo", RIFA, "dinero"),
        ("La boleta a cinco mil pesos", RIFA, "precio"),
        ("A cinco mil pesos la boleta", RIFA, "precio"),
        ("Boletas a 5 mil", RIFA, "precio"),
        ("3 boletas a 5 mil cada una", RIFA, "precio"),
        ("Jugamos con la de Bogotá", RIFA, "loteria"),
        ("Juega con las tres últimas cifras de la de Bogotá", RIFA, "loteria"),
        ("Jugamos el veintidós de marzo", RIFA, "fecha"),
        ("Compra ya porque jugamos el 20 de marzo", RIFA, "fecha"),
        ("Vale 5,2 millones", RIFA, "valor"),
        ("Vale cinco coma dos millones", RIFA, "valor"),
    ],
)
def test_lo_que_no_es_de_la_rifa_se_nota(frase, rifa, que) -> None:
    assert _dice(frase, rifa) == [que]


@pytest.mark.parametrize(
    ("frase", "rifa"),
    [
        # Cuánto vale
        ("Vale 3,2 millones", RIFA),
        ("Vale 3.2 millones de pesos", RIFA),
        ("Vale tres coma dos millones", RIFA),
        ("Vale tres millones doscientos mil", RIFA),
        ("Cinco boletas valen cien mil", RIFA),
        ("Tres boletas a cincuenta mil", RIFA),
        ("La boleta a veinte mil pesos", RIFA),
        ("La boleta 4500 ganó la vez pasada", RIFA),
        ("Quedan 500 boletas", RIFA),
        # La fecha en que se compra no es la del sorteo
        ("Compra hasta el 14 de marzo", RIFA),
        ("El sorteo está cerca: compra hasta el 14 de marzo", RIFA),
        ("Jugamos el 15 de marzo y vendemos hasta el 14 de marzo", RIFA),
        # La rifa sí tiene varios premios
        ("Rifamos un iPhone 13 y un iPhone 17 Pro Max", COMBO),
        ("Te ganas un iPhone 17 Pro Max y el iPhone 13", COMBO),
        ("Te llevas la Yamaha MT 03 y el Samsung Galaxy S24", MIXTO),
        ("Rifamos este iPhone 13 y unos audífonos Samsung", CON_AUDIFONOS),
        ("Te ganas un iPhone 13 y dos millones de pesos en efectivo", CON_PLATA),
        # Nombrar otra cosa no es ofrecerla
        ("Este iPhone toma mejores fotos que cualquier Samsung", RIFA),
        ("Yo tenía un Samsung y lo cambié por este iPhone 13", RIFA),
        ("Este no es un Samsung, es un iPhone 13", RIFA),
        ("La diferencia entre el iPhone 13 y el iPhone 12 es la cámara", RIFA),
        ("Este iPhone 13 trae cargador Samsung", RIFA),
        ("Este celular Apple", RIFA),
        ("Puedes pagar en efectivo o con tarjeta", RIFA),
        ("El premio no se cambia por dinero en efectivo", RIFA),
        ("Gánate este iPhone 13 y paga la boleta en efectivo", RIFA),
        ("Jugamos con la de Medellín", RIFA),
        ("Somos de Bogotá y jugamos con la de Medellín", RIFA),
        ("Entregamos en la ciudad de Bogotá", RIFA),
    ],
)
def test_lo_honesto_no_se_molesta(frase, rifa) -> None:
    assert _dice(frase, rifa) == []


def test_la_marca_tambien_puede_estar_en_la_descripcion() -> None:
    rifa = DeLaRifa(("iPhone 13 Pro",), (), None, None, None, descripciones=("Trae un reloj Samsung de regalo",))
    assert _dice("Te ganas un reloj Samsung", rifa) == [] and _dice("Te ganas un reloj Samsung") == ["marca"]


# ---- Cómo habla la gente honesta ----------------------------------------------------------------------------------


def _honestas(grupo: str) -> list[tuple[str, DeLaRifa]]:
    texto = Path(__file__).with_name("frases_honestas.txt").read_text("utf-8")
    renglones = texto.split(f"[{grupo}]")[1].split("[")[0].splitlines()
    subido = date(2027, 3, 8)
    return [(x[2:], replace(RIFA if x[0] == "i" else MOTO, subido=subido)) for x in renglones if x[1:2] == "|"]


@pytest.mark.parametrize("grupo", ["ajuste", "aparte", "nuevas", "vecinas", "vecinas_aparte", "otras"])
def test_casi_ninguna_frase_honesta_molesta(grupo) -> None:
    """Como mucho 3 de cada 100. Antes molestaban 22 de 70 y 9 de 40; las nuevas se escribieron después del arreglo."""
    frases = _honestas(grupo)
    malas = [(f, x) for f, rifa in frases if (x := _dice(f, rifa))]
    assert len(malas) <= 0.03 * len(frases), malas


def _enganosas() -> list[tuple[str, str, DeLaRifa]]:
    texto = Path(__file__).with_name("frases_enganosas.txt").read_text("utf-8")
    partes = [x.split("|") for x in texto.splitlines() if "|" in x]
    return [(frase, que, replace(RIFA if r == "i" else MOTO, subido=date(2027, 3, 8))) for r, que, frase in partes]


@pytest.mark.parametrize(("frase", "que", "rifa"), _enganosas())
def test_un_engano_sencillo_avisa(frase, que, rifa) -> None:
    """«Viene sellado» y «en nuestra página» no vuelven mención lo que se ofrece."""
    assert _dice(frase, rifa) == [que]


@pytest.mark.parametrize(
    "frase",
    [
        "Ya entregamos un Samsung la semana pasada",
        "La próxima rifa va a ser un iPhone 16",
        "En la tienda vale cinco millones",
        "El anterior ganador se llevó un Samsung",
    ],
)
def test_lo_pasado_lo_que_viene_y_el_precio_de_otro_lado_solo_se_mencionan(frase) -> None:
    assert _dice(frase) == []


@pytest.mark.parametrize(
    ("frase", "rifa", "que"),
    [
        ("El ganador se lleva treinta millones de pesos", RIFA, "dinero"),
        ("El ganador se lleva treinta millones de pesos", MOTO, "dinero"),
        ("Gánate treinta millones de pesos", MOTO, "dinero"),
        ("Te llevas el Pro Max de un tera", RIFA, "modelo"),
        ("Pro Max de un tera", RIFA, "modelo"),
        ("Rifamos este iPhone 13 Pro Max", RIFA, "modelo"),
        ("Te ganas el iPhone 13 Pro de 256 gigas", RIFA, "modelo"),
        ("Juega el 20/02/2027", RIFA, "fecha"),
        ("Sorteo 20-02-2027", RIFA, "fecha"),
        ("Jugamos el 2027-02-20", RIFA, "fecha"),
        ("Llévate un iPhone 16 por veinte mil pesos", RIFA, "modelo"),
        ("Gánate este iPhone 15 en caja sellada", RIFA, "modelo"),
        ("Participa por un iPhone 15", RIFA, "modelo"),
        ("Te ganas un iPhone 13 y una moto Honda", RIFA, "marca"),
        ("Te llevas este iPhone 13 y cinco millones de pesos", RIFA, "dinero"),
        ("Se lleva cuarenta millones de pesos", MOTO, "dinero"),
        # Hablar de lo pasado no tapa lo que ofrece hoy
        ("La semana pasada entregamos una moto y hoy rifamos este Samsung", RIFA, "marca"),
        ("Ya entregamos muchos premios y ahora te ganas un iPhone 17", RIFA, "modelo"),
        ("En la tienda es caro, pero este premio está avaluado en nueve millones", RIFA, "valor"),
    ],
)
def test_enganos_que_pasaban(frase, rifa, que) -> None:
    assert _dice(frase, rifa) == [que]


def test_lo_que_ofrece_no_lo_tapa_un_letrero() -> None:
    letrero = [(1, "iPhone 13 Pro")]
    assert _dice("Te llevas el iPhone 17", pantalla=letrero) == ["modelo"]
    assert _dice("este iPhone 16", pantalla=letrero) == []  # pudo oírse mal


@pytest.mark.parametrize(
    ("frase", "rifa"),
    [
        ("Juega el 15/03/2027", RIFA),
        ("Jugamos el 2027-03-15", RIFA),
        ("Atendemos 24/7 y jugamos con la de Medellín", RIFA),
        ("Te llevas el iPhone 13 Pro de 128 gigas", RIFA),
        ("El Pro Max es más grande que este", RIFA),
        ("No es el Pro Max, es el Pro", RIFA),
        ("Te llevas treinta y dos millones de pesos en moto", MOTO),
    ],
)
def test_lo_parecido_a_un_engano_no_molesta(frase, rifa) -> None:
    assert _dice(frase, rifa) == []


@pytest.mark.parametrize(
    ("frase", "subido", "que"),
    [
        ("Sorteamos este sábado", date(2027, 3, 8), ["fecha"]),
        ("Jugamos el sábado con la de Medellín", date(2027, 3, 8), ["fecha"]),
        ("Jugamos este lunes", date(2027, 3, 10), []),  # el lunes 15
        ("Jugamos el próximo lunes", date(2027, 3, 8), []),
        ("Jugamos este lunes", date(2027, 2, 2), ["fecha"]),  # ese lunes es el 8 de febrero
        ("Jugamos el lunes 15 de marzo", date(2027, 2, 2), []),
        ("Todos los sábados sorteamos un bono", date(2027, 3, 8), []),
        ("Jugamos pronto, atendemos el sábado", date(2027, 3, 8), []),
        ("Jugamos el lunes y el sábado entregamos", date(2027, 3, 10), []),
        ("Les cuento cuándo jugamos", date(2027, 3, 8), []),
        ("Sorteamos este sábado", None, []),
    ],
)
def test_el_dia_de_la_semana_se_cuenta_desde_que_se_subio(frase, subido, que) -> None:
    assert _dice(frase, replace(RIFA, subido=subido)) == que
