"""Utilidades de seguridad: tokens opacos, huellas y firmas.

- Los tokens de sesión y de reserva son aleatorios (secrets) y en la base solo se guarda su SHA-256.
- Los códigos de un solo uso se guardan con HMAC (no en claro).
- La pasarela simulada firma sus notificaciones con HMAC-SHA256.
"""

import hashlib
import hmac
import secrets
import string

ALFABETO_CODIGO = "".join(c for c in string.ascii_uppercase + string.digits if c not in "0O1IL")


def token_opaco(bytes_: int = 32) -> str:
    return secrets.token_urlsafe(bytes_)


def huella(valor: str) -> str:
    return hashlib.sha256(valor.encode("utf-8")).hexdigest()


def huella_con_secreto(valor: str, secreto: str) -> str:
    return hmac.new(secreto.encode("utf-8"), valor.encode("utf-8"), hashlib.sha256).hexdigest()


def comparar(a: str, b: str) -> bool:
    return hmac.compare_digest(a, b)


def codigo_numerico(cifras: int = 6) -> str:
    return "".join(secrets.choice(string.digits) for _ in range(cifras))


def codigo_alfanumerico(largo: int = 4) -> str:
    """Letras y números sin caracteres que se confunden (0/O, 1/I/L)."""
    return "".join(secrets.choice(ALFABETO_CODIGO) for _ in range(largo))


def firmar(cuerpo: bytes, secreto: str) -> str:
    return hmac.new(secreto.encode("utf-8"), cuerpo, hashlib.sha256).hexdigest()


def firma_valida(cuerpo: bytes, firma: str, secreto: str) -> bool:
    return hmac.compare_digest(firmar(cuerpo, secreto), firma or "")
