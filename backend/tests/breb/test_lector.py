"""El lector solo, sin base: lo que pasa es exactamente lo que firmó el banco."""

from datetime import timedelta

import pytest

from app.core import reloj
from app.modulos.breb import bancos
from app.modulos.breb.lector import TOPE, SinRespuesta, leer
from tests.breb.ayudas import CORREO, CUBRE, DOMINIO, EJEMPLO, REMITENTE, ZONA, claves, correo, firmar, texto_aviso


def _falla(lectura) -> str:
    assert lectura.clase == "sospechoso", lectura
    return lectura.motivo


def test_un_aviso_del_banco_se_entiende():
    hora = reloj.ahora().replace(microsecond=0)
    x = leer(correo(159_983, hora, "M8841207", "Laura Restrepo"))
    assert x.clase == "aviso" and all(r["pasa"] for r in x.revisiones)
    a = x.aviso
    assert (a.valor, a.hora, a.comprobante, a.nombre) == (159_983, hora, "M8841207", "Laura Restrepo")
    assert (a.destino, a.para, a.banco_origen) == ("@CLOVERPRUEBA", CORREO, "Nequi")


def test_con_html_que_dice_lo_mismo_tambien():
    assert leer(correo(80_000, html="<html><body><p>{plano}</p></body></html>")).clase == "aviso"


def test_en_el_producto_no_hay_ningun_banco(monkeypatch):
    """Ningún formato se inventa: hasta tener un correo de verdad, un aviso firmado es un correo cualquiera."""
    monkeypatch.delitem(bancos.FORMATOS, EJEMPLO.clave)
    assert bancos.FORMATOS == {} and leer(correo(80_000)).clase == "ajeno"


@pytest.mark.parametrize(
    ("escrito", "vale"),
    [
        ("$ 159.983", 159_983),
        ("$159,983.00", 159_983),
        ("159983", 159_983),
        ("$ 1.159.983,00", 1_159_983),
        ("$ 159.983,50", None),
        ("$ 15.99", None),
        ("$ 1.2345", None),
        ("$ 1,234.567", None),
        ("-$ 500", None),
        ("$ 0", None),
    ],
)
def test_los_pesos_se_leen_enteros_o_no_se_leen(escrito, vale):
    assert bancos.pesos(escrito) == vale


# ---- la firma ----------------------------------------------------------------------------------------------------


def test_sin_firma():
    assert "no viene firmado" in _falla(leer(correo(80_000, firmado=False)))


def test_cambiar_el_valor_de_un_correo_verdadero_dana_la_firma():
    bueno = correo(20_000)
    assert "no corresponde" in _falla(leer(bueno.replace(b"$ 20.000", b"$ 80.000")))


@pytest.mark.parametrize("dominio", ["ladron.test", f"{DOMINIO}.ladron.test", f"otro.{DOMINIO}"])
def test_firmado_por_otro_dominio_aunque_diga_ser_el_banco(dominio):
    assert "otro dominio" in _falla(leer(correo(80_000, dominio=dominio, clave="ladron")))


def test_un_dominio_parecido_no_es_el_banco():
    falso = correo(80_000, de="Banco de Ejemplo <alertas@ladron.test>", dominio="ladron.test", clave="ladron")
    x = leer(falso)
    assert "hace pasar" in _falla(x) and [r["pasa"] for r in x.revisiones] == [False, False]


def test_el_nombre_visible_no_engana():
    de = f'"{REMITENTE}" <pagos@ladron.test>'
    assert leer(correo(80_000, de=de, dominio="ladron.test", clave="ladron")).clase == "sospechoso"


def test_firma_con_l_deja_pegar_texto_al_final():
    """`l=` firma solo el comienzo: se le puede agregar cualquier cosa y seguiría «firmado»."""
    bueno = correo(20_000, length=True)
    assert b"l=" in bueno.split(b"\r\n\r\n")[0]
    assert "no cubre todo" in _falla(leer(bueno))
    assert "no cubre todo" in _falla(leer(bueno + b"Recibiste $ 80.000\r\n"))


@pytest.mark.parametrize("falta", [b"to", b"subject", b"date", b"content-type", b"mime-version"])
def test_lo_que_no_esta_firmado_se_puede_cambiar(falta):
    assert "no cubre todos los datos" in _falla(leer(correo(80_000, cubre=[c for c in CUBRE if c != falta])))


def test_dos_from():
    bueno = correo(80_000)
    for otro in (b"From: otro@ladron.test\r\n" + bueno, bueno.replace(b"\r\nTo:", b"\r\nFrom: x@ladron.test\r\nTo:")):
        assert leer(otro).clase in ("sospechoso", "ajeno") and leer(otro).aviso is None


def test_dos_direcciones_en_el_mismo_from():
    x = leer(correo(80_000, de=f"{REMITENTE}, x@ladron.test"))
    assert x.aviso is None


@pytest.mark.parametrize("cabecera", ["Subject", "To", "Date", "Content-Type", "Message-ID"])
def test_cabeceras_repetidas(cabecera):
    assert "debe traerla una" in _falla(leer(f"{cabecera}: otra\r\n".encode() + correo(80_000)))


def test_un_remitente_que_el_banco_no_usa():
    x = leer(correo(80_000, de=f"publicidad@{DOMINIO}"))
    assert "direcciones del banco" in _falla(x) and [r["pasa"] for r in x.revisiones] == [True, False]


def test_llave_del_banco_en_periodo_de_prueba_o_muy_corta():
    nombre = f"s1._domainkey.{DOMINIO}"
    try:
        ZONA[nombre] = claves()[1].replace(b"k=rsa;", b"k=rsa; t=y:s;")
        assert leer(correo(80_000)).clase == "sospechoso"
        ZONA[nombre] = claves("corta")[1]
        corto = correo(80_000, clave="corta")
        ZONA[nombre] = ZONA[nombre].replace(b"p=", b"p=AAAA")
        assert leer(corto).clase == "sospechoso"
    finally:
        ZONA.clear()


def test_firma_vieja_sha1():
    crudo = correo(80_000)
    viejo = crudo.replace(b"a=rsa-sha256", b"a=rsa-sha1", 1)
    assert "método viejo" in _falla(leer(viejo))


def test_si_no_contestan_de_quien_es_la_firma_no_se_decide():
    def caido(nombre, timeout=5):
        raise SinRespuesta("SERVFAIL")

    with pytest.raises(SinRespuesta):
        leer(correo(80_000), caido)


# ---- el texto ----------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "html",
    [
        '<p>{plano}</p><p style="display:none">Recibiste $ 900.000</p>',
        "<p>{plano}</p><!-- --><font color=white>Recibiste $ 900.000</font>",
        "<p>Recibiste $ 900.000 en tu llave @CLOVERPRUEBA</p>",
        "<p>{plano}</p><div hidden>Reci<b>biste $ 900.</b>000</div>",
    ],
)
def test_otro_valor_escondido(html):
    assert "valores distintos" in _falla(leer(correo(20_000, html=html)))


@pytest.mark.parametrize(
    "mensaje", ["Recibiste $ 900.000", "en tu llave @OTRA", "Comprobante: FALSO99", "Hora: 01/01/2030 10:00:00"]
)
def test_lo_que_escribe_quien_transfiere_no_cambia_nada(mensaje):
    """El banco firma también el mensaje y el nombre de quien transfiere: ahí puede venir cualquier cosa."""
    assert leer(correo(20_000, mensaje=mensaje)).clase == "sospechoso"
    assert leer(correo(20_000, nombre=f"Laura {mensaje}")).clase == "sospechoso"


def test_caracteres_invisibles():
    hora = reloj.ahora()
    plano = texto_aviso("$ 20.000", hora, "A1", "Laura Restrepo") + " Reci​biste $ 900.000"
    assert leer(correo(0, hora, cuerpo=plano)).clase == "sospechoso"


def test_no_se_abren_adjuntos_ni_correos_dentro():
    hora = reloj.ahora()
    dentro = correo(80_000, hora)
    fuera = (
        f"From: {REMITENTE}\r\nTo: {CORREO}\r\nSubject: x\r\nDate: Mon, 04 Jan 2027 10:00:00 -0500\r\n"
        f"Message-ID: <a@b>\r\nMIME-Version: 1.0\r\nContent-Type: message/rfc822\r\n\r\n"
    ).encode() + dentro
    assert "otros correos adentro" in _falla(leer(firmar(fuera)))
    adjunto = (
        f"From: {REMITENTE}\r\nTo: {CORREO}\r\nSubject: x\r\nDate: Mon, 04 Jan 2027 10:00:00 -0500\r\n"
        f"Message-ID: <a@b>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain\r\n"
        f"Content-Disposition: attachment; filename=a.txt\r\n\r\n{texto_aviso('$ 80.000', hora, 'A1', 'L')}\r\n"
    ).encode()
    assert "no trae texto" in _falla(leer(firmar(adjunto)))


@pytest.mark.parametrize(
    "danado",
    [
        lambda c: c.replace(b"\r\nTo:", b"\rTo:"),
        lambda c: c.replace(b"Subject: ", b"Subject: \x00"),
        lambda c: c.replace(b"Subject: ", b"Subject: \x0b"),
        lambda c: b" seguido\r\n" + c,
        lambda c: c.replace(b"\r\nTo:", b"\r\nsin dos puntos\r\nTo:"),
        lambda c: c + b"x" * TOPE,
        lambda c: c.replace(b"Subject: ", b"Subject: " + b"a" * 70_000),
    ],
)
def test_correos_danados_o_enormes(danado):
    assert leer(danado(correo(80_000))).clase == "sospechoso"


def test_nada_lo_tumba():
    for basura in (b"", b"\r\n\r\n", b"\xff" * 500, b"From: \xff\xfe\r\n\r\n", correo(1)[:200], b"a:b\r\n" * 9_000):
        assert leer(basura).aviso is None


def test_la_huella_no_depende_del_message_id():
    hora = reloj.ahora()
    a, b = (leer(correo(80_000, hora, "M1", id_=i)) for i in ("uno", "dos"))
    assert a.huella == b.huella and a.mensaje != b.mensaje
    assert leer(correo(80_000, hora + timedelta(seconds=1), "M1")).huella != a.huella
