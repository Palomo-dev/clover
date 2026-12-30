"""Cliente de Amazon SES y arranque en ECS, con dobles: nunca sale a la red."""

import json
from datetime import UTC, datetime

import pytest
from pydantic import SecretStr
from sqlalchemy import make_url

from app.modulos.acceso import notificador_correo as nc
from app.modulos.acceso.correo_ses import ClienteSES
from app.modulos.acceso.notificador_correo import ErrorEnvio, Respuesta
from app.modulos.archivos.credenciales_aws import VARIABLE_ECS, CredencialesFijas
from app.modulos.piloto import arranque
from app.modulos.piloto import servicio as piloto

SECRETO = "SECRETO-de-prueba-que-no-debe-salir-9876"
INSTANTE = datetime(2026, 12, 23, 12, 0, tzinfo=UTC)
DESTINO = "invitada@ejemplo.com"


class FalsoSES:
    def __init__(self, *respuestas: object) -> None:
        self.respuestas = list(respuestas)
        self.llamadas: list[dict] = []  # type: ignore[type-arg]

    def __call__(self, metodo, url, cabeceras, cuerpo, timeout):  # type: ignore[no-untyped-def]
        self.llamadas.append({"metodo": metodo, "url": url, "cabeceras": cabeceras, "json": json.loads(cuerpo)})
        r = self.respuestas.pop(0) if self.respuestas else Respuesta(200, b'{"MessageId": "ses-1"}')
        if isinstance(r, Exception):
            raise r
        return r


def _cliente(falso: FalsoSES, esperas: list[float] | None = None, **k) -> ClienteSES:  # type: ignore[no-untyped-def]
    return ClienteSES(
        CredencialesFijas("ASIAPRUEBA", SECRETO),
        "us-east-1",
        transporte=falso,
        esperar=(esperas if esperas is not None else []).append,
        ahora=lambda: INSTANTE,
        **k,
    )


def _enviar(c: ClienteSES) -> tuple[str, int]:
    return c.enviar(
        "Clover <hola@clover.test>",
        DESTINO,
        "Tu código",
        "código 123456",
        "<p>123456</p>",
        idempotencia="x",
        responder_a="soporte@clover.test",
        etiquetas={"tipo": "código ingreso"},
    )


def test_pide_a_ses_con_la_forma_de_la_api_v2() -> None:
    falso = FalsoSES()
    assert _enviar(_cliente(falso, conjunto="clover")) == ("ses-1", 1)
    p = falso.llamadas[0]
    assert (p["metodo"], p["url"]) == ("POST", "https://email.us-east-1.amazonaws.com/v2/email/outbound-emails")
    assert "/20261223/us-east-1/ses/aws4_request" in p["cabeceras"]["Authorization"]
    assert p["json"] == {
        "FromEmailAddress": "Clover <hola@clover.test>",
        "Destination": {"ToAddresses": [DESTINO]},
        "ReplyToAddresses": ["soporte@clover.test"],
        "Content": {
            "Simple": {
                "Subject": {"Data": "Tu código", "Charset": "UTF-8"},
                "Body": {
                    "Text": {"Data": "código 123456", "Charset": "UTF-8"},
                    "Html": {"Data": "<p>123456</p>", "Charset": "UTF-8"},
                },
            }
        },
        "EmailTags": [{"Name": "tipo", "Value": "c_digo_ingreso"}],
        "ConfigurationSetName": "clover",
    }


def test_reintenta_red_429_y_5xx() -> None:
    esperas: list[float] = []
    falso = FalsoSES(OSError("red"), Respuesta(503))
    assert _enviar(_cliente(falso, esperas)) == ("ses-1", 3)
    assert len(esperas) == 2


def test_rechazo_no_se_reintenta_ni_filtra() -> None:
    rechazo = Respuesta(
        400,
        f'{{"message": "Email address is not verified: {DESTINO}"}}'.encode(),
        {"x-amzn-errortype": "MessageRejected"},
    )
    falso = FalsoSES(rechazo)
    with pytest.raises(ErrorEnvio) as e:
        _enviar(_cliente(falso))
    assert e.value.motivo == "ses respondió 400 MessageRejected" and not e.value.reintentable
    assert len(falso.llamadas) == 1
    assert SECRETO not in repr(_cliente(falso)) and DESTINO not in str(e.value)


@pytest.mark.parametrize("region", ["", "us-east-1.malo.com/x", "US-EAST-1"])
def test_region_invalida(region: str) -> None:
    with pytest.raises(ErrorEnvio):
        ClienteSES(CredencialesFijas("a", "b"), region)


def test_se_elige_por_configuracion(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(VARIABLE_ECS, "/v2/credentials/abc")
    comun = dict(notificador="correo", correo_remitente="Clover <hola@clover.test>")
    ses = nc.ConfigCorreo(ses_region="us-east-1", **comun)  # SES es el proveedor por defecto
    assert ses.faltantes() == [] and isinstance(nc.crear_cliente(ses), ClienteSES)
    assert nc.ConfigCorreo(correo_proveedor="ses", **comun).faltantes() == ["CLOVER_SES_REGION"]
    resend = nc.ConfigCorreo(correo_proveedor="resend", resend_api_key=SecretStr("re_PRUEBA_000000000"), **comun)
    assert isinstance(nc.crear_cliente(resend), nc.ClienteResend)


@pytest.mark.parametrize(("cerrado", "esperado"), [(True, (False, "no_invitado")), (False, (True, ""))])
def test_con_el_piloto_abierto_no_hace_falta_invitacion(  # type: ignore[no-untyped-def]
    monkeypatch: pytest.MonkeyPatch, cerrado, esperado
) -> None:
    monkeypatch.setattr(piloto, "es_equipo", lambda db, c: False)
    monkeypatch.setattr(piloto, "es_invitado", lambda db, c: False)
    monkeypatch.setattr(piloto, "autorizo_datos", lambda db, c: True)
    monkeypatch.setattr(piloto, "config_correo", lambda: nc.ConfigCorreo(piloto_cerrado=cerrado))
    assert piloto.puede_recibir(None, DESTINO) == esperado  # type: ignore[arg-type]
    monkeypatch.setattr(piloto, "autorizo_datos", lambda db, c: False)
    assert piloto.puede_recibir(None, DESTINO)[0] is False  # type: ignore[arg-type]  # la autorización se exige igual para los avisos
    assert piloto.puede_recibir(None, DESTINO, codigo=True)[0] is (not cerrado)  # type: ignore[arg-type]


def test_arma_la_url_de_la_base_por_partes() -> None:
    e = {"CLOVER_BD_SERVIDOR": "bd.interna", "CLOVER_BD_USUARIO": "clover", "CLOVER_BD_CLAVE": "p@s:/ñ?#"}
    arranque.armar_url_base(e)
    url = make_url(e["CLOVER_DATABASE_URL"])
    assert (url.drivername, url.host, url.port, url.database) == ("postgresql+psycopg", "bd.interna", 5432, "clover")
    assert url.password == "p@s:/ñ?#" and url.query == {"sslmode": "require"}


def test_la_url_explicita_manda_y_las_partes_incompletas_no_arrancan(capsys: pytest.CaptureFixture[str]) -> None:
    e = {"CLOVER_DATABASE_URL": "postgresql+psycopg://a", "CLOVER_BD_SERVIDOR": "x"}
    arranque.armar_url_base(e)
    assert e["CLOVER_DATABASE_URL"] == "postgresql+psycopg://a"
    vacio: dict[str, str] = {}
    arranque.armar_url_base(vacio)
    assert vacio == {}
    with pytest.raises(SystemExit):
        arranque.armar_url_base({"CLOVER_BD_SERVIDOR": "x", "CLOVER_BD_USUARIO": "u"})
    assert "CLOVER_BD_CLAVE" in capsys.readouterr().err


def test_orden_de_uvicorn_toma_los_tiempos_del_entorno() -> None:
    orden = arranque.orden_uvicorn(
        {
            "CLOVER_KEEPALIVE_SEGUNDOS": "75",
            "CLOVER_LIMITE_CONCURRENCIA": "2000",
            "CLOVER_PROXIES_CONFIABLES": "10.20.0.0/16",
        }
    )
    for opcion, valor in (
        ("--timeout-keep-alive", "75"),
        ("--limit-concurrency", "2000"),
        ("--forwarded-allow-ips", "10.20.0.0/16"),
        ("--timeout-graceful-shutdown", "20"),
    ):
        assert orden[orden.index(opcion) + 1] == valor
