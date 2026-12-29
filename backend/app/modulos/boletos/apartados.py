"""Que nadie aparte una rifa entera sin pagar.

    limitar_ritmo(db, request, usuario, que)          peticiones por minuto, por cuenta y por dirección
    maximo_sin_sesion(params, rifa) -> int            números por reserva sin ingresar
    exigir_cupo(db, params, rifa, cantidad, ...)      números apartados a la vez, con candado; dentro de la transacción

Una dirección puede ser de varias personas (la red de un barrio, un café, la web detrás de un proxy), así que el cupo
por dirección solo cuenta lo apartado SIN sesión: quien ingresa usa el suyo. Los topes son parámetros («supuesto»).
"""

import ipaddress
import uuid

from fastapi import Request
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import limites
from app.core.config import obtener_settings
from app.core.errores import Conflicto
from app.core.seguridad import huella_con_secreto
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import EstadoReserva, Reserva
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas.modelos import Rifa


def huella_direccion(direccion: str) -> str:
    """En IPv6 una casa recibe una red /64 completa: se cuenta la red, no cada dirección."""
    try:
        ip = ipaddress.ip_address(direccion)
        if ip.version == 6:
            direccion = str(ipaddress.ip_network(f"{ip}/64", strict=False))
    except ValueError:
        pass
    return huella_con_secreto(f"direccion:{direccion}", obtener_settings().secreto_app)


def limitar_ritmo(db: Session, request: Request, usuario: Usuario | None, que: str) -> None:
    params = catalogo.parametros(db)
    limites.contar(f"{que}:dir:{limites.direccion(request)}", params.compras_por_minuto_direccion)
    if usuario is not None:
        limites.contar(f"{que}:cuenta:{usuario.id}", params.compras_por_minuto_cuenta)


def _cupo_direccion(params: catalogo.Parametros, rifa: Rifa) -> int:
    return max(1, rifa.compra_minima, (rifa.cantidad_boletos or 0) * params.apartados_max_direccion_pb // 10_000)


def maximo_sin_sesion(params: catalogo.Parametros, rifa: Rifa) -> int:
    return min(max(params.apartados_max_sin_sesion, rifa.compra_minima), _cupo_direccion(params, rifa))


def exigir_cupo(
    db: Session,
    params: catalogo.Parametros,
    rifa: Rifa,
    cantidad: int,
    maximo_compra: int,
    usuario_id: uuid.UUID | None,
    direccion_huella: str | None = None,
) -> None:
    """Con sesión, el cupo es de la persona; sin sesión, de la dirección. El candado hace esperar a otra petición del
    mismo dueño: sin él, varias a la vez pasarían todas."""
    if usuario_id is not None:
        dueno, clave = Reserva.usuario_id == usuario_id, f"apartados:{rifa.id}:{usuario_id}"
        # Nunca menos que una compra completa: quien puede comprar 100 debe poder apartar 100.
        maximo = max(params.apartados_max_persona, maximo_compra)
    elif direccion_huella is not None:
        dueno = Reserva.usuario_id.is_(None) & (Reserva.direccion_huella == direccion_huella)
        clave = f"apartados:{rifa.id}:{direccion_huella}"
        maximo = _cupo_direccion(params, rifa)
    else:
        return
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:c, 0))"), {"c": clave})
    tiene = int(
        db.scalar(
            select(func.coalesce(func.sum(func.cardinality(Reserva.numeros)), 0)).where(
                Reserva.rifa_id == rifa.id, Reserva.estado == EstadoReserva.ACTIVA, dueno
            )
        )
        or 0
    )
    if tiene + cantidad <= maximo:
        return
    if usuario_id is not None:
        mensaje = (
            f"Ya tienes {tiene} números apartados en esta rifa y puedes apartar hasta {maximo} a la vez. "
            "Págalos o suéltalos para elegir más."
        )
    else:
        mensaje = "Hay muchos números apartados sin ingresar desde tu red. Ingresa a tu cuenta para elegir los tuyos."
    raise Conflicto("DEMASIADOS_APARTADOS", mensaje, detalles={"maximo": maximo, "ingresar": usuario_id is None})
