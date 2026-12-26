"""Ayudas de las pruebas de social_mensajes."""

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.modulos.acceso.modelos import Rol, Usuario
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, vender

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def comprador(db: Session, alias: str, nombres: str = "Laura", apellidos: str = "Restrepo") -> tuple[Usuario, str]:
    u, token = crear_usuario(db, (Rol.COMPRADOR,), nombres, apellidos)
    u.alias = alias
    db.commit()
    return u, token


def h(token: str) -> dict[str, str]:
    return cabeceras(token)


def equipo(db: Session, rol: str, nombres: str, apellidos: str = "Equipo") -> tuple[Usuario, str]:
    return crear_usuario(db, (rol,), nombres, apellidos)


def escenario_rifa(db: Session, cantidad: int = 1000) -> dict[str, Any]:
    """Motos del Valle con la Moto en venta; Laura compró el 0427."""
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=cantidad)
    laura, t_laura = comprador(db, "laura.r")
    vender(db, rifa, [427], laura)
    return {"rifador": rifador, "t_rif": t_rif, "rifa": rifa, "laura": laura, "t_laura": t_laura}


def abrir(cliente: Any, token: str, **cuerpo: Any) -> dict[str, Any]:
    r = cliente.post("/conversaciones", json=cuerpo, headers=h(token))
    assert r.status_code in (200, 201), r.text
    return r.json()


def enviar(cliente: Any, token: str, conv_id: str, texto: str = "Hola", **k: Any) -> Any:
    return cliente.post(f"/conversaciones/{conv_id}/mensajes", json={"texto": texto, **k}, headers=h(token))


def subir_foto(cliente: Any, token: str, proposito: str = "adjunto_mensaje") -> str:
    r = cliente.post(
        "/archivos",
        files={"proposito": (None, proposito), "archivo": ("foto.png", PNG, "image/png")},
        headers=h(token),
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def aprobar_fotos(db: Session) -> int:
    """Lo que hace el equipo con las fotos en revisión: publicarlas todas."""
    from app.modulos.social_mensajes import fotos

    ids = db.scalars(select(fotos.Foto.id).where(fotos.Foto.estado == fotos.EstadoFoto.EN_REVISION)).all()
    for i in ids:
        fotos.aprobar_por_sistema(db, i)
    db.commit()
    return len(ids)


def fijar_parametro(db: Session, clave: str, valor: Any) -> None:
    import json

    db.execute(
        text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = :c"), {"v": json.dumps(valor), "c": clave}
    )
    db.commit()


class RelacionesFalsas:
    """Proveedor `relaciones` controlable: bloqueos y privacidad («quién puede escribirte»)."""

    def __init__(self) -> None:
        self.bloqueos: set[frozenset[uuid.UUID]] = set()
        self.no_reciben: set[uuid.UUID] = set()
        self.siguen: set[tuple[uuid.UUID, uuid.UUID]] = set()
        self.con_solicitud: set[uuid.UUID] = set()  # «Personas que sigo»: van también en `no_reciben`

    def esta_bloqueado(self, db: Session, entre: uuid.UUID, y: uuid.UUID) -> bool:
        return frozenset({entre, y}) in self.bloqueos

    def puede_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        return not self.esta_bloqueado(db, de, a) and a not in self.no_reciben

    def sigue_a(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> bool:
        return (seguidor, seguido) in self.siguen

    def sigue_desde(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> datetime | None:
        return reloj.ahora() if (seguidor, seguido) in self.siguen else None

    def usuario_suspendido(self, db: Session, usuario: uuid.UUID) -> bool:
        return False

    def como_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> str:
        if self.puede_escribir(db, de, a):
            return "directo"
        return "solicitud" if a in self.con_solicitud and not self.esta_bloqueado(db, de, a) else "no"

    def fichas(self, db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
        return {}

    def seguidos(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        return [b for a, b in self.siguen if a == usuario][:limite]

    def seguidores(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        return [a for a, b in self.siguen if b == usuario][:limite]


@contextmanager
def relaciones_falsas() -> Iterator[RelacionesFalsas]:
    anterior = proveedores._registrados.get("relaciones")
    falsas = RelacionesFalsas()
    proveedores.registrar("relaciones", falsas)
    try:
        yield falsas
    finally:
        if anterior is None:
            proveedores._registrados.pop("relaciones", None)
        else:
            proveedores.registrar("relaciones", anterior)


@contextmanager
def escuchar(nombre: str) -> Iterator[list[dict[str, Any]]]:
    recibidos: list[dict[str, Any]] = []

    def oyente(db: Session, datos: dict[str, Any]) -> None:
        recibidos.append(datos)

    eventos.suscribir(nombre, oyente)
    try:
        yield recibidos
    finally:
        eventos._suscriptores[nombre].remove(oyente)
