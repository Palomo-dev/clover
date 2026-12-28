"""Solicitudes de mensaje (C24, C25, C22): escribirle a alguien que solo recibe de quienes sigue.

- La conversación nace con `solicitud = pendiente`. Quien la manda escribe un mensaje (sin fotos) y espera.
- Quien la recibe la ve aparte, en «Solicitudes»: no entra a su bandeja, a sus no leídos ni a su tiempo real, y no
  hay `mensaje.recibido`. La acepta, la rechaza o bloquea. Contestar, o empezar a seguir a la persona, es aceptar.
- Quien la mandó no se entera de si la leyeron, la rechazaron o lo bloquearon: siempre la ve «pendiente».
- Solo hay una conversación por par, así que una solicitud rechazada no se puede volver a mandar.

`servicio` importa este módulo; aquí `servicio` se importa dentro de las funciones, como en `canal`.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_mensajes import personas, reglas, sanciones, tarjetas, timbre
from app.modulos.social_mensajes.modelos import Conversacion, EstadoSolicitud, Mensaje, Participante

_SIN_ACEPTAR = (EstadoSolicitud.PENDIENTE, EstadoSolicitud.RECHAZADA)


# ---- Estado ---------------------------------------------------------------------------------------------------


def sin_aceptar(conv: Conversacion, usuario_id: uuid.UUID) -> bool:
    """La mandó `usuario_id` y no la han aceptado. Rechazada cuenta igual: para quien la mandó sigue pendiente."""
    return conv.solicitud_de == usuario_id and conv.solicitud in _SIN_ACEPTAR


def por_responder(conv: Conversacion, usuario_id: uuid.UUID) -> bool:
    """Le llegó a `usuario_id` y no la ha aceptado."""
    return conv.solicitud_de not in (None, usuario_id) and conv.solicitud in _SIN_ACEPTAR


def sin_ajenas(usuario_id: uuid.UUID) -> Any:
    """Condición sobre `Conversacion`: lo contrario de `por_responder`."""
    return or_(
        Conversacion.solicitud.is_(None),
        Conversacion.solicitud == EstadoSolicitud.ACEPTADA,
        Conversacion.solicitud_de == usuario_id,
    )


def salida(conv: Conversacion, usuario_id: uuid.UUID) -> dict[str, Any] | None:
    if conv.solicitud is None:
        return None
    recibo = conv.solicitud_de != usuario_id
    if conv.solicitud == EstadoSolicitud.ACEPTADA:
        return {"estado": EstadoSolicitud.ACEPTADA, "soy_quien_recibe": recibo, "aviso": None}
    return {
        "estado": conv.solicitud if recibo else EstadoSolicitud.PENDIENTE,
        "soy_quien_recibe": recibo,
        "aviso": reglas.AVISO_SOLICITUD_RECIBIDA if recibo else reglas.AVISO_SOLICITUD_ENVIADA,
    }


def otra(db: Session, conv: Conversacion) -> uuid.UUID:
    """Quien recibe la solicitud."""
    uid = db.scalar(
        select(Participante.usuario_id).where(
            Participante.conversacion_id == conv.id, Participante.usuario_id != conv.solicitud_de
        )
    )
    assert uid is not None
    return uid


def exigir_cupo(db: Session, usuario: Usuario) -> None:
    maximo = int(reglas.parametro(db, "solicitudes_mensaje_por_dia"))
    desde = reloj.en_bogota(reloj.hoy_bogota(), datetime.min.time())
    hoy = db.scalar(
        select(func.count()).where(Conversacion.solicitud_de == usuario.id, Conversacion.creada_en >= desde)
    )
    if (hoy or 0) >= maximo:
        raise ErrorClover(
            "DEMASIADAS_SOLICITUDES",
            "Llegaste al límite de solicitudes de hoy. Mañana puedes escribirle a más gente.",
            429,
            detalles={"limite": maximo},
        )


# ---- Cambios (sin commit) ---------------------------------------------------------------------------------------


def _datos(db: Session, conv: Conversacion) -> dict[str, Any]:
    return {
        "conversacion_id": str(conv.id),
        "conversacion_codigo": conv.codigo,
        "de_id": str(conv.solicitud_de),
        "para_id": str(otra(db, conv)),
    }


def al_primer_mensaje(db: Session, conv: Conversacion, como: str) -> None:
    if como == "no":
        raise ErrorClover("NO_PUEDES_ESCRIBIR", "No puedes escribirle a esta persona.", 403)
    if como == "directo" and conv.solicitud == EstadoSolicitud.PENDIENTE:
        conv.solicitud = None
        conv.solicitud_de = None


def publicar_recibida(db: Session, conv: Conversacion, m: Mensaje) -> None:
    """Solo si sigue pendiente: después de un «No, gracias» no vuelve a avisar."""
    if conv.solicitud == EstadoSolicitud.PENDIENTE:
        eventos.publicar(db, "mensaje.solicitud_recibida", {**_datos(db, conv), "mensaje_id": str(m.id)})


def marcar_aceptada(db: Session, conv: Conversacion) -> None:
    conv.solicitud = EstadoSolicitud.ACEPTADA
    conv.solicitud_respondida_en = reloj.ahora()
    eventos.publicar(db, "mensaje.solicitud_aceptada", _datos(db, conv))


def _marcar_rechazada(conv: Conversacion) -> None:
    conv.solicitud = EstadoSolicitud.RECHAZADA
    conv.solicitud_respondida_en = reloj.ahora()


# ---- Lo que hace quien la recibe ----------------------------------------------------------------------------------


def _recibidas(usuario: Usuario) -> Any:
    return (
        select(Conversacion)
        .join(Participante, Participante.conversacion_id == Conversacion.id)
        .join(Usuario, Usuario.id == Conversacion.solicitud_de)
        .where(
            Participante.usuario_id == usuario.id,
            Conversacion.solicitud == EstadoSolicitud.PENDIENTE,
            Conversacion.solicitud_de != usuario.id,
            Conversacion.ultima_secuencia > 0,
            Usuario.activo.is_(True),
            Usuario.eliminado_en.is_(None),
        )
        .order_by(Conversacion.ultimo_mensaje_en.desc(), Conversacion.id)
    )


def _vigentes(db: Session, usuario: Usuario) -> list[Conversacion]:
    filas = list(db.scalars(_recibidas(usuario).limit(200)))
    fuera = sanciones.expulsados(db, {c.solicitud_de for c in filas if c.solicitud_de})
    return [c for c in filas if c.solicitud_de not in fuera]


def contar(db: Session, usuario: Usuario) -> int:
    return len(_vigentes(db, usuario))


def _rifa_en_comun(db: Session, usuario: Usuario, de: uuid.UUID, muestra: bool) -> dict[str, Any] | None:
    """«Van por la misma rifa»: solo si quien escribe muestra sus rifas."""
    if not muestra:
        return None
    comunes = set(tarjetas.rifas_compradas(db, usuario.id)) & set(tarjetas.rifas_compradas(db, de))
    rifa = db.scalar(
        select(Rifa)
        .where(Rifa.id.in_(comunes), Rifa.estado.in_([EstadoRifa.EN_VENTA, EstadoRifa.VENTAS_CERRADAS]))
        .order_by(Rifa.fecha_sorteo, Rifa.id)
        .limit(1)
    )
    return {"codigo": rifa.codigo, "titulo": rifa.nombre_premio} if rifa else None


def listar(db: Session, usuario: Usuario) -> dict[str, Any]:
    from app.modulos.social_mensajes import servicio

    sanciones.exigir_no_expulsado(db, usuario)
    filas = _vigentes(db, usuario)
    ids = {c.solicitud_de for c in filas}
    gente = personas.personas(db, ids)
    fichas = proveedores.obtener("relaciones").fichas(db, {i for i in ids if i})
    ultimos = servicio._ultimos(db, [c.id for c in filas])
    items = []
    for c in filas:
        de = gente.get(c.solicitud_de)
        m = ultimos.get(c.id)
        if de is None or m is None or c.solicitud_de is None:
            continue
        items.append(
            {
                "id": str(c.id),
                "codigo": c.codigo,
                "tipo": c.tipo,
                "de": de.salida(),
                "titulo": f"{de.nombre} quiere escribirte",
                "mensaje": servicio.salidas(db, [m], usuario.id)[0],
                "enviada_en": m.creado_en,
                "rifa_en_comun": _rifa_en_comun(
                    db, usuario, c.solicitud_de, bool(fichas.get(c.solicitud_de, {}).get("muestra_rifas"))
                ),
                "aviso": reglas.AVISO_SOLICITUD_RECIBIDA,
            }
        )
    return {"items": items, "total": len(items), "vacio": None if items else "No tienes solicitudes."}


def _mia(db: Session, usuario: Usuario, ident: str) -> Conversacion:
    """La solicitud que me llegó; 404 si no hay (también para quien la mandó: no sabe en qué va)."""
    from app.modulos.social_mensajes import servicio

    conv = servicio.obtener(db, ident, bloquear=True)
    servicio.acceso(db, conv, usuario)
    if conv.solicitud is None or conv.solicitud_de == usuario.id or not conv.ultima_secuencia:
        raise NoEncontrado("No encontramos esa solicitud.", "SOLICITUD_NO_ENCONTRADA")
    return conv


def aceptar(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    from app.modulos.social_mensajes import servicio

    conv = _mia(db, usuario, ident)
    if servicio.relaciones().esta_bloqueado(db, usuario.id, conv.solicitud_de):
        raise NoEncontrado("No encontramos esa solicitud.", "SOLICITUD_NO_ENCONTRADA")
    if conv.solicitud != EstadoSolicitud.ACEPTADA:
        marcar_aceptada(db, conv)
    db.commit()
    timbre.tocar()
    return servicio.detalle(db, usuario, str(conv.id))


def rechazar(db: Session, usuario: Usuario, ident: str) -> None:
    conv = _mia(db, usuario, ident)
    if conv.solicitud == EstadoSolicitud.ACEPTADA:
        raise ErrorClover("SOLICITUD_YA_ACEPTADA", "Ya aceptaste esta solicitud. Puedes archivar el chat.", 409)
    _marcar_rechazada(conv)
    db.commit()


def bloquear(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    from app.modulos.social_mensajes import servicio

    conv = _mia(db, usuario, ident)
    hecho = servicio.relaciones().bloquear(db, usuario.id, conv.solicitud_de)
    if not hecho:
        db.rollback()
        raise ErrorClover("NO_SE_PUEDE_BLOQUEAR", "No pudimos bloquear a esta persona. Intenta de nuevo.", 422)
    if conv.solicitud != EstadoSolicitud.ACEPTADA:
        _marcar_rechazada(conv)
    nombre = personas.persona(db, conv.solicitud_de) if conv.solicitud_de else None
    db.commit()
    return {"bloqueado": True, "mensaje": f"Bloqueaste a {nombre.nombre if nombre else 'esta persona'}."}


# ---- Suscriptores ---------------------------------------------------------------------------------------------------


def _entre(db: Session, de: str, para: str) -> Conversacion | None:
    """La solicitud sin aceptar que mandó `de` a `para`."""
    from app.modulos.social_mensajes import servicio

    a, b = uuid.UUID(str(de)), uuid.UUID(str(para))
    return db.scalar(
        select(Conversacion).where(
            Conversacion.clave_par == servicio.clave_par(a, b),
            Conversacion.solicitud_de == a,
            Conversacion.solicitud.in_(_SIN_ACEPTAR),
        )
    )


def al_seguir(db: Session, datos: dict[str, Any]) -> None:
    """`seguimiento.creado`: seguir a quien me mandó una solicitud es aceptarla."""
    seguido, seguidor = uuid.UUID(str(datos["seguido_id"])), uuid.UUID(str(datos["seguidor_id"]))
    if eventos.es_reintento() and proveedores.obtener("relaciones").esta_bloqueado(db, seguido, seguidor):
        return
    conv = _entre(db, datos["seguido_id"], datos["seguidor_id"])
    if conv is not None:
        marcar_aceptada(db, conv)


def al_bloquear(db: Session, datos: dict[str, Any]) -> None:
    """`usuario.bloqueado`: las solicitudes entre los dos quedan rechazadas, aunque después lo desbloquee."""
    for de, para in (
        (datos["bloqueado_id"], datos["bloqueador_id"]),
        (datos["bloqueador_id"], datos["bloqueado_id"]),
    ):
        conv = _entre(db, de, para)
        if conv is not None:
            _marcar_rechazada(conv)
