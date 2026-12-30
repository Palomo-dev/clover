"""Pruebas puras del filtro de contacto y pago de los mensajes (sin base de datos).

Se corren sin el arnés del proyecto:
    .venv\\Scripts\\python -m pytest tests/social_mensajes/test_filtro.py --noconftest -q -p no:cacheprovider
"""

import time
from itertools import pairwise

import pytest

from app.modulos.social_mensajes.filtro import (
    MARCADORES,
    TIPOS,
    Fragmento,
    Hallazgo,
    Resultado,
    detectar,
    enmascarar,
    filtrar,
)

TEL = MARCADORES["telefono"]
COR = MARCADORES["correo"]
PAGO = MARCADORES["enlace_pago"]
DATO = MARCADORES["dato_pago"]
CONT = MARCADORES["contacto"]

# (texto, texto filtrado esperado)
SE_OCULTAN = [
    # Teléfonos en cifras y disfrazados.
    ("escríbeme al 300 123 4567", f"escríbeme al {TEL}"),
    ("3001234567", TEL),
    ("+57 300 123 4567", TEL),
    ("0057 300 123 4567", TEL),
    ("57 3001234567", TEL),
    ("(300) 123-4567", TEL),
    ("300.123.45.67", TEL),
    ("3 0 0 1 2 3 4 5 6 7", TEL),
    ("3-0-0-1-2-3-4-5-6-7", TEL),
    ("tres cero cero uno dos tres cuatro cinco seis siete", TEL),
    ("tres uno cinco cuatro cuatro cuatro siete siete cuarenta y cinco", TEL),
    ("trescientos quince 444 77 45", TEL),
    ("3OO 123 45 67", TEL),
    ("3l5 123 4567", TEL),
    ("３００１２３４５６７", TEL),
    ("3️⃣0️⃣0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣", TEL),
    ("𝟑𝟎𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕", TEL),
    ("③⓪⓪①②③④⑤⑥⑦", TEL),
    ("300​123​4567", TEL),
    ("601 234 5678", TEL),
    ("tel 555 1234", f"tel {TEL}"),
    ("llámame al 5551234", f"llámame al {TEL}"),
    ("mi whatsapp es 555-12-34", f"mi whatsapp es {TEL}"),
    ("300 123 guion 4567", TEL),
    ("tres cero cero 123 cuatro cinco seis siete", TEL),
    ("Escríbeme: 300-123-4567.", f"Escríbeme: {TEL}."),
    ("mi nequi es 3001234567", f"mi nequi es {TEL}"),
    ("3001234567890", TEL),
    ("wa.me/573001234567", TEL),
    ("https://api.whatsapp.com/send?phone=573001234567", TEL),
    # Correos.
    ("laura.r@gmail.com", COR),
    ("laura arroba gmail punto com", COR),
    ("laura (at) gmail (dot) com", COR),
    ("laura @ gmail . com", COR),
    ("laura[at]gmail[.]com", COR),
    # Enlaces de pago.
    ("nequi punto me", PAGO),
    ("nequi . me / abc", PAGO),
    ("nequi[.]me", PAGO),
    ("nequi (punto) me", PAGO),
    ("nequi.me/ abc", PAGO),
    ("https://nequi.me/p/abc123", PAGO),
    ("págame en pse.com.co", f"págame en {PAGO}"),
    ("mpago.la/2xyz", PAGO),
    ("link.mercadopago.com.co/tienda", PAGO),
    ("checkout.wompi.co/l/abc", PAGO),
    ("checkout.bold.co/xyz", PAGO),
    ("paypal.me/laura", PAGO),
    ("buy.stripe.com/abc", PAGO),
    ("www.daviplata.com/cobro", PAGO),
    ("https://tienda.com/link-de-pago/1", PAGO),
    ("https://pagos.tienda.com/x", PAGO),
    ("nequi.me/3001234567", PAGO),
    # Enlaces de contacto.
    ("t.me/laura", CONT),
    ("chat.whatsapp.com/ABC", CONT),
    ("instagram.com/laura", CONT),
    ("https://www.tiktok.com/@laura", CONT),
    ("m.me/laura", CONT),
    ("facebook.com/laura.r", CONT),
    # Datos de pago.
    ("4111 1111 1111 1111", DATO),
    ("4111-1111-1111-1111", DATO),
    ("consígname a la cuenta de ahorros 123-456789-01", f"consígname a la cuenta de ahorros {DATO}"),
    ("La cuenta es 123456", f"La cuenta es {DATO}"),
    ("mi llave Bre-B es @laura123", f"mi llave Bre-B es {DATO}"),
    ("transfiya a @laura", f"transfiya a {DATO}"),
]

NO_SE_OCULTAN = [
    # Precios.
    "$ 3.000.000.000",
    "$ 80.000",
    "$80000",
    "$1.200.000",
    "$ 1.200.000",
    "80.000 pesos",
    "80000 COP",
    "1,2 millones",
    "2 millones",
    "30 mil",
    "el premio es 1500000",
    "2.500.000 boletos",
    # Fechas y horas.
    "El sorteo es el 15/01/2027 a las 23:00",
    "30/11/2026 10:45",
    "15-01-2027",
    "15.01.2027",
    "2027-01-15",
    "15/01",
    "9:41",
    "10:45 a. m.",
    "a las 9 y 30",
    "cuarenta y cinco minutos",
    "en 2027",
    # Boletos, cantidades y porcentajes.
    "Compré el 0427 y el 0428",
    "Van 640 de 1.000 boletos vendidos",
    "$ 80.000 · 1.000 boletos · Sorteo 15/01/2027",
    "Premio mayor 5427 serie 117",
    "el 64 %",
    "64%",
    "nevera de 400 L",
    "tengo 3 boletos y 2 rifas",
    "412 compradores",
    "moto de 250 cc",
    "5427117",
    "gana el boleto cuyas últimas tres cifras coinciden",
    "los números 0427, 0428 y 0429",
    "los números 3021, 3022, 3023 y 3024",
    "N.º 0812",
    "No. 0427",
    "número 0427",
    "boleto 0427",
    "el número ganador es 0427",
    # Códigos de Clover.
    "Res. 0000 de 2026",
    "RF-00142",
    "CLV-0427-YDZX",
    "CLV-0427-ABCD",
    "ENSAYO-CLV-0427-YDZX",
    "RP-00510",
    "SN-00071",
    "AP-00024",
    "CV-000001",
    "GR-00031",
    "US-100214",
    "PG-EEHRWQ9WAB",
    "DA-000001",
    "RAD-SIM-000123",
    # Enlaces que no se ocultan y menciones.
    "https://ensayo.clover.example/verificar/ENSAYO-CLV-0427-YDZX",
    "goclover.app/g/7KQ2M",
    "https://www.yamaha-motor.com.co/mt-03",
    "www.eltiempo.com",
    "linktr.ee/laura",
    "@laura",
    "Te escribo @laura. Nos vemos",
    "Pagué con Nequi",
    "Daviplata",
    "Pagué con nequi. Me dijeron que sí",
    "Hola.Como estás",
]


@pytest.mark.parametrize(("texto", "esperado"), SE_OCULTAN)
def test_se_oculta(texto: str, esperado: str) -> None:
    resultado = filtrar(texto)
    assert resultado.hubo_filtro
    assert resultado.texto == esperado


@pytest.mark.parametrize("texto", NO_SE_OCULTAN)
def test_no_se_oculta(texto: str) -> None:
    assert detectar(texto) == []
    resultado = filtrar(texto)
    assert resultado.texto == texto
    assert not resultado.hubo_filtro
    assert resultado.tipos == []


@pytest.mark.parametrize(("texto", "_esperado"), SE_OCULTAN)
def test_filtrar_es_idempotente(texto: str, _esperado: str) -> None:
    filtrado = filtrar(texto).texto
    assert detectar(filtrado) == []
    assert filtrar(filtrado).texto == filtrado


@pytest.mark.parametrize(
    ("texto", "tipo"),
    [
        ("3001234567", "telefono"),
        ("laura@gmail.com", "correo"),
        ("https://nequi.me/p/abc123", "enlace_pago"),
        ("4111 1111 1111 1111", "dato_pago"),
        ("t.me/laura", "contacto"),
        ("wa.me/573001234567", "telefono"),
    ],
)
def test_tipo_de_cada_hallazgo(texto: str, tipo: str) -> None:
    assert detectar(texto) == [Hallazgo(tipo, 0, len(texto))]


def test_texto_alrededor_queda_intacto() -> None:
    texto = "Si quieres más detalles, escríbeme al 300 123 4567 o a laura@gmail.com"
    resultado = filtrar(texto)
    assert resultado.texto == f"Si quieres más detalles, escríbeme al {TEL} o a {COR}"
    assert resultado.tipos == ["telefono", "correo"]


def test_enlace_de_pago_al_final() -> None:
    resultado = filtrar("Claro, te paso el enlace para pagar: https://nequi.me/p/abc123")
    assert resultado.texto == f"Claro, te paso el enlace para pagar: {PAGO}"
    assert resultado.texto.endswith("[enlace de pago oculto]")


def test_varios_hallazgos_con_fragmentos_en_su_sitio() -> None:
    texto = (
        "Hola 👋 el boleto N.º 0427 vale $ 80.000. Llámame al 3️⃣0️⃣0️⃣ 123 4567, escribe a laura arroba gmail "
        "punto com, paga en nequi.me/laura o consigna a la cuenta 12345678. Sorteo 15/01/2027 a las 23:00. "
        "También t.me/laura y 4111 1111 1111 1111."
    )
    resultado = filtrar(texto)
    assert resultado.tipos == ["telefono", "correo", "enlace_pago", "dato_pago", "contacto"]
    assert len(resultado.hallazgos) == len(resultado.fragmentos) == 6
    for fragmento in resultado.fragmentos:
        assert resultado.texto[fragmento.inicio : fragmento.fin] == fragmento.etiqueta
        assert fragmento.etiqueta == MARCADORES[fragmento.tipo]
    for anterior, siguiente in pairwise(resultado.hallazgos):
        assert anterior.fin <= siguiente.inicio
    assert "N.º 0427 vale $ 80.000" in resultado.texto
    assert "Sorteo 15/01/2027 a las 23:00" in resultado.texto
    # Reconstruir el original desde los hallazgos.
    assert texto[resultado.hallazgos[1].inicio : resultado.hallazgos[1].fin] == "laura arroba gmail punto com"
    assert texto[resultado.hallazgos[2].inicio : resultado.hallazgos[2].fin] == "nequi.me/laura"


def test_posiciones_en_el_original_con_emojis_de_tecla() -> None:
    texto = "ok 3️⃣0️⃣0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣ listo"
    (hallazgo,) = detectar(texto)
    assert texto[: hallazgo.inicio] == "ok "
    assert texto[hallazgo.fin :] == " listo"
    assert filtrar(texto).texto == f"ok {TEL} listo"


def test_solapados_se_unen_y_gana_el_mas_grave() -> None:
    texto = "paga aquí nequi.me/3001234567 gracias"
    hallazgos = detectar(texto)
    assert len(hallazgos) == 1
    assert hallazgos[0].tipo == "enlace_pago"
    assert texto[hallazgos[0].inicio : hallazgos[0].fin] == "nequi.me/3001234567"


def test_dos_telefonos_separados() -> None:
    resultado = filtrar("3001234567 y 3007654321")
    assert resultado.texto == f"{TEL} y {TEL}"
    assert resultado.tipos == ["telefono"]
    assert [f.inicio for f in resultado.fragmentos] == [0, len(TEL) + 3]


def test_texto_vacio() -> None:
    resultado = filtrar("")
    assert resultado == Resultado(original="", texto="", hallazgos=[], fragmentos=[])
    assert detectar("") == []
    assert enmascarar("") == ""
    assert not resultado.hubo_filtro


def test_texto_sin_nada() -> None:
    texto = "¡Hola! ¿Cómo vas? Ya compré mis boletos para la rifa de la moto."
    resultado = filtrar(texto)
    assert resultado.texto == texto
    assert resultado.original == texto
    assert resultado.hallazgos == [] and resultado.fragmentos == []
    assert enmascarar(texto) == texto


def test_texto_largo_es_rapido() -> None:
    base = (
        "Hola, el sorteo es el 15/01/2027 a las 23:00 y el boleto vale $ 80.000; van 640 de 1.000 vendidos. "
        "Escríbeme al 300 123 4567 o a laura arroba gmail punto com. "
    )
    texto = (base * 20)[:2000]
    assert len(texto) == 2000
    filtrar(texto)  # calienta cachés
    inicio = time.perf_counter()
    resultado = filtrar(texto)
    assert time.perf_counter() - inicio < 0.2  # holgura: el equipo corre varias suites a la vez
    assert resultado.hubo_filtro


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [
        ("3001234567", "3•• ••• ••67"),
        ("llámame al 300 123 4512", "llámame al 3•• ••• ••12"),
        ("+57 300 123 4512", "3•• ••• ••12"),
        ("3OO 123 45 67", "3•• ••• ••67"),
        ("tel 555 1234", "tel 5••••34"),
        (
            "tres uno cinco cuatro cuatro cuatro siete siete cuarenta y cinco",
            "tres uno cinco •••• •••• cuarenta y cinco",
        ),
        ("laura.r@gmail.com", "la•••@•••.com"),
        ("laura arroba gmail punto com", "la•••@•••.com"),
        ("https://nequi.me/p/abc123", "nequi.me/••••••"),
        ("nequi . me / abc", "nequi.me/••••••"),
        ("4111 1111 1111 1111", "[número de tarjeta oculto]"),
        ("cuenta de ahorros 123456789", "cuenta de ahorros [dato de pago oculto]"),
        ("mi llave es @laura123", "mi llave es [dato de pago oculto]"),
        ("t.me/laura", "t.me/••••••"),
        ("wa.me/573001234567", "wa.me/••••••"),
        ("El sorteo es el 15/01/2027", "El sorteo es el 15/01/2027"),
    ],
)
def test_enmascarar(texto: str, esperado: str) -> None:
    assert enmascarar(texto) == esperado


def test_enmascarar_nunca_deja_el_dato_completo() -> None:
    texto = "escríbeme al 300 123 4567 o a laura.r@gmail.com, paga en nequi.me/laura"
    enmascarado = enmascarar(texto)
    assert "4567" not in enmascarado.replace(" ", "")
    assert "laura.r@gmail.com" not in enmascarado
    assert "nequi.me/laura" not in enmascarado
    assert enmascarado.startswith("escríbeme al 3•• ••• ••67 o a la•••@•••.com")


def test_interfaz() -> None:
    assert TIPOS == ("telefono", "correo", "enlace_pago", "dato_pago", "contacto")
    assert set(MARCADORES) == set(TIPOS)
    resultado = filtrar("3001234567")
    assert resultado.hallazgos == [Hallazgo("telefono", 0, 10)]
    assert resultado.fragmentos == [Fragmento("telefono", 0, len(TEL), TEL)]
    assert resultado.original == "3001234567"
    with pytest.raises(AttributeError):
        resultado.texto = "otro"  # type: ignore[misc]
