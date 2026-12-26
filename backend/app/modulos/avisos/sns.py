"""Rebotes y quejas de Amazon SES, que llegan por Amazon SNS a `POST /avisos/correo/ses`.

Nadie más puede hacerse pasar por SNS:
1. El tema (`TopicArn`) debe ser el nuestro (`CLOVER_SES_TEMA_AVISOS`).
2. El certificado solo se baja de `https://sns.<región>.amazonaws.com/….pem`.
3. La firma RSA del mensaje debe corresponder (versión 2, SHA-256: el tema se configura con `SignatureVersion=2`).
4. El mensaje debe ser reciente, y cada uno se procesa una sola vez.

Sin dependencias nuevas: verificar una firma RSA es una potencia con la llave pública, que se lee del certificado.
"""

import base64
import binascii
import hashlib
import hmac
import json
import re
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

import structlog
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.notificador_correo import transporte_urllib
from app.modulos.avisos import rebotes
from app.modulos.avisos.configuracion import config_avisos
from app.modulos.avisos.modelos import AvisoSns, MotivoBloqueo

log = structlog.get_logger("clover.avisos")

VENTANA = timedelta(hours=24)  # SNS reintenta durante horas si no respondimos
_HOST = re.compile(r"sns\.[a-z0-9-]{4,30}\.amazonaws\.com")
_CAMPOS = {
    "Notification": ("Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"),
    "SubscriptionConfirmation": ("Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"),
    "UnsubscribeConfirmation": ("Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"),
}
_SHA256 = bytes.fromhex("3031300d060960864801650304020105000420")  # DigestInfo de PKCS #1 v1.5
_RSA = bytes.fromhex("2a864886f70d010101")

Bajar = Callable[[str], bytes]


def _bajar(url: str) -> bytes:
    r = transporte_urllib("GET", url, {"User-Agent": "clover-backend"}, b"", 5.0)
    if r.estado != 200:
        raise ErrorClover("SNS_NO_DISPONIBLE", "No pudimos comprobar el mensaje. Inténtalo de nuevo.", 503)
    return r.cuerpo


_transporte: list[Bajar] = [_bajar]
_certificados: dict[str, tuple[int, int]] = {}


def usar_transporte(bajar: Bajar | None) -> None:
    """Solo para pruebas: nada sale a internet."""
    _transporte[:] = [bajar or _bajar]
    _certificados.clear()


def _de_amazon(url: str) -> bool:
    p = urlsplit(url or "")
    try:
        puerto = p.port
    except ValueError:
        return False
    return p.scheme == "https" and bool(_HOST.fullmatch(p.netloc)) and puerto is None


# ---- certificado (DER) y firma -----------------------------------------------------------------------------------


def _nodo(datos: bytes, i: int) -> tuple[int, int, int]:
    """(etiqueta, inicio, fin) del elemento DER que empieza en `i`."""
    etiqueta, largo, i = datos[i], datos[i + 1], i + 2
    if largo & 0x80:
        cuantos = largo & 0x7F
        if not 1 <= cuantos <= 4:
            raise ValueError("largo DER")
        largo, i = int.from_bytes(datos[i : i + cuantos], "big"), i + cuantos
    if i + largo > len(datos):
        raise ValueError("DER cortado")
    return etiqueta, i, i + largo


def _hijos(datos: bytes, inicio: int, fin: int) -> list[tuple[int, int, int]]:
    salida = []
    while inicio < fin:
        nodo = _nodo(datos, inicio)
        salida.append(nodo)
        inicio = nodo[2]
    return salida


def _fecha_der(datos: bytes, nodo: tuple[int, int, int]) -> datetime:
    texto = datos[nodo[1] : nodo[2]].decode("ascii")
    return datetime.strptime(texto.replace("Z", "+0000"), "%y%m%d%H%M%S%z" if nodo[0] == 0x17 else "%Y%m%d%H%M%S%z")


def llave_publica(pem: bytes) -> tuple[int, int]:
    """(módulo, exponente) del certificado, si es RSA de 2048 bits o más y está vigente."""
    m = re.search(rb"-----BEGIN CERTIFICATE-----(.+?)-----END CERTIFICATE-----", pem, re.DOTALL)
    if m is None:
        raise ValueError("sin certificado")
    der = base64.b64decode(m.group(1))
    tbs = _hijos(der, *_nodo(der, 0)[1:])[0]
    campos = _hijos(der, tbs[1], tbs[2])
    if campos[0][0] == 0xA0:  # versión, opcional
        campos = campos[1:]
    _, _, _, vigencia, _, llave = campos[:6]
    desde, hasta = (_fecha_der(der, n) for n in _hijos(der, vigencia[1], vigencia[2]))
    if not desde <= datetime.now(tz=desde.tzinfo) <= hasta:  # la hora real, no la del reloj de pruebas
        raise ValueError("certificado vencido")
    algoritmo, bits = _hijos(der, llave[1], llave[2])
    if der[slice(*_hijos(der, algoritmo[1], algoritmo[2])[0][1:])] != _RSA:
        raise ValueError("no es RSA")
    numeros = _hijos(der, *_nodo(der, bits[1] + 1)[1:])  # el primer byte dice cuántos bits sobran
    n, e = (int.from_bytes(der[a:b], "big") for _, a, b in numeros)
    if n.bit_length() < 2048:
        raise ValueError("llave corta")
    return n, e


def firma_valida(n: int, e: int, firma: bytes, mensaje: bytes) -> bool:
    largo = (n.bit_length() + 7) // 8
    if len(firma) != largo or int.from_bytes(firma, "big") >= n:
        return False
    fin = _SHA256 + hashlib.sha256(mensaje).digest()
    esperado = b"\x00\x01" + b"\xff" * (largo - len(fin) - 3) + b"\x00" + fin
    return hmac.compare_digest(pow(int.from_bytes(firma, "big"), e, n).to_bytes(largo, "big"), esperado)


def texto_firmado(m: dict[str, Any]) -> bytes:
    return "".join(f"{k}\n{m[k]}\n" for k in _CAMPOS[m["Type"]] if m.get(k) is not None).encode("utf-8")


def _rechazar() -> ErrorClover:
    return ErrorClover("FIRMA_INVALIDA", "El mensaje no viene firmado por Amazon SNS.", 401)


def verificar(cuerpo: bytes) -> dict[str, Any]:
    tema = config_avisos().ses_tema_avisos
    if not tema:
        raise ErrorClover("REBOTES_NO_CONFIGURADOS", "Todavía no recibimos rebotes de correo.", 503)
    try:
        m = json.loads(cuerpo)
        url = str(m["SigningCertURL"])
        firma = base64.b64decode(m["Signature"], validate=True)
        momento = datetime.fromisoformat(str(m["Timestamp"]).replace("Z", "+00:00"))
        # El tema se mira antes de bajar nada: un extraño no puede hacernos pedir certificados.
        bien = (
            m["Type"] in _CAMPOS
            and hmac.compare_digest(str(m["TopicArn"]).encode(), tema.encode())
            and str(m["SignatureVersion"]) == "2"
            and _de_amazon(url)
            and url.endswith(".pem")
            and abs(reloj.ahora() - momento) <= VENTANA
            and 0 < len(str(m["MessageId"])) <= 64
        )
    except (ValueError, KeyError, TypeError, AttributeError, binascii.Error) as error:
        raise _rechazar() from error
    if not bien:
        raise _rechazar()
    if url not in _certificados:
        try:
            _certificados[url] = llave_publica(_transporte[0](url))
        except (ValueError, IndexError, OSError) as error:
            raise ErrorClover(
                "SNS_NO_DISPONIBLE", "No pudimos comprobar el mensaje. Inténtalo de nuevo.", 503
            ) from error
    if not firma_valida(*_certificados[url], firma, texto_firmado(m)):
        raise _rechazar()
    return m


# ---- qué se hace con cada mensaje --------------------------------------------------------------------------------


def _correos(lista: Any) -> list[str]:
    return [str(d["emailAddress"]).strip().lower() for d in lista or [] if d.get("emailAddress")]


def _de_ses(db: Session, aviso: dict[str, Any]) -> str:
    tipo = str(aviso.get("notificationType") or aviso.get("eventType") or "")
    envio = str((aviso.get("mail") or {}).get("messageId") or "")
    if tipo == "Bounce":
        b = aviso.get("bounce") or {}
        definitivo = b.get("bounceType") == "Permanent"
        detalle = f"{b.get('bounceType')}/{b.get('bounceSubType')}"
        for correo in _correos(b.get("bouncedRecipients")):
            rebotes.registrar(db, correo, MotivoBloqueo.REBOTE, detalle, definitivo)
        rebotes.marcar_envio(db, envio, f"rebote {detalle}")
        return "rebote"
    if tipo == "Complaint":
        q = aviso.get("complaint") or {}
        for correo in _correos(q.get("complainedRecipients")):
            rebotes.registrar(db, correo, MotivoBloqueo.QUEJA, str(q.get("complaintFeedbackType") or "queja"))
        return "queja"
    if tipo == "Delivery":
        for correo in (aviso.get("delivery") or {}).get("recipients") or []:
            rebotes.recibido(db, str(correo))
        return "entregado"
    return "sin_efecto"


def recibir(db: Session, cuerpo: bytes) -> str:
    """Verifica y aplica un mensaje de SNS. Hace commit. Devuelve qué pasó."""
    m = verificar(cuerpo)
    nuevo = db.scalar(
        insert(AvisoSns)
        .values(mensaje_id=m["MessageId"], tipo=m["Type"], recibido_en=reloj.ahora())
        .on_conflict_do_nothing(index_elements=["mensaje_id"])
        .returning(AvisoSns.mensaje_id)
    )
    if nuevo is None:
        db.commit()
        return "repetido"
    efecto = "sin_efecto"
    if m["Type"] == "SubscriptionConfirmation":
        if not _de_amazon(str(m.get("SubscribeURL"))):
            raise _rechazar()
        try:
            _transporte[0](str(m["SubscribeURL"]))
        except OSError as error:
            raise ErrorClover("SNS_NO_DISPONIBLE", "No pudimos confirmar la suscripción.", 503) from error
        efecto = "suscrito"
    elif m["Type"] == "Notification":
        try:
            aviso = json.loads(m["Message"])
        except ValueError:
            aviso = None  # el mensaje de prueba que manda SES al conectar el tema no es JSON
        if isinstance(aviso, dict):
            efecto = _de_ses(db, aviso)
    db.commit()
    log.info("sns_recibido", tipo=m["Type"], efecto=efecto)
    return efecto
