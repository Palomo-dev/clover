"""Credenciales temporales de AWS para firmar peticiones (S3 y SES) sin llaves de larga vida.

En ECS con Fargate, la tarea recibe un rol. El contenedor pide las credenciales de ese rol a una dirección interna
(`http://169.254.170.2` + `AWS_CONTAINER_CREDENTIALS_RELATIVE_URI`), que las entrega con vencimiento y las renueva.
Aquí se guardan en memoria y se vuelven a pedir antes de que venzan. Nunca van en errores ni en registros.

Con llaves explícitas (Cloudflare R2, MinIO, Supabase) se usa `CredencialesFijas`, como hasta ahora.
"""

from __future__ import annotations

import json
import os
import threading
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Protocol

VARIABLE_ECS = "AWS_CONTAINER_CREDENTIALS_RELATIVE_URI"
SERVIDOR_ECS = "http://169.254.170.2"
# Un enlace firmado (máximo 15 min) deja de servir si vence la credencial que lo firmó: se renueva con más margen.
MARGEN = timedelta(minutes=20)


@dataclass(frozen=True)
class Credencial:
    llave_id: str
    secreto: str = field(repr=False)
    token: str = field(default="", repr=False)
    vence: datetime | None = None


class Credenciales(Protocol):
    def obtener(self) -> Credencial: ...


class CredencialesNoDisponibles(Exception):
    """No se pudieron leer las credenciales del rol. El mensaje nunca lleva sus valores."""


class CredencialesFijas:
    def __init__(self, llave_id: str, secreto: str) -> None:
        self._credencial = Credencial(llave_id, secreto)

    def obtener(self) -> Credencial:
        return self._credencial


def _leer_http(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=3) as r:  # noqa: S310 (dirección interna fija de ECS)
        return r.read()


class CredencialesDeTarea:
    """Rol de la tarea de ECS. Segura con varios hilos: uno renueva y los demás esperan."""

    def __init__(
        self,
        ruta: str,
        leer: Callable[[str], bytes] = _leer_http,
        ahora: Callable[[], datetime] | None = None,
    ) -> None:
        if not ruta.startswith("/"):
            raise CredencialesNoDisponibles(f"{VARIABLE_ECS} no tiene la forma esperada")
        self._url = SERVIDOR_ECS + ruta
        self._leer = leer
        self._ahora = ahora or (lambda: datetime.now(UTC))
        self._candado = threading.Lock()
        self._actual: Credencial | None = None

    def __repr__(self) -> str:
        return "CredencialesDeTarea()"

    def _sirve(self, margen: timedelta) -> bool:
        c = self._actual
        return c is not None and c.vence is not None and c.vence - self._ahora() > margen

    def obtener(self) -> Credencial:
        if not self._sirve(MARGEN):
            with self._candado:
                if not self._sirve(MARGEN):
                    self._renovar()
        assert self._actual is not None
        return self._actual

    def _renovar(self) -> None:
        try:
            d = json.loads(self._leer(self._url))
            self._actual = Credencial(
                d["AccessKeyId"], d["SecretAccessKey"], d["Token"], datetime.fromisoformat(d["Expiration"])
            )
        except Exception as exc:
            if self._sirve(timedelta(minutes=1)):
                return  # la anterior todavía sirve: se reintenta en la próxima petición
            raise CredencialesNoDisponibles(f"rol de la tarea: {type(exc).__name__}") from None


def hay_rol_de_tarea() -> bool:
    return bool(os.environ.get(VARIABLE_ECS))


def credenciales_de_tarea() -> CredencialesDeTarea:
    return CredencialesDeTarea(os.environ.get(VARIABLE_ECS, ""))
