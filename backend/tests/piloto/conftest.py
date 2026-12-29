"""Dobles del piloto: Resend falso (nunca sale a la red) y el notificador real conectado como lo hará el núcleo.

El núcleo todavía no elige el notificador por `CLOVER_NOTIFICADOR` (pedido N2 en infra/PEDIDOS.md). Aquí se hace
lo mismo que hará ese cambio: `acceso.servicio.notificador()` y `acceso.panel.notificador()` devuelven el
notificador por correo.
"""

import json
import re
from dataclasses import dataclass, field
from typing import Any

import pytest
from pydantic import SecretStr

from app.modulos.acceso import notificador_correo as nc
from app.modulos.acceso.notificador_correo import ClienteResend, ConfigCorreo, NotificadorCorreo, Respuesta
from app.modulos.piloto import servicio as piloto

LLAVE = "re_PRUEBA_llave_secreta_123456789"


@dataclass
class FalsoResend:
    """Transporte falso: guarda cada petición y responde lo que se le pida (por defecto 200)."""

    respuestas: list[Any] = field(default_factory=list)
    llamadas: list[dict[str, Any]] = field(default_factory=list)

    def __call__(self, metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, timeout: float) -> Respuesta:
        self.llamadas.append({"metodo": metodo, "url": url, "cabeceras": dict(cabeceras), "json": json.loads(cuerpo)})
        if self.respuestas:
            r = self.respuestas.pop(0)
            if isinstance(r, Exception):
                raise r
            return r
        return Respuesta(200, json.dumps({"id": f"re-id-{len(self.llamadas)}"}).encode())

    def codigo(self, i: int = -1) -> str:
        return re.search(r"\b(\d{6})\b", self.llamadas[i]["json"]["text"]).group(1)  # type: ignore[union-attr]

    def destinos(self) -> list[str]:
        return [c["json"]["to"][0] for c in self.llamadas]


@dataclass
class Correo:
    falso: FalsoResend
    config: ConfigCorreo
    notificador: NotificadorCorreo
    esperas: list[float]
    rellenos: list[int]


def config_real(**k: Any) -> ConfigCorreo:
    return ConfigCorreo(
        notificador="correo",
        correo_proveedor="resend",
        resend_api_key=SecretStr(LLAVE),
        correo_remitente="Clover <hola@clover.test>",
        **k,
    )


@pytest.fixture
def correo(monkeypatch) -> Correo:  # type: ignore[no-untyped-def]
    from app.modulos.acceso import panel as acceso_panel
    from app.modulos.acceso import servicio as acceso_servicio

    cfg = config_real()
    falso = FalsoResend()
    esperas: list[float] = []
    rellenos: list[int] = []
    cliente = ClienteResend(LLAVE, transporte=falso, esperar=esperas.append, intentos=3)
    notif = NotificadorCorreo(cliente, cfg)
    monkeypatch.setattr(acceso_servicio, "notificador", lambda: notif)
    monkeypatch.setattr(acceso_panel, "notificador", lambda: notif)
    monkeypatch.setattr(piloto, "config_correo", lambda: cfg)
    monkeypatch.setattr(piloto.PoliticaPiloto, "relleno", lambda self: rellenos.append(1))
    nc.registrar_politica(piloto.PoliticaPiloto())
    yield Correo(falso, cfg, notif, esperas, rellenos)
    nc.registrar_politica(piloto.PoliticaPiloto())


def pedir_codigo(cliente, correo_: str, canal: str = "correo"):  # type: ignore[no-untyped-def]
    return cliente.post("/acceso/codigos", json={"canal": canal, "destino": correo_})


def consentir(cliente, correo_: str):  # type: ignore[no-untyped-def]
    from app.modulos.piloto import textos

    r = cliente.post(
        "/piloto/consentimientos",
        json={"correo": correo_, "version": textos.VERSION_CONSENTIMIENTO, "canal": "web_compradores"},
    )
    assert r.status_code == 202, r.text
    return r
