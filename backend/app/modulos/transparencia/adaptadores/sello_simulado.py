"""Sellador simulado (ensayo): determinista, sin red. Todo lo que devuelve dice «ENSAYO».

- `enviar(raiz)`: devuelve un identificador derivado de la raíz. Si se programaron fallas (`fallar(n)`, solo
  desde el endpoint de ensayo o las pruebas), las próximas n llamadas fallan con tiempo de espera.
- `completar(...)`: confirma el bloque cuando pasan `sello_simulado_minutos_bloque` minutos desde el envío. La
  altura del bloque es ficticia y se deriva de la raíz.
"""

import hashlib
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from app.core import reloj
from app.modulos.transparencia.adaptadores import ErrorAdaptador


@dataclass
class Envio:
    id_anchor: str
    ots: bytes | None = None
    calendarios: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class Completado:
    altura: int | None  # None: sigue pendiente (puede traer el .ots mejorado)
    fecha_bloque: datetime | None
    ots: bytes | None = None


class SelladorSimulado:
    nombre = "simulado"
    cadena = "ensayo"
    cadena_texto = "Registro de ensayo (simulado)"
    es_real = False

    def __init__(self) -> None:
        self._fallas = 0
        self.raices_enviadas: list[bytes] = []

    def reiniciar(self) -> None:
        self._fallas = 0
        self.raices_enviadas.clear()

    def fallar(self, veces: int) -> None:
        self._fallas = max(0, veces)

    def enviar(self, raiz: bytes, ajustes: dict[str, Any]) -> Envio:
        if len(raiz) != 32:
            raise ValueError("Solo se sella una raíz SHA-256 de 32 bytes")
        if self._fallas > 0:
            self._fallas -= 1
            raise ErrorAdaptador("Sin respuesta del registro público de ensayo (tiempo de espera, 30 s)")
        self.raices_enviadas.append(raiz)
        tx = hashlib.sha256(b"ENSAYO-ANCLA|" + raiz).hexdigest()
        return Envio(id_anchor=f"ensayo-{tx[:40]}", calendarios=[{"url": "ensayo", "respondio": True}])

    def completar(
        self, id_anchor: str, ots: bytes | None, enviado_en: datetime, ajustes: dict[str, Any]
    ) -> Completado | None:
        minutos = int(ajustes.get("sello_simulado_minutos_bloque", 2))
        if reloj.ahora() < enviado_en + timedelta(minutes=minutos):
            return None
        semilla = int(hashlib.sha256(id_anchor.encode()).hexdigest()[:6], 16)
        return Completado(altura=970_000 + semilla % 20_000, fecha_bloque=enviado_en + timedelta(minutes=minutos))

    def url_bloque(self, altura: int | None, ajustes: dict[str, Any]) -> str | None:
        return None  # en ensayo no hay explorador: la página lo dice

    def ots_boleto(self, huella: str, prueba: list[dict[str, str]], ots_lote: bytes | None) -> bytes | None:
        return None
