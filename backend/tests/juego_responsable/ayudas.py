"""Una rifa en venta de $ 80.000 el boleto y una persona que compra."""

from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from app.core import reloj
from app.modulos.rifas.modelos import Rifa
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona
from tests.regalos.ayudas import bien, error

__all__ = ["CONTROL", "Mundo", "activar", "avanzar", "bien", "control", "error", "limite", "mundo", "reservar"]
CONTROL = "/cuenta/control"


@dataclass
class Mundo:
    rifador: Persona
    rifa: Rifa
    laura: Persona


def mundo(db, precio: int = 80_000, **rifa: Any) -> Mundo:  # type: ignore[no-untyped-def]
    rifador = Persona(*f.crear_rifador(db))
    return Mundo(rifador, f.crear_rifa(db, rifador.u, precio=precio, **rifa), Persona(*f.crear_usuario(db)))


def control(cliente, p: Persona) -> dict[str, Any]:  # type: ignore[no-untyped-def]
    return bien(cliente.get(CONTROL, headers=p.h))


def limite(cliente, p: Persona, periodo: str, valor: int):  # type: ignore[no-untyped-def]
    return cliente.put(f"{CONTROL}/limites/{periodo}", headers=p.h, json={"valor": valor})


def reservar(cliente, rifa: Rifa, p: Persona, numeros: list[int]):  # type: ignore[no-untyped-def]
    return cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": numeros}, headers=p.h)


def activar(cliente, p: Persona, plazo: str = "6_meses") -> dict[str, Any]:  # type: ignore[no-untyped-def]
    bien(cliente.post(f"{CONTROL}/autoexclusion/codigo", headers=p.h, json={"plazo": plazo}))
    codigo = f.ultimo_codigo(cliente, p.u.correo)
    return bien(cliente.post(f"{CONTROL}/autoexclusion", headers=p.h, json={"plazo": plazo, "codigo": codigo}))


def avanzar(**tiempo: Any) -> None:
    f.ir_a(reloj.ahora() + timedelta(**tiempo))
