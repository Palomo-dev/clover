"""Adaptador de Resend: forma de la petición, reintentos con espera, errores sin la llave, canales."""

import json

import pytest

from app.core.errores import ErrorClover
from app.modulos.acceso import notificador_correo as nc
from app.modulos.acceso.notificador_correo import (
    AVISO,
    CODIGO_INGRESO,
    ClienteResend,
    ErrorEnvio,
    NotificadorCorreo,
    Respuesta,
    clasificar,
)
from tests.piloto.conftest import LLAVE, FalsoResend, config_real


@pytest.fixture(autouse=True)
def _sin_bloqueos(monkeypatch: pytest.MonkeyPatch) -> None:
    """Estas pruebas no usan base: si otra ya cargó la app, los rebotes de `avisos` quedan registrados."""
    monkeypatch.setattr(nc, "_bloqueos", [])


def _cliente(falso: FalsoResend, esperas: list[float] | None = None, intentos: int = 3) -> ClienteResend:
    return ClienteResend(
        LLAVE, transporte=falso, esperar=(esperas if esperas is not None else []).append, intentos=intentos
    )


def test_envia_a_la_api_de_resend_con_texto_y_html_escapado() -> None:
    falso = FalsoResend()
    pid, intentos = _cliente(falso).enviar(
        "Clover <hola@clover.test>", "ana@correo.com", "Hola", "Texto <b>raro</b>", nc.envolver_html("Hola", "<b>x</b>")
    )
    assert (pid, intentos) == ("re-id-1", 1)
    llamada = falso.llamadas[0]
    assert llamada["metodo"] == "POST" and llamada["url"] == "https://api.resend.com/emails"
    assert llamada["cabeceras"]["Authorization"] == f"Bearer {LLAVE}"
    assert llamada["json"]["to"] == ["ana@correo.com"] and llamada["json"]["text"] == "Texto <b>raro</b>"
    assert "<b>x</b>" not in llamada["json"]["html"] and "&lt;b&gt;x&lt;/b&gt;" in llamada["json"]["html"]
    assert "http" not in llamada["json"]["html"].split("<body", 1)[1]  # sin imágenes remotas ni rastreadores


def test_reintenta_429_y_5xx_con_espera_y_luego_envia() -> None:
    falso = FalsoResend([Respuesta(429, b"{}", {"retry-after": "2"}), Respuesta(503, b"{}")])
    esperas: list[float] = []
    pid, intentos = _cliente(falso, esperas).enviar("r@clover.test", "a@b.co", "s", "t", "h")
    assert intentos == 3 and len(falso.llamadas) == 3 and pid == "re-id-3"
    assert esperas[0] == 2.0 and 1.0 <= esperas[1] <= 1.25


def test_reintenta_fallas_de_red_y_no_reintenta_un_error_del_pedido() -> None:
    falso = FalsoResend([TimeoutError(f"se cayó {LLAVE}"), Respuesta(200, json.dumps({"id": "ok"}).encode())])
    assert _cliente(falso).enviar("r@clover.test", "a@b.co", "s", "t", "h") == ("ok", 2)

    falso = FalsoResend([Respuesta(422, b'{"message":"bad"}')])
    with pytest.raises(ErrorEnvio) as e:
        _cliente(falso).enviar("r@clover.test", "a@b.co", "s", "t", "h")
    assert len(falso.llamadas) == 1 and e.value.estado == 422 and not e.value.reintentable


def test_la_llave_no_aparece_en_errores_repr_ni_registros(capsys) -> None:  # type: ignore[no-untyped-def]
    falso = FalsoResend([RuntimeError(f"Authorization: Bearer {LLAVE}")] * 3)
    cliente = _cliente(falso)
    with pytest.raises(ErrorEnvio) as e:
        cliente.enviar("r@clover.test", "a@b.co", "s", "t", "h")
    assert LLAVE not in str(e.value) and LLAVE not in repr(e.value) and LLAVE not in repr(cliente)
    assert "re_PRUEBA" not in str(e.value)

    # A través del notificador: aviso que falla y código que falla → registro y error sin la llave.
    notif = NotificadorCorreo(_cliente(FalsoResend([Respuesta(500)] * 6)), config_real())
    nc.registrar_politica(None)
    try:
        notif.enviar(None, "correo", "a@b.co", "Aviso", "Tu rifa cambió.")  # type: ignore[arg-type]
        with pytest.raises(ErrorClover) as err:
            notif.enviar(None, "correo", "a@b.co", "Tu código", "Tu código de Clover es 123456.")  # type: ignore[arg-type]
    finally:
        from app.modulos.piloto import servicio

        nc.registrar_politica(servicio.PoliticaPiloto())
    assert err.value.codigo == "PILOTO_NO_CONFIGURADO"  # sin política, el piloto cerrado no envía códigos
    salida = capsys.readouterr()
    assert LLAVE not in salida.out + salida.err
    assert "re_PRUEBA" not in salida.out + salida.err


def test_clasifica_codigos_de_ingreso_y_avisos() -> None:
    assert clasificar("Tu código de Clover", "Tu código de Clover es 123456. Vence en 10 minutos.") == CODIGO_INGRESO
    assert clasificar("Tu código para entrar al panel de Clover", "… es 654321. Vence …") == CODIGO_INGRESO
    assert clasificar("Tu rifa fue aprobada", "La rifa RF-00142 ya está en venta.") == AVISO


def test_celular_responde_solo_correo_y_sms_no_se_envia() -> None:
    falso = FalsoResend()
    notif = NotificadorCorreo(_cliente(falso), config_real())
    with pytest.raises(ErrorClover) as e:
        notif.enviar(None, "celular", "+573001234567", "Tu código", "Tu código de Clover es 123456.")  # type: ignore[arg-type]
    assert e.value.codigo == "INGRESO_SOLO_CORREO" and e.value.estado_http == 422
    assert e.value.mensaje == "Por ahora el ingreso es solo con correo."
    nc.registrar_politica(None)
    try:
        notif.enviar(None, "sms", "+573001234567", "Aviso", "Hola")  # type: ignore[arg-type]
    finally:
        from app.modulos.piloto import servicio

        nc.registrar_politica(servicio.PoliticaPiloto())
    assert falso.llamadas == []


def test_sin_llave_el_notificador_no_arranca(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(nc, "config_correo", lambda: nc.ConfigCorreo(notificador="correo"))
    with pytest.raises(ErrorClover) as e:
        nc.notificador_correo()
    assert e.value.codigo == "NOTIFICADOR_NO_CONFIGURADO"
    with pytest.raises(ErrorEnvio):
        ClienteResend("")
    assert nc.ConfigCorreo(notificador="correo").faltantes() == ["CLOVER_SES_REGION", "CLOVER_CORREO_REMITENTE"]
