"""Expo Push, Twilio e Infobip: qué se le manda a cada uno, los recibos de Expo y los códigos por SMS."""

import json
from datetime import timedelta
from urllib.parse import parse_qs

import pytest
from pydantic import SecretStr
from sqlalchemy import select

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.acceso import notificador_correo
from app.modulos.acceso.modelos import DispositivoPush
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.avisos import canales, envios
from app.modulos.avisos.modelos import AvisoEnvio
from app.modulos.avisos.proveedores import ConfigCelular, PushExpo, SmsInfobip, SmsTwilio, texto_de_sms
from tests.avisos.ayudas import a_las, ir_a, telefono
from tests.avisos.test_centro import _avisar
from tests.fabricas import crear_usuario


class Servidor:
    def __init__(self, *respuestas: tuple[int, dict]) -> None:
        self.respuestas, self.pedidos = list(respuestas), []

    def __call__(self, metodo, url, cabeceras, cuerpo, espera):
        self.pedidos.append((url, cabeceras, cuerpo.decode()))
        estado, datos = self.respuestas.pop(0)
        return Respuesta(estado, json.dumps(datos).encode())


def _config(**k) -> ConfigCelular:
    return ConfigCelular(_env_file=None, **k)


def test_un_sms_cabe_en_una_sola_parte():
    texto = texto_de_sms("Tu código de Clover es 123456. «Año» ¿sí? 🎉 — fin…")
    assert texto == 'Tu codigo de Clover es 123456. "Año" ¿si? - fin...'


def test_expo_recibe_el_aviso_y_uno_repetido_reemplaza_al_anterior():
    s = Servidor((200, {"data": {"status": "ok", "id": "r-1"}}))
    p = PushExpo(_config(expo_token=SecretStr("abc")), s)
    assert p.enviar(None, "ExponentPushToken[x]", "ios", "Título", "Texto", {"aviso": "1"}, "clave-1") == "r-1"
    url, cabeceras, cuerpo = s.pedidos[0]
    m = json.loads(cuerpo)
    assert url == "https://exp.host/--/api/v2/push/send" and cabeceras["Authorization"] == "Bearer abc"
    assert (m["to"], m["title"], m["body"], m["data"]) == ("ExponentPushToken[x]", "Título", "Texto", {"aviso": "1"})
    assert m["collapseId"] == m["tag"] == "clave-1"


def test_twilio_y_infobip_reciben_lo_suyo():
    s = Servidor((201, {"sid": "SM1"}))
    c = _config(twilio_cuenta="AC1", twilio_llave="SK1", twilio_secreto=SecretStr("z"), twilio_remitente="MG9")
    assert SmsTwilio(c, s).enviar(None, "+573001112233", "Tu código", "k") == "SM1"
    url, _, cuerpo = s.pedidos[0]
    assert url == "https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json"
    assert parse_qs(cuerpo) == {"To": ["+573001112233"], "MessagingServiceSid": ["MG9"], "Body": ["Tu codigo"]}

    s = Servidor((200, {"messages": [{"messageId": "k", "status": {"groupName": "PENDING"}}]}))
    c = _config(infobip_url="https://abc.api.infobip.com/", infobip_llave=SecretStr("y"), infobip_remitente="Clover")
    assert SmsInfobip(c, s).enviar(None, "+573001112233", "Tu código", "k") == "k"
    url, cabeceras, cuerpo = s.pedidos[0]
    assert url == "https://abc.api.infobip.com/sms/3/messages" and cabeceras["Authorization"] == "App y"
    destino = [{"to": "573001112233", "messageId": "k"}]
    mensaje = {"destinations": destino, "content": {"text": "Tu codigo"}, "sender": "Clover"}
    assert json.loads(cuerpo) == {"messages": [mensaje]}


@pytest.mark.parametrize("clase", [SmsTwilio, SmsInfobip])
def test_sin_llaves_dice_cual_falta_y_no_llama(clase):
    with pytest.raises(canales.ErrorCanal, match=r"falta CLOVER_(TWILIO_CUENTA|INFOBIP_URL)"):
        clase(_config(), Servidor()).enviar(None, "+573001112233", "Hola", "k")


def test_quince_minutos_despues_se_sabe_a_quien_no_le_llego(db, monkeypatch):
    u, _ = crear_usuario(db)
    telefono(db, u, "tel-vivo")
    telefono(db, u, "tel-sin-app")
    s = Servidor((200, {"data": {"status": "ok", "id": "r-1"}}), (200, {"data": {"status": "ok", "id": "r-2"}}))
    monkeypatch.setitem(canales.PUSH, "expo", lambda: PushExpo(_config(), s))
    monkeypatch.setattr(obtener_settings(), "push", "expo")
    a_las(10)
    _avisar(db, u, "venta", "Vendiste")
    assert envios.enviar_pendientes(db) == 2
    assert envios.revisar_recibos(db) == 0 and len(s.pedidos) == 2  # recién salidos: Expo todavía no sabe
    primero = json.loads(s.pedidos[0][2])["to"]
    malo = {"status": "error", "message": "x", "details": {"error": "DeviceNotRegistered"}}
    s.respuestas = [(200, {"data": {"r-1": malo, "r-2": {"status": "ok"}}})]
    ir_a(reloj.ahora() + timedelta(minutes=16))
    assert envios.revisar_recibos(db) == 1
    assert [d.token for d in db.scalars(select(DispositivoPush))] == [
        "tel-vivo" if primero == "tel-sin-app" else "tel-sin-app"
    ]
    db.expire_all()
    assert sorted((e.estado, e.motivo) for e in db.scalars(select(AvisoEnvio))) == [
        ("enviado", "recibido"),
        ("fallido", "DeviceNotRegistered"),
    ]
    assert envios.revisar_recibos(db) == 0 and not s.respuestas  # no se vuelve a preguntar


# ---- códigos por SMS ----------------------------------------------------------------------------------------------


@pytest.fixture
def con_sms(monkeypatch):
    enviados = []

    class Sms:
        nombre, real, falla = "twilio", True, False

        def enviar(self, db, celular, texto, clave):
            if self.falla:
                raise canales.ErrorCanal("http_500")
            enviados.append((celular, texto))
            return "SM1"

    monkeypatch.setitem(canales.SMS, "twilio", Sms)
    for clave, valor in {"notificador": "correo", "sms": "twilio", "piloto_cerrado": False}.items():
        monkeypatch.setattr(obtener_settings(), clave, valor)
    yield Sms, enviados
    Sms.falla = False


def _correo():
    return notificador_correo.NotificadorCorreo(None, None)


def test_el_codigo_sale_por_sms_y_si_falla_se_dice(db, con_sms):
    clase, enviados = con_sms
    assert obtener_settings().ingreso_celular
    _correo().enviar(db, "celular", "+573001112233", "Tu código de Clover", "Tu código de Clover es 123456.")
    assert enviados == [("+573001112233", "Tu código de Clover es 123456.")]
    clase.falla = True
    with pytest.raises(ErrorClover) as e:
        _correo().enviar(db, "celular", "+573001112233", "Tu código", "Tu código de Clover es 123456.")
    assert e.value.codigo == "SMS_NO_ENVIADO"
    _correo().enviar(db, "sms", "+573001112233", "Aviso", "Hola")  # un aviso no frena lo que lo causó


def test_con_el_piloto_cerrado_no_se_entra_por_sms(db, con_sms, monkeypatch):
    monkeypatch.setattr(obtener_settings(), "piloto_cerrado", True)
    with pytest.raises(ErrorClover) as e:
        _correo().enviar(db, "celular", "+573001112233", "Tu código", "Tu código de Clover es 123456.")
    assert e.value.codigo == "INGRESO_SOLO_CORREO" and not con_sms[1]
