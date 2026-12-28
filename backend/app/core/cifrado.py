"""Cifrado autenticado (AES-256-GCM) para lo poco que hay que poder leer después: hoy, el número de la cuenta bancaria.

    leer_llavero(texto) -> dict[id, clave]              «base64,base64» o «id:base64»; la primera cifra, todas abren
    cifrar(llavero, texto, ligado_a) -> Cifrado         con la primera clave
    descifrar(llavero, cifrado, ligado_a) -> str        lanza `NoAbre` si falta la clave o alguien lo cambió

`ligado_a` no se guarda cifrado pero sí queda autenticado: un número puesto en la fila de otra persona no abre.
"""

import base64
import binascii
import hashlib
import re
import secrets
from dataclasses import dataclass

from Cryptodome.Cipher import AES

_ID = re.compile(r"[a-z0-9-]{1,16}")
_SELLO = 16


class NoAbre(Exception):
    """No dice por qué ni qué: el detalle sería una pista."""


@dataclass(frozen=True)
class Cifrado:
    clave_id: str
    nonce: bytes
    datos: bytes  # con el sello de autenticidad al final


def leer_llavero(texto: str) -> dict[str, bytes]:
    """Lanza ValueError si algo no sirve, sin repetir lo que venía."""
    claves: dict[str, bytes] = {}
    for parte in (p.strip() for p in texto.split(",") if p.strip()):
        id_, _, valor = parte.rpartition(":")
        try:
            clave = base64.b64decode(valor + "=" * (-len(valor) % 4), validate=True)
        except (binascii.Error, ValueError):
            clave = b""
        id_ = id_ or f"k{hashlib.sha256(clave).hexdigest()[:8]}"
        if not _ID.fullmatch(id_) or len(clave) != 32:
            raise ValueError("cada clave son 32 bytes al azar en base64, con su id adelante si quieres (id:base64)")
        if id_ in claves:
            raise ValueError("hay dos claves con el mismo id")
        claves[id_] = clave
    if not claves:
        raise ValueError("falta la clave")
    return claves


def cifrar(llavero: dict[str, bytes], texto: str, ligado_a: str) -> Cifrado:
    clave_id, clave = next(iter(llavero.items()))
    nonce = secrets.token_bytes(12)
    aes = AES.new(clave, AES.MODE_GCM, nonce=nonce, mac_len=_SELLO)
    aes.update(ligado_a.encode())
    datos, sello = aes.encrypt_and_digest(texto.encode())
    return Cifrado(clave_id, nonce, datos + sello)


def descifrar(llavero: dict[str, bytes], cifrado: Cifrado, ligado_a: str) -> str:
    clave = llavero.get(cifrado.clave_id)
    if clave is None:
        raise NoAbre
    aes = AES.new(clave, AES.MODE_GCM, nonce=cifrado.nonce, mac_len=_SELLO)
    aes.update(ligado_a.encode())
    try:
        return aes.decrypt_and_verify(cifrado.datos[:-_SELLO], cifrado.datos[-_SELLO:]).decode()
    except ValueError as e:
        raise NoAbre from e
