r"""Examen del número al azar propio: 10 criterios, un punto cada uno. Sin medias notas.

    .venv\Scripts\python -m scripts.calificar_azar              con el faro de verdad (alrededor de un minuto)
    .venv\Scripts\python -m scripts.calificar_azar --sin-red    sin el faro en vivo: el criterio 7 queda sin nota

1 a 4 miran los números con un millón de sorteos simulados sobre la fórmula de verdad; 5 a 10, que nadie pueda
adelantarlo, cambiarlo ni callarlo. Para que un 10 valga, el mismo examen reprueba a cuatro generadores malos a
propósito: si alguno pasa, el examen no sirve y no hay nota.

Es un examen nuestro. No reemplaza la certificación de un laboratorio (docs/numero-aleatorio-en-produccion.md).
"""

import argparse
import copy
import hashlib
import json
import math
import os
import secrets
import shutil
import subprocess
import sys
import time
from collections.abc import Callable
from concurrent.futures import ProcessPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np

from app.modulos.transparencia.adaptadores import faro
from app.modulos.transparencia.adaptadores.azar_propio import GeneradorPropio, numero_de

SORTEOS = 1_000_000
# Cada prueba falla por pura mala suerte 1 vez en 100.000. Con unas 60 pruebas, un generador perfecto reprueba 1 de
# cada 1.700 exámenes; uno malo da valores de 0,000000 y no se salva.
MINIMO = 1e-5
FIRMA_1000 = "b44679b9a59af2ec876b1a6b1ad52ea9b1615fc3982b19576350f93447cb1125e342b73a8dd2bacbe47e4b6b63ed5e39"
AZAR_1000 = "fe290beca10872ef2fb164d2aa4442de4566183ec51c56ff3cd603d930e54fdd"

Nota = tuple[bool, str]
Generador = Callable[[str, str], int]


# ---- estadística (sin bibliotecas aparte) ---------------------------------------------------------------------------


def p_chi(x: float, grados: int) -> float:
    """Probabilidad de un chi-cuadrado igual o mayor (gamma incompleta: serie o fracción continua)."""
    a, z = grados / 2, x / 2
    if z <= 0:
        return 1.0
    frente = math.exp(-z + a * math.log(z) - math.lgamma(a))
    if z < a + 1:
        suma = termino = 1 / a
        n = a
        while abs(termino) > abs(suma) * 1e-15:
            n += 1
            termino *= z / n
            suma += termino
        return max(0.0, 1 - suma * frente)
    b = z + 1 - a
    c, d = 1e300, 1 / b
    h = d
    for i in range(1, 100_000):
        an = -i * (i - a)
        b += 2
        d = 1 / (an * d + b)
        c = b + an / c
        h *= d * c
        if abs(d * c - 1) < 1e-15:
            break
    return min(1.0, frente * h)


def p_normal(z: float) -> float:
    return math.erfc(abs(z) / math.sqrt(2))


def chi(conteos: np.ndarray) -> float:
    """De los dos lados: demasiado disparejo reprueba, y demasiado parejo (inventado a mano) también."""
    esperado = conteos.sum() / conteos.size
    p = p_chi(float(((conteos - esperado) ** 2).sum() / esperado), conteos.size - 1)
    return min(1.0, 2 * min(p, 1 - p))


# ---- 1 a 4: los números ---------------------------------------------------------------------------------------------


def sacar(generador: Generador, cuantos: int, rng: np.random.Generator | None = None) -> np.ndarray:
    """Los 32 bytes de cada número, como saldrían de rifas y rondas distintas."""
    azar = rng.bytes(32 * cuantos) if rng else secrets.token_bytes(32 * cuantos)
    lista = hashlib.sha256(b"lista sellada").hexdigest()
    crudo = b"".join(
        generador(f"RF-{i:05d}|1|{lista}|{35_000_000 + i}", azar[32 * i : 32 * i + 32].hex()).to_bytes(32, "big")
        for i in range(cuantos)
    )
    return np.frombuffer(crudo, dtype=np.uint8).reshape(-1, 32)


def ultimas(b: np.ndarray, modulo: int) -> np.ndarray:
    """número % módulo, igual que el sorteo."""
    r = np.zeros(len(b), dtype=np.int64)
    for col in range(32):
        r = (r * 256 + b[:, col]) % modulo
    return r


def parejo(b: np.ndarray) -> dict[str, float]:
    ps = {}
    for tamano in (100, 1_000, 10_000, 100_000):
        ps[f"boletos {tamano}"] = chi(np.bincount(ultimas(b, tamano), minlength=tamano))
    n = ultimas(b, 100_000)
    for cifra in range(5):
        ps[f"cifra {cifra + 1}"] = chi(np.bincount(n // 10**cifra % 10, minlength=10))
    return ps


def sin_memoria(b: np.ndarray) -> dict[str, float]:
    n = ultimas(b, 10_000)
    u = n - n.mean()
    ps = {}
    for salto in range(1, 6):
        r = float((u[:-salto] * u[salto:]).mean() / u.var())
        ps[f"parecido al de {salto} antes"] = p_normal(r * math.sqrt(len(u)))
    alto = n >= 5_000
    n1, n2 = int(alto.sum()), int((~alto).sum())
    rachas = 1 + int((alto[1:] != alto[:-1]).sum())
    media = 1 + 2 * n1 * n2 / (n1 + n2)
    ps["rachas"] = p_normal((rachas - media) / math.sqrt((media - 1) * (media - 2) / (n1 + n2 - 1)))
    pares = n[: len(n) // 2 * 2].reshape(-1, 2)
    ps["pares seguidos"] = chi(np.bincount(pares[:, 0] % 100 * 100 + pares[:, 1] % 100, minlength=10_000))
    iguales, m = int((n[1:] == n[:-1]).sum()), len(n) - 1
    ps["repetidos seguidos"] = p_normal((iguales - m / 10_000) / math.sqrt(m / 10_000))
    return ps


def reparto(b: np.ndarray) -> tuple[dict[str, float], float]:
    """Kolmogorov-Smirnov sobre el número entero, bits y entropía de los bytes."""
    u = np.sort(b[:, :8].astype(np.float64) @ (256.0 ** -np.arange(1, 9)))
    n = len(u)
    d = max(float((np.arange(1, n + 1) / n - u).max()), float((u - np.arange(n) / n).max()))
    x = d * (math.sqrt(n) + 0.12 + 0.11 / math.sqrt(n))
    ks = min(1.0, max(0.0, 2 * sum((-1) ** (k - 1) * math.exp(-2 * k * k * x * x) for k in range(1, 101))))
    unos = int(np.unpackbits(b).sum())
    total = b.size * 8
    conteos = np.bincount(b.ravel(), minlength=256)
    f = conteos / conteos.sum()
    entropia = float(-(f[f > 0] * np.log2(f[f > 0])).sum())
    return {
        "Kolmogorov-Smirnov": ks,
        "unos y ceros": p_normal((unos - total / 2) / math.sqrt(total / 4)),
        "bytes": chi(conteos),
    }, entropia


def avalancha(generador: Generador, casos: int = 20_000) -> dict[str, float]:
    """Cambiar un solo bit del faro o una letra de la semilla debe cambiar la mitad de los 256 bits."""
    lista = hashlib.sha256(b"lista sellada").hexdigest()
    ps = {}
    for nombre in ("faro", "semilla"):
        cambios = np.zeros(256, dtype=np.int64)
        for i in range(casos):
            valor, semilla = secrets.token_bytes(32), f"RF-{i:05d}|1|{lista}|{35_000_000 + i}"
            otro, otra = valor, semilla
            if nombre == "faro":
                bit = secrets.randbelow(256)
                otro = (int.from_bytes(valor, "big") ^ (1 << bit)).to_bytes(32, "big")
            else:
                otra = f"RF-{i + 1:05d}|1|{lista}|{35_000_000 + i}"
            dif = (generador(semilla, valor.hex()) ^ generador(otra, otro.hex())) & (2**256 - 1)
            cambios += np.unpackbits(np.frombuffer(dif.to_bytes(32, "big"), dtype=np.uint8))
        z = (cambios - casos / 2) / math.sqrt(casos / 4)
        ps[f"cambios por {nombre}"] = p_chi(float((z**2).sum()), 256)
        ps[f"el bit que menos cambia ({nombre})"] = min(1.0, 256 * p_normal(float(np.abs(z).max())))
    return ps


def numeros(generador: Generador, cuantos: int, rng: np.random.Generator | None = None) -> dict[str, Nota]:
    b = sacar(generador, cuantos, rng)

    def nota(ps: dict[str, float], extra: str = "", bien: bool = True) -> Nota:
        peor = min(ps, key=lambda k: ps[k])
        return bien and ps[peor] >= MINIMO, f"{len(ps)} pruebas; la más baja, «{peor}», p = {ps[peor]:.6f}{extra}"

    ks, entropia = reparto(b)
    piso = 8 - 255 / (2 * math.log(2) * b.size) * 2  # el doble de lo que baja por ser una muestra
    return {
        "1. Todos los boletos tienen la misma oportunidad": nota(parejo(b)),
        "2. Un sorteo no dice nada del siguiente": nota(sin_memoria(b)),
        "3. Reparto y entropía": nota(ks, f"; entropía {entropia:.6f} de 8", entropia >= piso),
        "4. Un cambio mínimo cambia todo": nota(avalancha(generador)),
    }


# Malos a propósito: el examen tiene que reprobarlos.
def _malo_modulo(s: str, a: str) -> int:
    """Toma solo 16 bits: unos boletos salen más que otros."""
    return numero_de(s, a) % 65_536


def _malo_contador(s: str, a: str) -> int:
    """Suma un paso fijo a la ronda: se ve regado, pero el siguiente se adivina."""
    return int(s.rsplit("|", 1)[1]) * 0x9E3779B97F4A7C15F39CC0605CEDC8341082276BF3A27251F86C6A11D0C18E95 % 2**256


def _malo_bit(s: str, a: str) -> int:
    """Un bit de 256 sale en 1 el 51 % de las veces."""
    n = numero_de(s, a)
    return n | 1 if (n >> 200) % 50 == 0 else n


def _malo_sin_faro(s: str, a: str) -> int:
    """No usa el faro: sale solo de datos que Clover conoce antes."""
    return numero_de(s, "")


MALOS = {
    "solo 16 bits": _malo_modulo,
    "un contador": _malo_contador,
    "un bit cargado": _malo_bit,
    "sin el faro": _malo_sin_faro,
}


# ---- 5 a 10: que nadie lo adelante, lo cambie ni lo calle ------------------------------------------------------------


class _Bajar:
    """Pone otro `faro.bajar` mientras dura el bloque."""

    def __init__(self, f: Callable[[str, float], bytes]) -> None:
        self.f = f

    def __enter__(self) -> None:
        faro.olvidar()
        self.antes = faro.bajar
        faro.bajar = self.f

    def __exit__(self, *_: object) -> None:
        faro.bajar = self.antes
        faro.olvidar()


def _contesta(r: Any) -> bytes:
    return r if isinstance(r, bytes) else json.dumps(r).encode()


BUENA = {"round": 1000, "signature": FIRMA_1000, "randomness": AZAR_1000}
BASE = "RF-00001|1|" + "ab" * 32


def nadie_lo_sabe_antes() -> Nota:
    g = GeneradorPropio()
    problemas = []
    preguntas: list[str] = []

    def espia(url: str, _e: float) -> bytes:
        preguntas.append(url)
        return _contesta(BUENA)

    for segundos in range(1, 2_000, 7):
        hora = datetime.now(UTC) + timedelta(seconds=segundos + 5)
        ronda = faro.ronda_despues_de(hora)
        if not hora < faro.hora_de(ronda) <= hora + faro.CADA:
            problemas.append("la ronda no es la primera después de la hora")
    futura = g.sembrar(BASE, datetime.now(UTC) + timedelta(minutes=5))
    with _Bajar(espia):
        if g.consultar(g.solicitar(futura, {}).ref, futura, datetime.now(UTC), {}) is not None or preguntas:
            problemas.append("dio un número antes de la hora")
        # Un servidor que adelante una ronda vieja haciéndola pasar por la del sorteo.
        pasada = g.sembrar(BASE, datetime.now(UTC) - timedelta(minutes=5))
        if g.consultar(g.solicitar(pasada, {}).ref, pasada, datetime.now(UTC), {}) is not None:
            problemas.append("aceptó una ronda que no era la suya")
    # Quien arma no puede escoger: a la misma hora, la misma semilla, corra cuando corra.
    hora = datetime.now(UTC) + timedelta(hours=3)
    if len({g.sembrar(BASE, hora) for _ in range(100)}) != 1:
        problemas.append("la semilla cambia de una vez a otra")
    return not problemas, "; ".join(problemas) or "la hora fija la ronda y antes de ella no hay número"


def nadie_lo_cambia() -> Nota:
    g = GeneradorPropio()
    semilla = f"{BASE}|1000"
    with _Bajar(lambda _u, _e: _contesta(BUENA)):
        r = g.consultar(g.solicitar(semilla, {}).ref, semilla, datetime.now(UTC), {})
    if r is None or not g.verificar(r.numero, r.prueba):
        return False, "la prueba buena no pasó"
    intentos = pasaron = 0
    for _ in range(200):
        p = copy.deepcopy(r.prueba)
        clave = secrets.choice(["semilla", "firma", "aleatoriedad", "faro", "version", "tipo"])
        texto = p[clave]
        i = secrets.randbelow(len(texto))
        p[clave] = texto[:i] + ("0" if texto[i] != "0" else "1") + texto[i + 1 :]
        intentos += 1
        pasaron += g.verificar(r.numero, p)
    for cambio in ({"ronda": 1001}, {"ronda": "1000"}, {"ronda": 1001, "semilla": f"{BASE}|1001"}):
        intentos += 1
        pasaron += g.verificar(r.numero, {**r.prueba, **cambio})
    for bit in range(256):
        intentos += 1
        pasaron += g.verificar(r.numero ^ (1 << bit), r.prueba)
    return pasaron == 0, f"{intentos} pruebas cambiadas, {pasaron} aceptadas"


def faro_de_verdad(con_red: bool) -> Nota:
    faro.firma_valida.cache_clear()
    if not faro.firma_valida(1000, FIRMA_1000) or faro.Ronda(1000, FIRMA_1000).aleatoriedad != AZAR_1000:
        return False, "no reconoce una firma buena"
    falsas = sum(faro.firma_valida(n, FIRMA_1000) for n in (999, 1001, 2000))
    falsas += sum(faro.firma_valida(1000, secrets.token_hex(48)) for _ in range(20))
    if falsas:
        return False, f"aceptó {falsas} firmas falsas"
    if not con_red:
        return False, "sin red no se puede calificar"
    vivas = 0
    for servidor in faro.SERVIDORES:
        ronda = faro._de_un_servidor(servidor, "latest")
        vivas += ronda is not None and abs((datetime.now(UTC) - faro.hora_de(ronda.numero)).total_seconds()) < 30
    return vivas >= 2, f"{vivas} de {len(faro.SERVIDORES)} servidores dieron la ronda de ahora, bien firmada"


def aguanta_fallas() -> Nota:
    s = faro.SERVIDORES
    semilla = f"{BASE}|1000"
    g = GeneradorPropio()
    ref = g.solicitar(semilla, {}).ref
    bueno = numero_de(semilla, AZAR_1000)

    def lento(_u: str) -> Any:
        time.sleep(8)
        return BUENA

    def caido(_u: str) -> Any:
        raise TimeoutError

    def mentiroso(_u: str) -> Any:
        """Astuto: el valor sí corresponde a su firma inventada. Solo se nota al comprobar la firma."""
        firma = secrets.token_hex(48)
        return {"round": 1000, "signature": firma, "randomness": faro.Ronda(1000, firma).aleatoriedad}

    malos: dict[str, Callable[[str], Any]] = {
        "caído": caido,
        "firma falsa": mentiroso,
        "otra ronda": lambda _u: {**BUENA, "round": 999},
        "valor cambiado": lambda _u: {**BUENA, "randomness": "00" * 32},
        "basura": lambda _u: b"\xff<html>",
        "vacío": lambda _u: b"",
        "lista": lambda _u: [1, 2],
        "lento": lento,
    }
    problemas = []
    for nombre, malo in malos.items():
        for quien in (None, s[3]):  # todos malos; o solo el último es bueno
            t = time.monotonic()
            with _Bajar(
                lambda u, _e, malo=malo, quien=quien: _contesta(BUENA if quien and u.startswith(quien) else malo(u))
            ):
                r = g.consultar(ref, semilla, datetime.now(UTC), {})
            if (r.numero if r else None) != (bueno if quien else None):
                problemas.append(f"{nombre}: {'no siguió' if quien else 'dio un número'}")
            if time.monotonic() - t > faro.ESPERA_TOTAL + 1:
                problemas.append(f"{nombre}: esperó demasiado")
    t = time.monotonic()
    with _Bajar(lambda u, _e: _contesta(lento(u))):
        for i in range(50):  # cincuenta rifas a la misma hora con el faro caído
            otra = f"RF-{i:05d}|1|{'ab' * 32}|1000"
            if g.consultar(g.solicitar(otra, {}).ref, otra, datetime.now(UTC), {}) is not None:
                problemas.append("dio un número con el faro caído")
    if time.monotonic() - t > 2 * faro.ESPERA_TOTAL + 1:
        problemas.append("cincuenta rifas a la misma hora hicieron fila")
    return not problemas, "; ".join(problemas) or (
        f"{len(malos)} fallas distintas: sin un servidor bueno no hay número, y con uno solo sale el mismo; "
        "50 rifas a la misma hora no hacen fila"
    )


def otro_lenguaje(cuantos: int = 20_000) -> Nota:
    node = shutil.which("node")
    if node is None:
        return False, "falta Node para repetir la cuenta en otro lenguaje"
    lista = hashlib.sha256(b"x").hexdigest()
    casos = [(f"RF-{i:05d}|1|{lista}|{35_000_000 + i}", secrets.token_hex(32)) for i in range(cuantos)]
    guion = Path(__file__).with_name("comprobar_sorteo.mjs")
    salida = subprocess.run(  # noqa: S603 (programa y argumentos fijos)
        [node, str(guion), "--lote"],
        input="\n".join("\t".join(c) for c in casos).encode(),
        capture_output=True,
        timeout=60,
        check=True,
    ).stdout.split()
    iguales = sum(int(x) == numero_de(*c) for x, c in zip(salida, casos, strict=True))
    return iguales == cuantos, f"{iguales} de {cuantos} números iguales, calculados aparte en JavaScript"


def punta_a_punta() -> Nota:
    r = subprocess.run(
        [sys.executable, "-m", "pytest", "-qq", "-p", "no:cacheprovider", "tests/transparencia/test_azar_propio.py"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=600,
        env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        cwd=Path(__file__).parents[1],
    )
    pasaron, fallaron = r.stdout.count("."), r.stdout.count("FAILED") + r.stdout.count("ERROR")
    detalle = f"{pasaron} pruebas" if r.returncode == 0 else f"{fallaron} pruebas fallaron"
    return r.returncode == 0, f"sorteos completos de 100, 1.000, 10.000 y 100.000 boletos en la base: {detalle}"


def main() -> int:
    a = argparse.ArgumentParser(description="Examen del número al azar propio")
    a.add_argument("--sin-red", action="store_true")
    a.add_argument("--sorteos", type=int, default=SORTEOS)
    op = a.parse_args()
    empezo = time.monotonic()
    with ProcessPoolExecutor(max_workers=5) as grupo:  # cada criterio aparte: ninguno ve lo que cambia otro
        los_numeros = grupo.submit(numeros, numero_de, op.sorteos)
        de_los_malos = {nombre: grupo.submit(numeros, malo, 200_000) for nombre, malo in MALOS.items()}
        resto = {
            "5. Nadie lo sabe antes de la hora": grupo.submit(nadie_lo_sabe_antes),
            "6. Cambiar cualquier pieza se nota": grupo.submit(nadie_lo_cambia),
            "7. El faro es el de verdad": grupo.submit(faro_de_verdad, not op.sin_red),
            "8. Aguanta fallas sin cambiar el número": grupo.submit(aguanta_fallas),
            "9. Otro programa llega al mismo número": grupo.submit(otro_lenguaje),
            "10. El sorteo completo": grupo.submit(punta_a_punta),
        }
        notas = los_numeros.result()
        for nombre, f in resto.items():
            try:
                notas[nombre] = f.result()
            except Exception as e:  # si revienta, reprueba: no se queda sin nota
                notas[nombre] = (False, f"se cayó: {type(e).__name__}")
        malos = {nombre: f.result() for nombre, f in de_los_malos.items()}
    for nombre, (bien, detalle) in notas.items():
        print(f"{'BIEN' if bien else 'MAL '}  {nombre}\n      {detalle}")
    print("\nGeneradores malos a propósito (el examen debe reprobarlos):")
    sirve = True
    for nombre, sus_notas in malos.items():
        fallas = [k.split(".")[0] for k, (bien, _) in sus_notas.items() if not bien]
        sirve = sirve and bool(fallas)
        print(f"      {nombre}: {'reprueba ' + ', '.join(fallas) if fallas else 'PASÓ: el examen no sirve'}")
    puntos = sum(bien for bien, _ in notas.values())
    print(f"\nNOTA: {puntos}/10{'' if sirve else ' (sin valor: un generador malo pasó)'}", end=" ")
    print(f"· {time.monotonic() - empezo:.0f} segundos")
    return 0 if puntos == 10 and sirve else 1


if __name__ == "__main__":
    sys.exit(main())
