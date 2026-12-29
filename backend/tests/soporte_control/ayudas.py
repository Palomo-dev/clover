"""Ayudas de las pruebas de soporte_control: personas del equipo por rol y atajos de la API."""

from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modulos.auditoria.modelos import EventoAuditoria
from tests.fabricas import cabeceras, crear_usuario, en_bogota, ir_a


def equipo(db: Session, rol: str, nombre: str = "Andrea", apellido: str = "Gómez") -> tuple[Any, dict[str, str]]:
    u, token = crear_usuario(db, (rol,), nombre, apellido)
    return u, cabeceras(token)


def equipo_que_entra(
    db: Session, rol: str, nombre: str = "Andrea", apellido: str = "Gómez"
) -> tuple[Any, dict[str, str]]:
    """Como `equipo`, con contraseña del panel: solo así cuenta como persona que puede atender o aprobar."""
    u, h = equipo(db, rol, nombre, apellido)
    u.contrasena_huella = "huella-de-prueba"
    db.commit()
    return u, h


def comprador(db: Session, nombre: str = "Laura", **k: Any) -> tuple[Any, dict[str, str]]:
    u, token = crear_usuario(db, nombres=nombre, **k)
    return u, cabeceras(token)


def el_viernes_04_12_2026(hora: str = "10:00") -> None:
    ir_a(en_bogota(date(2026, 12, 4), hora))


def eventos_bitacora(db: Session, accion: str) -> list[EventoAuditoria]:
    db.expire_all()
    return list(
        db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == accion).order_by(EventoAuditoria.id))
    )


def codigo_error(r: Any) -> str:
    return r.json()["error"]["codigo"]


RECLAMO = {"tipo": "pago", "descripcion": "Pagué $ 150.000 por un boleto y en la app me sale que la reserva se venció."}
