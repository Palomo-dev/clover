"""Expo Push, Twilio e Infobip: qué se le manda a cada uno, los recibos de Expo y los códigos por SMS."""

import json
import re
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
from app.modulos.avisos import canales, envios, proveedores
from app.modulos.avisos.modelos import AvisoEnvio
from app.modulos.avisos.proveedores import ConfigCelular, PushExpo, SmsInfobip, SmsTwilio, texto_de_sms
from tests.avisos.ayudas import a_las, ir_a, telefono
from tests.avisos.test_centro import _avisar
from tests.fabricas import cabeceras, crear_usuario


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


def _infobip(monkeypatch, *respuestas):
    pausas = []
    monkeypatch.setattr(proveedores.time, "sleep", pausas.append)
    s = Servidor(*respuestas)
    return SmsInfobip(_config(infobip_url="abc.api.infobip.com", infobip_llave=SecretStr("y")), s), s, pausas


def _anotado(grupo, nombre=""):
    return 200, {"results": [{"messageId": "k-1", "status": {"groupName": grupo, "name": nombre}}]}


def test_infobip_recibe_el_mensaje_y_un_instante_despues_dice_que_lo_rechazo(monkeypatch):
    sms, s, pausas = _infobip(monkeypatch, (200, {"results": []}), _anotado("REJECTED", "REJECTED_X"))
    with pytest.raises(canales.ErrorCanal) as e:
        sms.confirmar("k-1")
    assert e.value.motivo == "infobip_REJECTED_X" and not e.value.reintentable
    url, cabeceras, cuerpo = s.pedidos[0]
    assert url == "https://abc.api.infobip.com/sms/3/logs?messageId=k-1" and cuerpo == ""
    assert cabeceras["Authorization"] == "App y" and pausas == [1.0, 1.0]  # la primera vez aún no lo había anotado


@pytest.mark.parametrize(
    "respuestas",
    [
        [_anotado("PENDING")],
        [_anotado("DELIVERED")],
        [(200, {"results": []}), (200, {"results": []})],
        [(500, {})],
        [(401, {})],
    ],
)
def test_si_no_se_sabe_que_lo_rechazo_el_codigo_sigue(monkeypatch, respuestas):
    sms, s, _ = _infobip(monkeypatch, *respuestas)
    sms.confirmar("k-1")
    assert not s.respuestas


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
    antes = notificador_correo.politica_actual()
    notificador_correo.registrar_politica(None)  # la que dejan puesta las pruebas del piloto
    yield Sms, enviados
    Sms.falla = False
    notificador_correo.registrar_politica(antes)


def _correo():
    return notificador_correo.NotificadorCorreo(None, notificador_correo.ConfigCorreo(piloto_cerrado=False))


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


def test_un_sms_rechazado_se_dice_y_se_puede_intentar_con_otro_enseguida(cliente, db, con_sms, monkeypatch):
    from app.modulos.acceso import servicio as acceso

    clase, enviados = con_sms
    confirmados = []

    def confirmar(self, clave):
        confirmados.append(clave)
        if enviados[-1][0] == "+573001112233":
            raise canales.ErrorCanal("infobip_REJECTED_X", reintentable=False)

    monkeypatch.setattr(clase, "confirmar", confirmar, raising=False)
    monkeypatch.setattr(acceso, "notificador", _correo)
    r = _pedir(cliente, "3001112233")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "SMS_RECHAZADO"
    assert "usa tu correo" in r.json()["error"]["mensaje"]
    assert _pedir(cliente, "3001112233").status_code == 422  # no quedó pedido: no hay que esperar un minuto
    assert _pedir(cliente, "3009998877").status_code == 201 and len(confirmados) == 3
    _correo().enviar(db, "sms", "+573001112233", "Aviso", "Hola")
    assert len(confirmados) == 3  # un aviso no espera la respuesta


@pytest.fixture
def solo_invitados(db, con_sms, monkeypatch):
    """Como está hoy en internet: SMS de verdad y solo entra quien esté invitado."""
    from app.modulos.acceso import servicio as acceso
    from app.modulos.piloto import servicio as piloto

    monkeypatch.setattr(obtener_settings(), "piloto_cerrado", True)
    cfg = notificador_correo.ConfigCorreo(notificador="correo", piloto_cerrado=True)
    monkeypatch.setattr(piloto, "config_correo", lambda: cfg)
    notif = notificador_correo.NotificadorCorreo(None, cfg)
    monkeypatch.setattr(acceso, "notificador", lambda: notif)
    rellenos = []
    monkeypatch.setattr(piloto.PoliticaPiloto, "relleno", lambda self: rellenos.append(1))
    antes = notificador_correo.politica_actual()
    notificador_correo.registrar_politica(piloto.PoliticaPiloto())
    yield con_sms[1], rellenos
    notificador_correo.registrar_politica(antes)


def _pedir(cliente, celular):
    return cliente.post("/acceso/codigos", json={"canal": "celular", "destino": celular})


def test_el_invitado_entra_con_su_celular_y_a_los_demas_no_se_les_gasta_sms(cliente, db, solo_invitados):
    from app.modulos.piloto import servicio as piloto

    enviados, rellenos = solo_invitados
    assert cliente.get("/entorno").json()["ingreso_celular"] is True
    piloto.invitar(db, "300 111 2233", None)
    db.commit()
    ana, intruso = _pedir(cliente, "3001112233"), _pedir(cliente, "3009998877")
    assert ana.status_code == intruso.status_code == 201 and set(ana.json()) == set(intruso.json())
    assert [c for c, _ in enviados] == ["+573001112233"] and rellenos == [1]
    codigo = re.search(r"\b\d{6}\b", enviados[0][1]).group()
    s = cliente.post("/acceso/sesiones", json={"canal": "celular", "destino": "3001112233", "codigo": codigo})
    assert s.status_code == 201 and s.json()["es_nuevo"] is True
    piloto.retirar(db, "3001112233", None)
    db.commit()
    assert not piloto.es_invitado(db, "+573001112233")
    assert cliente.get("/usuarios/yo", headers=cabeceras(s.json()["token"])).status_code == 401


def test_con_el_registro_abierto_entra_cualquiera_y_el_tope_es_por_persona(cliente, solo_invitados, monkeypatch):
    from app.core import limites
    from app.modulos.piloto import servicio as piloto

    enviados, rellenos = solo_invitados
    abierto = notificador_correo.ConfigCorreo(notificador="correo", piloto_cerrado=False)
    monkeypatch.setattr(piloto, "config_correo", lambda: abierto)
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 1_000)
    limites.reiniciar()
    assert {_pedir(cliente, f"30011122{n:02d}").status_code for n in range(12)} == {201}
    assert len(enviados) == 12 and rellenos == []
    for _ in range(4):
        ir_a(reloj.ahora() + timedelta(seconds=61))
        assert _pedir(cliente, "3001112200").status_code == 201
    ir_a(reloj.ahora() + timedelta(seconds=61))
    sexto = _pedir(cliente, "3001112200")
    assert sexto.status_code == 429 and sexto.json()["error"]["codigo"] == "MUCHOS_CODIGOS_SEGUIDOS"
    assert _pedir(cliente, "3001112299").status_code == 201  # a los demás no los frena


def test_quien_fue_invitado_con_correo_agrega_su_celular_y_entra_con_el(cliente, db, solo_invitados):
    from app.modulos.piloto import servicio as piloto

    enviados, _ = solo_invitados
    _ana, token = crear_usuario(db, correo="ana@correo.com")
    piloto.invitar(db, "ana@correo.com", None)
    _otro, sin_invitar = crear_usuario(db, correo="otro@correo.com")
    db.commit()
    nuevo = {"canal": "celular", "destino": "3001112233"}
    assert cliente.post("/usuarios/yo/contacto", json=nuevo, headers=cabeceras(sin_invitar)).status_code == 201
    assert enviados == []
    ir_a(reloj.ahora() + timedelta(minutes=2))
    r = cliente.post("/usuarios/yo/contacto", json=nuevo, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    codigo = re.search(r"\b\d{6}\b", enviados[0][1]).group()
    r = cliente.post("/usuarios/yo/contacto/confirmacion", json={**nuevo, "codigo": codigo}, headers=cabeceras(token))
    assert r.status_code == 200, r.text
    assert piloto.es_invitado(db, "+573001112233")
    ir_a(reloj.ahora() + timedelta(minutes=2))
    assert _pedir(cliente, "3001112233").status_code == 201 and len(enviados) == 2
