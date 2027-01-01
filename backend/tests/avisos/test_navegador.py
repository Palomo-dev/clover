"""Notificaciones de las webs: el cifrado es el de la norma, solo se escribe a servicios de navegador conocidos y cada
web recibe lo suyo."""

import hashlib
import json
from base64 import urlsafe_b64decode, urlsafe_b64encode

import pytest
from Cryptodome.Hash import SHA256
from Cryptodome.PublicKey import ECC
from Cryptodome.Signature import DSS
from pydantic import SecretStr
from sqlalchemy import select

from app.modulos.acceso.modelos import DispositivoPush
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.avisos import canales, envios, navegador, servicio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import AvisoEnvio
from app.modulos.avisos.proveedores import ConfigCelular
from tests.avisos.ayudas import a_las
from tests.fabricas import cabeceras, crear_usuario

# El ejemplo del apéndice A de RFC 8291.
NAVEGADOR = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"
SECRETO = "BTBZMqHH6r4Tts7J_aSIgg"
CIFRADO = (
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A"
    "_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"
)
CHROME = "https://fcm.googleapis.com/fcm/send/abc:123"


def _b(texto: str) -> bytes:
    return urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


def token(direccion: str = CHROME, app: str = "compradores", **cambios: str) -> str:
    d = {"u": direccion, "p": NAVEGADOR, "a": SECRETO, "app": app, **cambios}
    return urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()


def test_cifra_como_dice_la_norma() -> None:
    s = navegador.leer(token())
    assert s is not None
    efimera = ECC.construct(curve="P-256", d=int.from_bytes(_b("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big"))
    salida = navegador.cifrar(
        s, b"When I grow up, I want to be a watermelon", sal=_b("DGv6ra1nlYgDCS1FRnbzlw"), efimera=efimera
    )
    assert salida == _b(CIFRADO)
    assert navegador.cifrar(s, b"hola") != navegador.cifrar(s, b"hola")


@pytest.mark.parametrize(
    "malo",
    [
        token("http://fcm.googleapis.com/x"),
        token("https://127.0.0.1/x"),
        token("https://169.254.169.254/latest/meta-data"),
        token("https://fcm.googleapis.com.malo.test/x"),
        token("https://malofcm.googleapis.com@malo.test/x"),
        token("https://fcm.googleapis.com:8000/x"),
        token(p="AAAA"),
        token(a="AAAA"),
        token(app="panel"),
        "ExponentPushToken[abc]",
        "no-es-nada",
    ],
)
def test_solo_escribe_a_navegadores_conocidos(malo: str) -> None:
    assert navegador.leer(malo) is None


@pytest.mark.parametrize(
    "direccion",
    [
        CHROME,
        "https://updates.push.services.mozilla.com/wpush/v2/x",
        "https://wns2-bl2p.notify.windows.com/w/?token=x",
        "https://web.push.apple.com/x",
    ],
)
def test_conoce_los_de_cada_navegador(direccion: str) -> None:
    assert navegador.leer(token(direccion)) is not None


class Servicio:
    """El servicio de entrega de un navegador, de mentira."""

    def __init__(self, *estados: int) -> None:
        self.estados, self.recibidos = list(estados), []

    def __call__(self, metodo, url, cabeceras_, cuerpo, espera):
        self.recibidos.append((url, cabeceras_, cuerpo))
        return Respuesta(self.estados.pop(0) if self.estados else 201)


@pytest.fixture
def config() -> ConfigCelular:
    return ConfigCelular(web_push_llave=SecretStr(navegador.generar_llave()))


def test_firma_con_la_llave_que_dio_y_no_deja_ver_el_texto(db, config) -> None:
    s = Servicio()
    datos = {"enlace": "/boletos/b1", "app": "compradores"}
    navegador.PushNavegador(config, s).enviar(db, token(), "web", "Ganaste", "Mira tu premio", datos, "7")
    ((url, cab, cuerpo),) = s.recibidos
    assert url == CHROME and cab["Content-Encoding"] == "aes128gcm" and b"Ganaste" not in cuerpo
    t, k = (p.split("=", 1)[1] for p in cab["Authorization"].removeprefix("vapid ").split(", "))
    assert k == navegador.llave_publica(config)
    cabeza, dice, sello = t.split(".")
    DSS.new(ECC.import_key(_b(k), curve_name="P-256"), "fips-186-3").verify(
        SHA256.new(f"{cabeza}.{dice}".encode()), _b(sello)
    )
    assert json.loads(_b(dice))["aud"] == "https://fcm.googleapis.com"
    assert (
        hashlib.sha256(cuerpo[21:86]).digest() != hashlib.sha256(_b(k)).digest()
    )  # la llave del cifrado es de un solo uso


@pytest.mark.parametrize(
    ("estado", "olvidar", "repetir"),
    [(410, True, False), (404, True, False), (429, False, True), (503, False, True), (403, False, False)],
)
def test_que_hace_si_no_sale(db, config, estado: int, olvidar: bool, repetir: bool) -> None:
    with pytest.raises(canales.ErrorCanal) as e:
        navegador.PushNavegador(config, Servicio(estado)).enviar(db, token(), "web", "t", "c", {}, "1")
    assert e.value.destino_invalido == olvidar
    if not olvidar:
        assert e.value.reintentable == repetir


def test_sin_llave_la_web_no_se_suscribe(cliente) -> None:
    assert cliente.get("/avisos/navegador").json() == {"llave": None}


def test_la_web_se_suscribe_recibe_lo_suyo_y_se_va(cliente, db, config, monkeypatch) -> None:
    s = Servicio()
    monkeypatch.setattr(navegador, "config_celular", lambda: config)
    de_verdad = navegador.PushNavegador
    monkeypatch.setattr(navegador, "PushNavegador", lambda: de_verdad(config, s))
    assert cliente.get("/avisos/navegador").json()["llave"] == navegador.llave_publica(config)
    u, sesion = crear_usuario(db)
    h = cabeceras(sesion)
    compra, rifa = token(), token("https://fcm.googleapis.com/fcm/send/otro", app="rifadores")
    for t in (compra, rifa):
        assert cliente.post("/usuarios/yo/dispositivos", headers=h, json={"token": t, "plataforma": "web"}).is_success
    a_las(10)
    servicio.avisar(db, u.id, "ganaste", "Ganaste la moto", "Mira tu premio.", enlace=enlace("premio", boleto="b1"))
    db.commit()
    envios.enviar_pendientes(db)
    assert [url for url, *_ in s.recibidos] == [CHROME]  # solo la web de quien compra
    fila = db.scalar(select(AvisoEnvio).where(AvisoEnvio.canal == "push"))
    assert fila.estado == "enviado" and fila.contenido is None
    assert cliente.delete(f"/usuarios/yo/dispositivos/{compra}", headers=h).is_success
    assert [d.token for d in db.scalars(select(DispositivoPush).where(DispositivoPush.usuario_id == u.id))] == [rifa]


def test_sirve_la_llave_que_genera_amazon() -> None:
    """Allá son 43 letras y números al azar (`infra/aws/plantillas/20-base.yaml`)."""
    una = "Q7mZk2Vt9LxR4cWp8NfB1dHs6JyG3aTe5UqK0iMoXzA"
    publica = navegador.llave_publica(ConfigCelular(web_push_llave=una))
    assert publica and len(publica) == 87
