"""Datos de ejemplo del asistente para ensayo (idempotente y aditivo). Se arman con el mismo camino de la API
(proveedor simulado), así que todo lo que se ve sale de datos reales de la base de ensayo."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modulos.acceso.modelos import Usuario
from app.modulos.rifas.modelos import EstadoRifa, Rifa

from . import automaticas, proveedores, servicio
from .modelos import Automatica, Conversacion


def ensayo(db: Session) -> list[str]:
    lineas: list[str] = []
    laura = db.scalar(select(Usuario).where(Usuario.correo == "laura@ejemplo.com"))
    rifador = db.scalar(select(Usuario).where(Usuario.correo == "andres.gomez@ejemplo.com"))
    rifa = None
    if rifador is not None:
        rifa = db.scalar(
            select(Rifa)
            .where(Rifa.rifador_id == rifador.id, Rifa.estado == EstadoRifa.EN_VENTA)
            .order_by(Rifa.codigo)
            .limit(1)
        )
    if rifa is not None and db.get(Automatica, rifa.id) is None:
        automaticas.guardar(db, rifador, rifa.codigo, True, "al_instante", list(automaticas.TEMAS_POR_DEFECTO))
        lineas.append(f"Respuestas automáticas activadas en {rifa.codigo}")
        if laura is not None:
            for texto in (
                "¿A qué hora es el sorteo?",
                "¿Te puedo pagar por transferencia directa y me guardas el número?",
            ):
                automaticas.simular_mensaje_comprador(db, laura, rifa.codigo, texto)
            lineas.append("2 preguntas de compradores en el registro (1 respondida, 1 pasada al rifador)")
    if laura is not None and db.scalar(select(Conversacion).where(Conversacion.usuario_id == laura.id)) is None:
        conv = servicio.crear_conversacion(db, laura, "compradores", None)
        conv_id = uuid.UUID(conv["id"])
        for texto in (
            "Busco una moto con boletos de menos de $ 100.000",
            "¿Qué garantías tiene?",
            "¿Qué número tiene más probabilidad?",
        ):
            servicio.responder(db, laura, conv_id, texto, [])
        # Una respuesta «del modelo» que rompe las reglas, para que A16 tenga una detección que revisar.
        proveedores.forzar_respuesta("¡Te recomiendo el 0427! Está de buenas y aumentas tus chances de llevártela.")
        servicio.responder(db, laura, conv_id, "¿Cuál me recomiendas?", [])
        proveedores.limpiar_forzadas()
        lineas.append("Conversación de ejemplo de Laura con el asistente y 1 caso de A16 por detección")
    return lineas or ["Nada nuevo (ya estaba sembrado)"]
