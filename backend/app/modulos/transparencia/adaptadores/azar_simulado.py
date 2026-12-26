"""Generador de números aleatorios simulado (ensayo): determinista y sin red. Todo dice «simulado».

El número sale de SHA-256(«clover-simulado-gna» ‖ semilla ‖ solicitud), y la semilla la fija el sistema antes de armar:
huella de la lista de vendidos sellada, rifa e intento. Nadie la elige y la «prueba» se recalcula con `verificar`.
NO es Chainlink VRF ni lo pretende: el real está declarado en `azar_chainlink.py` (fase 3, sin aprobar).

Fallas de ensayo (`silenciar_proxima()`): la próxima solicitud no responde hasta que se reenvíe.
"""

import hashlib
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from app.core import reloj

DOMINIO, DOMINIO_VIEJO = "clover-simulado-gna", "clover-ensayo-gna"


@dataclass
class Solicitud:
    ref: str
    enviada_en: datetime
    datos: dict[str, Any]


@dataclass
class Respuesta:
    ref: str
    recibida_en: datetime
    numero: int  # entero de 256 bits
    prueba: dict[str, Any]


class GeneradorSimulado:
    nombre = "simulado"
    servicio = "Generador simulado"
    es_real = False

    def __init__(self) -> None:
        self._silenciar = False
        self._mudas: set[str] = set()
        self.solicitudes: list[str] = []

    def reiniciar(self) -> None:
        self._silenciar = False
        self._mudas.clear()
        self.solicitudes.clear()

    def silenciar_proxima(self) -> None:
        self._silenciar = True

    def info(self, ajustes: dict[str, Any]) -> dict[str, Any]:
        return {
            "servicio": self.servicio,
            "red": "Simulada (sin cadena de bloques)",
            "contrato": "simulado-0x0000000000000000000000000000000000000000",
            "auditoria": {"firma": "[simulado: sin auditoría]", "fecha": None, "criticas_o_altas": 0, "valida": True},
            "saldo_solicitudes": 99,
            "confirmaciones": 0,
            "explorador": None,
        }

    def solicitar(self, semilla: str, ajustes: dict[str, Any]) -> Solicitud:
        ahora = reloj.ahora()
        ref = "simulado-sol-" + hashlib.sha256(f"SOLICITUD|{semilla}".encode()).hexdigest()[:40]
        if self._silenciar:
            self._silenciar = False
            self._mudas.add(ref)
        self.solicitudes.append(ref)
        return Solicitud(ref=ref, enviada_en=ahora, datos={"semilla": semilla, "bloque": None, "confirmaciones": 0})

    def reenviar(self, ref: str, ajustes: dict[str, Any]) -> Solicitud:
        """Reenvía LA MISMA solicitud (mismo ref, misma semilla): no puede producir otro número."""
        self._mudas.discard(ref)
        return Solicitud(ref=ref, enviada_en=reloj.ahora(), datos={"reenvio": True})

    def consultar(self, ref: str, semilla: str, base: datetime, ajustes: dict[str, Any]) -> Respuesta | None:
        if ref in self._mudas:
            return None
        segundos = int(ajustes.get("gna_simulado_segundos_respuesta", 89))
        if reloj.ahora() < base + timedelta(seconds=segundos):
            return None
        numero = self._numero(semilla, ref)
        return Respuesta(
            ref="simulado-resp-" + hashlib.sha256(f"RESPUESTA|{ref}".encode()).hexdigest()[:40],
            recibida_en=base + timedelta(seconds=segundos),
            numero=numero,
            prueba={
                "tipo": "SIMULADA",
                "nota": "Prueba simulada: no es Chainlink VRF.",
                "algoritmo": f"sha256('{DOMINIO}|' + semilla + '|' + solicitud)",
                "semilla": semilla,
                "solicitud": ref,
            },
        )

    def verificar(self, numero: int, prueba: dict[str, Any]) -> bool:
        try:
            # Las pruebas de antes se calcularon con el dominio viejo, que va escrito en su algoritmo.
            dominio = DOMINIO_VIEJO if DOMINIO_VIEJO in str(prueba.get("algoritmo")) else DOMINIO
            return self._numero(prueba["semilla"], prueba["solicitud"], dominio) == numero
        except (KeyError, TypeError):
            return False

    @staticmethod
    def _numero(semilla: str, ref: str, dominio: str = DOMINIO) -> int:
        return int.from_bytes(hashlib.sha256(f"{dominio}|{semilla}|{ref}".encode()).digest(), "big")

    def url_transaccion(self, ref: str | None, ajustes: dict[str, Any]) -> str | None:
        return None
