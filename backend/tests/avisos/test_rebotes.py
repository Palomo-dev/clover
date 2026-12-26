"""Rebotes y quejas de SES por SNS: solo con la firma de Amazon, una sola vez, y se deja de escribir a quien rebota.

La llave y el certificado se generan aquí, en memoria: no hay claves guardadas ni nada sale a internet.
"""

import base64
import hashlib
import json
import random
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.acceso import notificador_correo as nc
from app.modulos.acceso.notificador_correo import ClienteResend, NotificadorCorreo
from app.modulos.avisos import envios, rebotes, servicio, sns
from app.modulos.avisos.modelos import AvisoEnvio, AvisoRebote
from tests.avisos.ayudas import avisos, buzon
from tests.fabricas import cabeceras, crear_usuario
from tests.piloto.conftest import LLAVE, FalsoResend, config_real

TEMA = "arn:aws:sns:us-east-1:000000000000:clover-correo"
CERT = "https://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc.pem"

# ---- llave y certificado de mentira ---------------------------------------------------------------


def _primo(bits: int, azar: random.Random) -> int:
    chicos = [p for p in range(3, 2000, 2) if all(p % q for q in range(3, int(p**0.5) + 1, 2))]
    while True:
        n = azar.getrandbits(bits) | (3 << (bits - 2)) | 1
        if any(n % p == 0 for p in chicos) or (n - 1) % 65537 == 0:
            continue
        if all(pow(b, n - 1, n) == 1 for b in (2, 3, 5, 7)):  # Fermat basta para una llave de prueba
            return n


def _der(etiqueta: int, *partes: bytes) -> bytes:
    cuerpo = b"".join(partes)
    n = len(cuerpo)
    largo = bytes([n]) if n < 128 else (lambda b: bytes([0x80 | len(b)]) + b)(n.to_bytes((n.bit_length() + 7) // 8))
    return bytes([etiqueta]) + largo + cuerpo


def _entero(n: int) -> bytes:
    return _der(2, n.to_bytes(n.bit_length() // 8 + 1))


def _certificado(n: int, desde: datetime, hasta: datetime) -> bytes:
    def hora(d: datetime) -> bytes:
        return _der(0x17, d.strftime("%y%m%d%H%M%SZ").encode())

    rsa = _der(0x30, bytes([6, 9]) + bytes.fromhex("2a864886f70d010101"), bytes([5, 0]))
    llave = _der(0x30, rsa, _der(3, b"\0", _der(0x30, _entero(n), _entero(65537))))
    nombre = _der(0x30)
    tbs = _der(
        0x30, _der(0xA0, _entero(2)), _entero(1), rsa, nombre, _der(0x30, hora(desde), hora(hasta)), nombre, llave
    )
    cuerpo = base64.encodebytes(_der(0x30, tbs, rsa, _der(3, b"\0firma")))
    return b"-----BEGIN CERTIFICATE-----\n" + cuerpo + b"-----END CERTIFICATE-----\n"


class Llave:
    def __init__(self, semilla: int, bits: int = 2048) -> None:
        azar = random.Random(semilla)
        p, q = _primo(bits // 2, azar), _primo(bits // 2, azar)
        self.n, self.d = p * q, pow(65537, -1, (p - 1) * (q - 1))
        ahora = datetime.now(tz=UTC)
        self.pem = _certificado(self.n, ahora - timedelta(days=1), ahora + timedelta(days=30))
        self.vencido = _certificado(self.n, ahora - timedelta(days=30), ahora - timedelta(days=1))

    def firmar(self, mensaje: bytes) -> str:
        largo = (self.n.bit_length() + 7) // 8
        fin = sns._SHA256 + hashlib.sha256(mensaje).digest()
        bloque = b"\0\1" + b"\xff" * (largo - len(fin) - 3) + b"\0" + fin
        return base64.b64encode(pow(int.from_bytes(bloque), self.d, self.n).to_bytes(largo)).decode()


@pytest.fixture(scope="module")
def llave():
    return Llave(1)


@pytest.fixture
def amazon(llave, monkeypatch):
    """El SNS de mentira: sirve el certificado y anota lo que se le pide."""
    estado = SimpleNamespace(pem=llave.pem, pedidos=[])

    def bajar(url: str) -> bytes:
        estado.pedidos.append(url)
        return estado.pem

    monkeypatch.setattr(sns, "config_avisos", lambda: SimpleNamespace(ses_tema_avisos=TEMA))
    sns.usar_transporte(bajar)
    yield estado
    sns.usar_transporte(None)


def _mensaje(llave: Llave, contenido=None, **cambios) -> dict:
    m = {
        "Type": "Notification",
        "MessageId": str(uuid.uuid4()),
        "TopicArn": TEMA,
        "Message": json.dumps(contenido or {}),
        "Timestamp": reloj.ahora().astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "SignatureVersion": "2",
        "SigningCertURL": CERT,
        **cambios,
    }
    return {**m, "Signature": llave.firmar(sns.texto_firmado(m))}


def _mandar(cliente, m) -> tuple[int, str]:
    r = cliente.post(
        "/avisos/correo/ses",
        content=m if isinstance(m, bytes) else json.dumps(m),
        headers={"content-type": "text/plain; charset=UTF-8"},
    )
    j = r.json()
    return r.status_code, j.get("efecto") or j["error"]["codigo"]


def _rebote(correo: str, tipo: str = "Permanent", envio: str = "ses-1") -> dict:
    return {
        "notificationType": "Bounce",
        "bounce": {"bounceType": tipo, "bounceSubType": "General", "bouncedRecipients": [{"emailAddress": correo}]},
        "mail": {"messageId": envio},
    }


def _queja(correo: str) -> dict:
    return {
        "eventType": "Complaint",
        "complaint": {"complaintFeedbackType": "abuse", "complainedRecipients": [{"emailAddress": correo}]},
        "mail": {"messageId": "ses-2"},
    }


# ---- la firma -------------------------------------------------------------------------------------


def test_sin_configurar_no_se_recibe_nada(cliente, llave, monkeypatch):
    monkeypatch.setattr(sns, "config_avisos", lambda: SimpleNamespace(ses_tema_avisos=""))
    assert _mandar(cliente, _mensaje(llave)) == (503, "REBOTES_NO_CONFIGURADOS")


@pytest.mark.parametrize(
    "cambio",
    [
        {"TopicArn": "arn:aws:sns:us-east-1:999999999999:ajeno"},
        {"SigningCertURL": "https://sns.us-east-1.amazonaws.com.malo.com/x.pem"},
        {"SigningCertURL": "https://malo.com/sns.us-east-1.amazonaws.com/x.pem"},
        {"SigningCertURL": "https://yo@sns.us-east-1.amazonaws.com/x.pem"},
        {"SigningCertURL": "http://sns.us-east-1.amazonaws.com/x.pem"},
        {"SigningCertURL": "https://sns.us-east-1.amazonaws.com/x.txt"},
        {"SigningCertURL": "https://s3.us-east-1.amazonaws.com/x.pem"},
        {"SignatureVersion": "1"},
        {"Timestamp": "2020-01-01T00:00:00.000Z"},
        {"Timestamp": "ayer"},
    ],
)
def test_se_rechaza_lo_que_no_viene_de_nuestro_tema_sin_bajar_nada(cliente, db, llave, amazon, cambio):
    ana, _ = crear_usuario(db)
    assert _mandar(cliente, _mensaje(llave, _rebote(ana.correo), **cambio)) == (401, "FIRMA_INVALIDA")
    assert amazon.pedidos == [] and rebotes.bloqueo(db, ana.correo) is None


def test_se_rechaza_una_firma_que_no_corresponde(cliente, db, llave, amazon):
    ana, _ = crear_usuario(db)
    bueno = _mensaje(llave, _rebote(ana.correo))
    cambiado = {**bueno, "Message": json.dumps(_rebote("otra@correo.com"))}
    assert _mandar(cliente, cambiado) == (401, "FIRMA_INVALIDA")
    assert _mandar(cliente, {**bueno, "Signature": Llave(2).firmar(sns.texto_firmado(bueno))})[0] == 401
    assert _mandar(cliente, {**bueno, "Signature": "no es base64"})[0] == 401
    assert _mandar(cliente, {k: v for k, v in bueno.items() if k != "Signature"})[0] == 401
    assert _mandar(cliente, b"hola") == (401, "FIRMA_INVALIDA") and _mandar(cliente, b"[]")[0] == 401
    assert db.scalars(select(AvisoRebote)).all() == []


def test_un_certificado_vencido_o_con_llave_corta_no_sirve(cliente, llave, amazon):
    amazon.pem = llave.vencido
    assert _mandar(cliente, _mensaje(llave)) == (503, "SNS_NO_DISPONIBLE")
    corta = Llave(3, 1024)
    amazon.pem = corta.pem
    assert _mandar(cliente, _mensaje(corta)) == (503, "SNS_NO_DISPONIBLE")
    amazon.pem = b"cualquier cosa"
    assert _mandar(cliente, _mensaje(llave)) == (503, "SNS_NO_DISPONIBLE")


def test_la_suscripcion_se_confirma_solo_contra_amazon(cliente, llave, amazon):
    base = {"Type": "SubscriptionConfirmation", "Token": "tk", "Message": "Confirma"}
    url = "https://sns.us-east-1.amazonaws.com/?Action=ConfirmSubscription&Token=tk"
    assert _mandar(cliente, _mensaje(llave, **base, SubscribeURL=url)) == (200, "suscrito")
    assert amazon.pedidos == [CERT, url]
    assert _mandar(cliente, _mensaje(llave, **base, SubscribeURL="https://malo.com/x"))[0] == 401
    assert amazon.pedidos == [CERT, url]


# ---- qué pasa después -----------------------------------------------------------------------------


def test_un_rebote_definitivo_deja_de_escribirle_y_se_lo_cuenta_en_la_app(cliente, db, llave, amazon):
    ana, _ = crear_usuario(db)
    correo = ana.correo
    servicio.avisar(db, ana.id, "cuenta", "Antes", clave="1")
    db.scalar(select(AvisoEnvio)).proveedor_id = "ses-1"
    db.commit()
    m = _mensaje(llave, _rebote(correo.upper()))
    assert _mandar(cliente, m) == (200, "rebote")
    assert _mandar(cliente, m) == (200, "repetido")
    db.expire_all()
    assert db.scalar(select(AvisoEnvio).where(AvisoEnvio.proveedor_id == "ses-1")).estado == "rebotado"
    fila = db.scalar(select(AvisoRebote))
    assert fila.veces == 1 and fila.bloqueada_en is not None and correo not in fila.destino_huella
    assert avisos(db, ana)[-1].titulo == "No logramos escribirte al correo"
    antes = len(buzon(db, "correo", correo))
    servicio.avisar(db, ana.id, "compra_aprobada", "Después", clave="2")
    db.commit()
    assert len(buzon(db, "correo", correo)) == antes and avisos(db, ana)[-1].titulo == "Después"
    assert "bloqueado_rebote" in {e.motivo for e in db.scalars(select(AvisoEnvio))}


def test_los_rebotes_pasajeros_bloquean_al_quinto_y_una_entrega_los_borra(cliente, db, llave, amazon):
    ana, _ = crear_usuario(db)
    for _ in range(4):
        _mandar(cliente, _mensaje(llave, _rebote(ana.correo, "Transient")))
    assert rebotes.bloqueo(db, ana.correo) is None
    entregado = {"notificationType": "Delivery", "delivery": {"recipients": [ana.correo]}, "mail": {"messageId": "x"}}
    assert _mandar(cliente, _mensaje(llave, entregado)) == (200, "entregado")
    for _ in range(4):
        _mandar(cliente, _mensaje(llave, _rebote(ana.correo, "Transient")))
    db.rollback()
    assert rebotes.bloqueo(db, ana.correo) is None
    _mandar(cliente, _mensaje(llave, _rebote(ana.correo, "Transient")))
    db.rollback()
    assert rebotes.bloqueo(db, ana.correo) == "rebote"


def test_codigos_y_avisos_frente_a_un_rebote_y_a_una_queja(db, app, monkeypatch):
    falso = FalsoResend()
    monkeypatch.setattr(nc, "_politica", [])
    n = NotificadorCorreo(
        ClienteResend(LLAVE, transporte=falso, esperar=lambda s: None, intentos=1),
        config_real(piloto_cerrado=False),
    )
    rebotes.registrar(db, "rebota@correo.com", "rebote")
    rebotes.registrar(db, "queja@correo.com", "queja")
    codigo = "Tu código es 123456. Vence en 10 minutos."
    with pytest.raises(Exception, match="nos devuelve") as e:
        n.enviar(db, "correo", "rebota@correo.com", "Tu código de Clover", codigo)
    assert e.value.codigo == "CORREO_REBOTA" and e.value.estado_http == 422
    n.enviar(db, "correo", "rebota@correo.com", "Aviso", "Hola")
    n.enviar(db, "correo", "queja@correo.com", "Aviso", "Hola")
    assert falso.llamadas == []
    n.enviar(db, "correo", "queja@correo.com", "Tu código de Clover", codigo)  # lo pidió ella misma
    assert falso.destinos() == ["queja@correo.com"]
    assert rebotes.bloqueo(db, "queja@correo.com") == "queja"


def test_si_rebota_mientras_espera_en_la_cola_ya_no_sale(db, app, monkeypatch):
    falso = FalsoResend()
    monkeypatch.setattr(envios, "config_correo", lambda: config_real(piloto_cerrado=False))
    monkeypatch.setattr(envios, "politica_actual", lambda: None)
    ana, _ = crear_usuario(db)
    servicio.avisar(db, ana.id, "cuenta", "Hola")
    rebotes.registrar(db, ana.correo, "queja")
    db.commit()
    assert envios.enviar_pendientes(db, ClienteResend(LLAVE, transporte=falso, intentos=1)) == 0
    db.expire_all()
    e = db.scalar(select(AvisoEnvio))
    assert (e.estado, e.motivo, e.contenido) == ("omitido", "bloqueado_queja", None) and falso.llamadas == []


def test_el_panel_libera_un_correo_con_permiso_y_queda_en_la_bitacora(cliente, db):
    from app.modulos.auditoria.modelos import EventoAuditoria

    _, comprador = crear_usuario(db)
    _, fiscal = crear_usuario(db, ("fiscalizacion",))
    _, operaciones = crear_usuario(db, ("operaciones",))
    rebotes.registrar(db, "ana@correo.com", "rebote")
    db.commit()
    ruta, cuerpo = "/admin/avisos/correos-bloqueados/liberacion", {"correo": "Ana@correo.com"}
    assert cliente.post(ruta, json=cuerpo).status_code == 401
    for t in (comprador, fiscal):
        assert cliente.post(ruta, json=cuerpo, headers=cabeceras(t)).status_code == 403
    assert cliente.post(ruta, json=cuerpo, headers=cabeceras(operaciones)).status_code == 204
    db.rollback()
    assert rebotes.bloqueo(db, "ana@correo.com") is None
    r = cliente.post(ruta, json=cuerpo, headers=cabeceras(operaciones))
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "CORREO_SIN_BLOQUEO"
    e = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "avisos.correo_liberado"))
    assert e is not None and "ana@correo.com" not in json.dumps(e.datos) + e.entidad_id


def test_queja_por_el_webhook(cliente, db, llave, amazon):
    ana, _ = crear_usuario(db)
    assert _mandar(cliente, _mensaje(llave, _queja(ana.correo))) == (200, "queja")
    db.rollback()
    assert rebotes.bloqueo(db, ana.correo) == "queja"
    # Quien se quejó no recibe un aviso más por eso.
    assert avisos(db, ana) == []
    assert _mandar(cliente, _mensaje(llave, Message="Successfully validated SNS topic")) == (200, "sin_efecto")
