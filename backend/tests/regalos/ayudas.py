"""Escenario de los regalos: una rifa en venta con varios compradores."""

import uuid
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from app.core import reloj
from app.modulos.regalos import entrega, servicio
from app.modulos.rifas.modelos import Rifa
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Equipo, Persona, equipo

BONO = {
    "tipo": "bono",
    "nombre": "Regalo del viernes",
    "descripcion": "Motos del Valle",
    "valor": 100_000,
    "cantidad": 2,
    "acepta": True,
}
DATOS = {"autoriza": True, "correo": "laura@ejemplo.com"}


@dataclass
class Escenario:
    eq: Equipo
    rifador: Persona
    rifa: Rifa
    gente: list[Persona]

    @property
    def url(self) -> str:
        return f"/rifador/rifas/{self.rifa.codigo}/regalos"

    def persona(self, usuario_id: str) -> Persona:
        return next(p for p in self.gente if str(p.u.id) == str(usuario_id))


def bien(r, estado: int | None = None) -> Any:  # type: ignore[no-untyped-def]
    assert r.status_code == estado if estado else r.status_code in (200, 201), r.text
    return r.json()


def error(r, estado: int, codigo: str) -> dict[str, Any]:  # type: ignore[no-untyped-def]
    assert r.status_code == estado and r.json()["error"]["codigo"] == codigo, r.text
    return r.json()["error"]


def escenario(db, compradores: int = 6) -> Escenario:  # type: ignore[no-untyped-def]
    """Cada persona compra una cantidad distinta: 1, 2, 3… boletos."""
    rifador = Persona(*f.crear_rifador(db))
    rifa = f.crear_rifa(db, rifador.u, estado="en_venta")
    gente, n = [], 0
    for i in range(compradores):
        p = Persona(*f.crear_usuario(db, nombres=f"Persona{i}", apellidos="Pruebas"))
        f.vender(db, rifa, list(range(n, n + i + 1)), p.u)
        n += i + 1
        gente.append(p)
    return Escenario(equipo(db), rifador, rifa, gente)


def programar(cliente, esc: Escenario, **cambios: Any):  # type: ignore[no-untyped-def]
    cuerpo = {**BONO, "elegir_en": (reloj.ahora() + timedelta(days=1)).isoformat(), **cambios}
    return cliente.post(esc.url, headers=esc.rifador.h, json=cuerpo)


def elegido(cliente, db, esc: Escenario, **cambios: Any) -> dict[str, Any]:  # type: ignore[no-untyped-def]
    """Programado, y ya salieron. Devuelve lo que ve el rifador."""
    codigo = bien(programar(cliente, esc, **{"ahora_mismo": True, "elegir_en": None, **cambios}), 201)["codigo"]
    pasar(db, segundos=100)
    return ver(cliente, esc, codigo)


def pasar(db, **tiempo: Any) -> None:  # type: ignore[no-untyped-def]
    """Adelanta el reloj y corre los trabajos."""
    if "segundos" in tiempo:
        tiempo["seconds"] = tiempo.pop("segundos")
    f.ir_a(reloj.ahora() + timedelta(**tiempo))
    servicio.trabajo_elegir(db)
    entrega.vigilar(db)
    db.expire_all()


def ver(cliente, esc: Escenario, codigo: str) -> dict[str, Any]:
    return bien(cliente.get(f"/rifador/regalos/{codigo}", headers=esc.rifador.h))


def quien(db, ganador_id: str):  # type: ignore[no-untyped-def]
    from app.modulos.regalos.modelos import Ganador

    db.expire_all()
    g = db.get(Ganador, uuid.UUID(ganador_id))
    assert g is not None
    return g


def con_datos(cliente, db, esc: Escenario, r: dict[str, Any], i: int = 0, **datos: Any) -> tuple[str, Persona]:  # type: ignore[no-untyped-def]
    """Quien salió en el lugar `i` deja sus datos. (id, persona)"""
    gid = r["ganadores"][i]["id"]
    persona = esc.persona(quien(db, gid).usuario_id)
    bien(cliente.put(f"/regalos/{r['codigo']}/datos", headers=persona.h, json=datos or DATOS))
    return gid, persona


def subir(cliente, esc: Escenario, codigo: str, gid: str, ref: str = "comprobante-1.jpg", **mas: Any):  # type: ignore[no-untyped-def]
    url = f"/rifador/regalos/{codigo}/ganadores/{gid}/prueba"
    return cliente.post(url, headers=esc.rifador.h, json={"archivo_ref": ref, **mas})
