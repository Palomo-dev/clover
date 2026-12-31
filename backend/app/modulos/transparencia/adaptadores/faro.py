"""Faro público de azar: la red «quicknet» de drand (League of Entropy), que publica un valor firmado cada 3 segundos.

Lo firman entre muchas organizaciones independientes: ninguna sola puede adelantarlo ni escogerlo, y cada ronda tiene
una única firma posible. Aquí no se le cree a quien lo entrega: se piden varias copias y la firma se comprueba con la
clave de la red, escrita abajo. Un servidor que mienta queda descartado.

    ronda_despues_de(instante) -> int     la primera ronda que sale después de ese instante
    hora_de(ronda) -> datetime
    pedir(ronda) -> Ronda | None          None: todavía no sale o nadie respondió bien
    firma_valida(ronda, firma) -> bool    BLS sobre BLS12-381, esquema `bls-unchained-g1-rfc9380`

Lo único que sale de Clover es el número de la ronda. Documentación: https://docs.drand.love
"""

import hashlib
import json
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from concurrent.futures import TimeoutError as SinTiempo
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from typing import Any

import structlog

log = structlog.get_logger("transparencia")

RED = "52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971"
CLAVE_PUBLICA = (
    "83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d106451"
    "0d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a"
)
INICIO = datetime.fromtimestamp(1692803367, UTC)
CADA = timedelta(seconds=3)
SERVIDORES = ("https://api.drand.sh", "https://drand.cloudflare.com", "https://api2.drand.sh", "https://api3.drand.sh")
ESPERA_SERVIDOR = 4.0
ESPERA_TOTAL = 6.0
_DST = b"BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_"
_MAXIMO = 4096
_RECORDAR = 256  # rondas
_CALLADO = 3.0  # segundos sin volver a preguntar por una ronda que nadie contestó


@dataclass(frozen=True)
class Ronda:
    numero: int
    firma: str  # 48 bytes en hexadecimal

    @property
    def aleatoriedad(self) -> str:
        return hashlib.sha256(bytes.fromhex(self.firma)).hexdigest()


def ronda_despues_de(instante: datetime) -> int:
    pasadas = (instante - INICIO) // CADA
    if pasadas < 0:
        raise ValueError("el faro no existía en esa fecha")
    return pasadas + 2


def hora_de(ronda: int) -> datetime:
    return INICIO + CADA * (ronda - 1)


def direccion(ronda: int | str, servidor: str = SERVIDORES[0]) -> str:
    return f"{servidor}/{RED}/public/{ronda}"


# ---- la firma -------------------------------------------------------------------------------------------------------


@lru_cache(maxsize=512)
def firma_valida(ronda: int, firma: str) -> bool:
    """e(firma, G2) == e(H(ronda), clave). Unas décimas de segundo; las repetidas salen de la memoria."""
    try:
        datos = bytes.fromhex(firma)
    except (TypeError, ValueError):
        return False
    if len(datos) != 48 or datos.hex() != firma or not 0 < ronda < 2**64:
        return False
    # Se importan aquí: solo hacen falta cuando hay un sorteo con número al azar.
    from py_ecc.bls.hash_to_curve import hash_to_G1
    from py_ecc.bls.point_compression import decompress_G1, decompress_G2
    from py_ecc.optimized_bls12_381 import FQ12, G2, curve_order, final_exponentiate, is_inf, multiply, neg, pairing

    clave = bytes.fromhex(CLAVE_PUBLICA)
    try:
        punto = decompress_G1(int.from_bytes(datos, "big"))  # type: ignore[arg-type]
    except ValueError:
        return False
    if is_inf(punto) or not is_inf(multiply(punto, curve_order)):
        return False
    publica = decompress_G2((int.from_bytes(clave[:48], "big"), int.from_bytes(clave[48:], "big")))  # type: ignore[arg-type]
    mensaje = hash_to_G1(hashlib.sha256(ronda.to_bytes(8, "big")).digest(), _DST, hashlib.sha256)
    juntos = pairing(neg(G2), punto, False) * pairing(publica, mensaje, False)
    return bool(final_exponentiate(juntos) == FQ12.one())


# ---- pedirla --------------------------------------------------------------------------------------------------------


def _bajar(url: str, espera: float) -> bytes:
    peticion = urllib.request.Request(url, headers={"User-Agent": "lector-de-azar/1.0", "Accept": "application/json"})  # noqa: S310
    with urllib.request.urlopen(peticion, timeout=espera) as r:  # noqa: S310 (direcciones fijas, todas https)
        return bytes(r.read(_MAXIMO))


# Las pruebas ponen aquí el suyo: nunca tocan la red.
bajar: Callable[[str, float], bytes] = _bajar


def _de_un_servidor(servidor: str, cual: int | str) -> Ronda | None:
    try:
        r = json.loads(bajar(direccion(cual, servidor), ESPERA_SERVIDOR))
        ronda = Ronda(int(r["round"]), str(r["signature"]))
        bien = (cual in ("latest", ronda.numero)) and firma_valida(ronda.numero, ronda.firma)
        if bien and r.get("randomness", ronda.aleatoriedad) == ronda.aleatoriedad:
            return ronda
        log.warning("faro_respuesta_falsa", servidor=servidor, ronda=cual)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        log.info("faro_sin_respuesta", servidor=servidor, ronda=cual, falla=type(e).__name__)
    return None


_rondas: dict[int, Ronda] = {}
_calladas: dict[int, float] = {}


def olvidar() -> None:
    _rondas.clear()
    _calladas.clear()


def pedir(ronda: int) -> Ronda | None:
    """La ronda, bien firmada. Las rifas que juegan a la misma hora comparten ronda: se pide una sola vez, y si nadie
    contesta las demás no hacen fila para enterarse de lo mismo."""
    if ronda in _rondas:
        return _rondas[ronda]
    if time.monotonic() - _calladas.get(ronda, float("-inf")) < _CALLADO:
        return None
    llego = _preguntar(ronda)
    guardar: dict[int, Any] = _calladas if llego is None else _rondas
    if len(guardar) >= _RECORDAR:
        guardar.clear()
    guardar[ronda] = time.monotonic() if llego is None else llego
    return llego


def _preguntar(cual: int | str) -> Ronda | None:
    """Les pregunta a todos a la vez y se queda con la primera respuesta bien firmada: la firma es única por ronda, así
    que da igual quién conteste."""
    grupo = ThreadPoolExecutor(max_workers=len(SERVIDORES), thread_name_prefix="faro")
    try:
        for f in as_completed([grupo.submit(_de_un_servidor, s, cual) for s in SERVIDORES], timeout=ESPERA_TOTAL):
            ronda = f.result()
            if ronda is not None:
                return ronda
    except SinTiempo:
        log.warning("faro_sin_tiempo", ronda=cual)
    finally:
        grupo.shutdown(wait=False, cancel_futures=True)
    return None


def ultima() -> Ronda | None:
    return _preguntar("latest")
