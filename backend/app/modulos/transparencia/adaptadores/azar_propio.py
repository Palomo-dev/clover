"""Número al azar propio de Clover (30/12/2026). Nadie lo escoge, nadie lo sabe antes y cualquiera lo comprueba.

    número = SHA-256( «clover-azar-1» | rifa | intento | huella de la lista sellada | ronda | valor del faro )

1. Al armar el sorteo la semilla queda fija: la rifa, el intento, la huella de la lista de vendidos (ya sellada) y la
   ronda del faro público, que es la primera que sale DESPUÉS de la hora del sorteo. La ronda la da la hora, no quien
   arma ni el momento en que corre el trabajo.
2. A esa hora el faro (`faro.py`) publica un valor firmado que nadie conocía, tampoco Clover.
3. El número sale de juntar los dos. Con la lista, la hora y el faro cualquiera lo calcula sin pedirle nada a Clover.

A propósito Clover NO agrega un secreto suyo: quien guarda un secreto puede callarlo cuando el resultado no le gusta.
Por lo mismo, pedirlo otra vez da siempre el mismo número. `scripts/calificar_azar.py` lo pone a prueba.

El reloj de ensayo (fuera de producción) puede ir adelantado: el faro no puede dar una ronda que todavía no existe. Ahí
se toma la siguiente de verdad y la prueba queda marcada con `reloj_de_ensayo`; en producción esa marca no vale.
"""

import hashlib
import re
import time
from datetime import UTC, datetime
from typing import Any

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.transparencia.adaptadores import faro
from app.modulos.transparencia.adaptadores.azar_simulado import Respuesta, Solicitud

VERSION = "clover-azar-1"
TIPO = "FARO_PUBLICO"
DESFASE_MAXIMO = 30  # segundos entre el reloj del servidor y el del faro
_REF = re.compile(r"azar-(\d{1,12})-[0-9a-f]{40}")
_CADA_CUANTO_PROBAR = 60.0


def numero_de(semilla: str, aleatoriedad: str) -> int:
    """La fórmula completa. Entero de 256 bits: al sacar las últimas cifras ninguna sale más que otra (la diferencia es
    menor que 1 en 10^70)."""
    return int.from_bytes(hashlib.sha256(f"{VERSION}|{semilla}|{aleatoriedad}".encode()).digest(), "big")


def _ahora_de_verdad() -> datetime:
    return (reloj.ahora() - reloj.desplazamiento()).astimezone(UTC)


class GeneradorPropio:
    nombre = "propio"
    servicio = "Número al azar de Clover"
    es_real = True
    donde_queda = "el número sale de un faro público de azar y cualquiera puede calcularlo de nuevo"
    que_coincide = "El número, la hora y la ronda del faro coinciden con lo publicado"

    def __init__(self) -> None:
        self._probado: tuple[float, str] | None = None

    def reiniciar(self) -> None:
        self._probado = None
        faro.olvidar()

    def info(self, ajustes: dict[str, Any]) -> dict[str, Any]:
        return {
            "servicio": self.servicio,
            "red": "Faro público drand (quicknet)",
            "contrato": None,
            "auditoria": None,
            "saldo_solicitudes": None,
            "confirmaciones": None,
        }

    def probar(self) -> str:
        """Antes de armar: el faro responde, su firma es buena y el reloj del servidor va con él. Lanza si no."""
        ahora = time.monotonic()
        if self._probado is not None and ahora - self._probado[0] < _CADA_CUANTO_PROBAR:
            return self._probado[1]
        ronda = faro.ultima()
        if ronda is None:
            raise ErrorClover(
                "FARO_SIN_RESPUESTA", "El faro público de azar no responde. Intenta de nuevo en un minuto.", 503
            )
        desfase = abs((_ahora_de_verdad() - faro.hora_de(ronda.numero)).total_seconds())
        if desfase > DESFASE_MAXIMO:
            raise ErrorClover(
                "RELOJ_DESFASADO", f"El reloj del servidor va {round(desfase)} segundos corrido del faro público.", 503
            )
        self._probado = (ahora, "el faro público responde y su firma se comprobó")
        return self._probado[1]

    def sembrar(self, semilla: str, programado_para: datetime) -> str:
        """Al armar: le pone a la semilla la ronda que le toca por la hora del sorteo."""
        return f"{semilla}|{faro.ronda_despues_de(programado_para)}"

    def solicitar(self, semilla: str, ajustes: dict[str, Any]) -> Solicitud:
        ronda = int(semilla.rsplit("|", 1)[1])
        if reloj.desplazamiento():
            ronda = faro.ronda_despues_de(_ahora_de_verdad())
        return Solicitud(
            ref=f"azar-{ronda}-{hashlib.sha256(semilla.encode()).hexdigest()[:40]}",
            enviada_en=reloj.ahora(),
            datos={"semilla": semilla, "ronda": ronda, "sale_en": faro.hora_de(ronda).isoformat()},
        )

    def reenviar(self, ref: str, ajustes: dict[str, Any]) -> Solicitud:
        """La misma ronda y la misma semilla: no puede dar otro número."""
        return Solicitud(ref=ref, enviada_en=reloj.ahora(), datos={"reenvio": True})

    def consultar(self, ref: str, semilla: str, base: datetime, ajustes: dict[str, Any]) -> Respuesta | None:
        pedida = self._ronda_de(ref)
        if pedida is None or _ahora_de_verdad() < faro.hora_de(pedida):
            return None
        ronda = faro.pedir(pedida)
        if ronda is None:
            return None
        prueba = {
            "tipo": TIPO,
            "version": VERSION,
            "formula": f"sha256('{VERSION}|' + semilla + '|' + aleatoriedad)",
            "semilla": semilla,
            "ronda": ronda.numero,
            "ronda_en": faro.hora_de(ronda.numero).isoformat(),
            "aleatoriedad": ronda.aleatoriedad,
            "firma": ronda.firma,
            "faro": faro.RED,
            "clave_publica": faro.CLAVE_PUBLICA,
        }
        if semilla.rsplit("|", 1)[-1] != str(ronda.numero):
            prueba["reloj_de_ensayo"] = True
        return Respuesta(
            ref=f"faro-{ronda.numero}-{hashlib.sha256(f'{semilla}|{ronda.firma}'.encode()).hexdigest()[:40]}",
            recibida_en=reloj.ahora(),
            numero=numero_de(semilla, ronda.aleatoriedad),
            prueba=prueba,
        )

    def verificar(self, numero: int, prueba: dict[str, Any]) -> bool:
        from app.modulos.transparencia import adaptadores

        try:
            semilla, ronda, firma = prueba["semilla"], prueba["ronda"], prueba["firma"]
            if (prueba["tipo"], prueba["version"], prueba["faro"]) != (TIPO, VERSION, faro.RED):
                return False
            if not isinstance(ronda, int) or isinstance(ronda, bool) or not isinstance(semilla, str):
                return False
            if semilla.rsplit("|", 1)[-1] != str(ronda) and (
                adaptadores._es_produccion() or prueba.get("reloj_de_ensayo") is not True
            ):
                return False
            if not faro.firma_valida(ronda, firma):
                return False
            aleatoriedad = faro.Ronda(ronda, firma).aleatoriedad
            return prueba["aleatoriedad"] == aleatoriedad and numero_de(semilla, aleatoriedad) == numero
        except (KeyError, TypeError, ValueError):
            return False

    def ronda_del_sorteo(self, semilla: str, ref: str | None) -> int:
        return (self._ronda_de(ref) if ref else None) or int(semilla.rsplit("|", 1)[1])

    def como_comprobarlo(self, prueba: dict[str, Any] | None) -> list[str]:
        """Los dos primeros pasos, para hacerlos sin Clover."""
        if not prueba:
            return []
        return [
            f"Abre la ronda {prueba['ronda']} del faro público y copia su valor («randomness»).",
            f"Calcula el SHA-256 de este texto, con ese valor al final: {VERSION}|{prueba['semilla']}|valor. "
            "Pásalo a decimal: es el número al azar.",
        ]

    def url_transaccion(self, ref: str | None, ajustes: dict[str, Any]) -> str | None:
        ronda = re.match(r"(?:azar|faro)-(\d{1,12})-", ref or "")
        return faro.direccion(ronda.group(1)) if ronda else None

    @staticmethod
    def _ronda_de(ref: str) -> int | None:
        m = _REF.fullmatch(ref)
        return int(m.group(1)) if m else None
