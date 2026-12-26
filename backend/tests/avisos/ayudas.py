"""Ayudas de las pruebas de avisos."""

import re
from datetime import timedelta
from typing import Any

from sqlalchemy import select

from app.core import reloj
from app.modulos.acceso.modelos import DispositivoPush, MensajeSimulado, Usuario
from app.modulos.avisos import difusiones, envios
from app.modulos.avisos.modelos import Aviso
from tests.fabricas import cabeceras, ir_a

# Nada de esto sale en un aviso (regla de textos): una rifa verificada no es «autorizada», «ensayo» no se dice
# y a la persona se le habla sin género («número ganador» sí).
PROHIBIDAS = re.compile(
    r"\b(autorizad[ao]s?|legal(es)?|oficial(es)?|ensayo|(?<!número )ganador(es)?|usuario)\b", re.IGNORECASE
)


def avisos(db, u: Usuario, tipo: str | None = None) -> list[Aviso]:
    db.expire_all()
    q = select(Aviso).where(Aviso.usuario_id == u.id).order_by(Aviso.creado_en, Aviso.id)
    return list(db.scalars(q.where(Aviso.tipo == tipo) if tipo else q))


def titulos(db, u: Usuario, tipo: str | None = None) -> list[str]:
    return [a.titulo for a in avisos(db, u, tipo)]


def buzon(db, canal: str = "correo", destino: str | None = None) -> list[MensajeSimulado]:
    db.expire_all()
    q = select(MensajeSimulado).where(MensajeSimulado.canal == canal).order_by(MensajeSimulado.creado_en)
    return list(db.scalars(q.where(MensajeSimulado.destino == destino) if destino else q))


def telefono(db, u: Usuario, token: str | None = None) -> str:
    token = token or f"tel-{u.id}"
    db.add(DispositivoPush(usuario_id=u.id, token=token, plataforma="android"))
    db.commit()
    return token


def preferir(db, u: Usuario, **cambios: bool) -> None:
    u.preferencias_notificacion = {**(u.preferencias_notificacion or {}), **cambios}
    db.commit()


def mover(db) -> None:
    """Lo que hace el ciclo de trabajos: repartir y enviar."""
    difusiones.repartir(db)
    envios.enviar_pendientes(db)


def a_las(hora: int, minuto: int = 0) -> None:
    """Mañana a esa hora de Bogotá."""
    manana = reloj.ahora().astimezone(reloj.ZONA_NEGOCIO) + timedelta(days=1)
    ir_a(manana.replace(hour=hora, minute=minuto, second=0, microsecond=0))


def centro(cliente, token: str, app: str = "compradores", **q: Any) -> dict[str, Any]:
    r = cliente.get("/avisos", params={"app": app, **q}, headers=cabeceras(token))
    assert r.status_code == 200, r.text
    return r.json()
