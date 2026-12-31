"""Verificación por videollamada (R3 → R4, A3): la pide quien no autoriza la biometría o no logró la selfie.

    abrir(db, verificacion, actor)                     # la verificación quedó en manos de una persona, sin biometría
    de_verificacion(db, verificacion) -> dict | None   # lo que ve el rifador en R4
    agendada(db, verificacion_id) -> bool              # sin fotos, solo así se puede aprobar
    exigir_que_empezo(db, verificacion_id)             # con cita, no se aprueba antes de la hora
    listar(db, pag, estado) -> (list[dict], total)
    agendar(db, actor, id, cuando, enlace) -> dict     # también cambia la hora
    para_resolver(db, actor, id) -> VideollamadaIdentidad · no_asistio(db, actor, v) -> dict
    al_decidir(db, verificacion, actor)                # la cierra lo que decida `servicio.decidir_verificacion`

Pasos: pedida → agendada → resuelta; si no asistió, vuelve a pedida con un plazo nuevo. El plazo para agendarla es
`verificacion_videollamada_dias_habiles`. Aprobar o rechazar es siempre `decidir_verificacion`: mismas reglas, misma
bitácora y mismo evento `identidad.decidida` que cualquier otra verificación. El enlace de la sala no va a la bitácora.

Orden de candados: primero la verificación, después la videollamada.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.paginacion import Paginacion
from app.core.proveedores import obtener as obtener_interfaz
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifadores.modelos import EstadoVideollamada as E
from app.modulos.rifadores.modelos import PerfilRifador, VerificacionIdentidad, VideollamadaIdentidad

ESTADO_VISIBLE = {E.PEDIDA: "Por agendar", E.AGENDADA: "Agendada", E.RESUELTA: "Resuelta"}


def _plazo(db: Session, desde: datetime) -> datetime:
    p = catalogo.parametros(db)
    return catalogo.sumar_dias_habiles(db, desde, p.verificacion_videollamada_dias_habiles, p.verificacion_hora_limite)


def abrir(db: Session, v: VerificacionIdentidad, actor: Usuario) -> VideollamadaIdentidad:
    ll = VideollamadaIdentidad(
        verificacion_id=v.id,
        rifador_id=v.rifador_id,
        estado=E.PEDIDA,
        pedida_en=v.enviada_en,
        agendar_antes_de=v.respuesta_estimada_en or _plazo(db, v.enviada_en),
        inasistencias=0,
    )
    db.add(ll)
    db.flush()
    _anotar(db, "videollamada.pedida", ll, actor)
    return ll


def _anotar(db: Session, accion: str, ll: VideollamadaIdentidad, actor: Usuario, **datos: Any) -> None:
    base = {"verificacion_id": str(ll.verificacion_id), "rifador_id": str(ll.rifador_id)}
    auditoria.registrar(db, accion, "videollamada_identidad", ll.id, actor, {**base, **datos})


def _de(db: Session, verificacion_id: uuid.UUID, bloquear: bool = False) -> VideollamadaIdentidad | None:
    q = select(VideollamadaIdentidad).where(VideollamadaIdentidad.verificacion_id == verificacion_id)
    return db.scalar(q.with_for_update().execution_options(populate_existing=True) if bloquear else q)


def agendada(db: Session, verificacion_id: uuid.UUID) -> bool:
    ll = _de(db, verificacion_id)
    return ll is not None and ll.estado == E.AGENDADA


def exigir_que_empezo(db: Session, verificacion_id: uuid.UUID) -> None:
    """Con una videollamada agendada no se aprueba antes de hablar. Rechazar sí se puede."""
    ll = _de(db, verificacion_id, bloquear=True)
    if ll is None or ll.estado != E.AGENDADA or ll.agendada_para is None or ll.agendada_para <= reloj.ahora():
        return
    local = ll.agendada_para.astimezone(reloj.ZONA_NEGOCIO)
    raise Conflicto(
        "VIDEOLLAMADA_PENDIENTE",
        f"La videollamada es el {local:%d/%m/%Y} a las {local:%H:%M}. Apruébalo después de hablar. Si la van a hacer "
        "antes, cambia primero la cita.",
    )


def de_verificacion(db: Session, v: VerificacionIdentidad) -> dict[str, Any] | None:
    ll = _de(db, v.id)
    if ll is None:
        return None
    con_hora = ll.estado == E.AGENDADA
    return {
        "id": ll.id,
        "estado": ll.estado,
        "pedida_en": reloj.en_zona(ll.pedida_en),
        "agendar_antes_de": reloj.en_zona(ll.agendar_antes_de),
        "agendada_para": reloj.en_zona(ll.agendada_para) if con_hora else None,
        "enlace": ll.enlace if con_hora else None,
        "inasistencias": ll.inasistencias,
    }


# ---- Panel -----------------------------------------------------------------------------------------------------


def _nombre(u: Usuario | None) -> str | None:
    return " ".join(x for x in (u.nombres, u.apellidos) if x) or u.codigo if u else None


def fila(db: Session, ll: VideollamadaIdentidad) -> dict[str, Any]:
    perfil = db.get(PerfilRifador, ll.rifador_id)
    persona = db.get(Usuario, ll.rifador_id)
    assert perfil is not None
    return {
        "id": ll.id,
        "verificacion_id": ll.verificacion_id,
        "rifador_id": ll.rifador_id,
        "usuario_codigo": persona.codigo if persona else None,
        "nombre_titular": perfil.nombre_titular,
        "representante_nombre": perfil.representante_nombre,
        "tipo_persona": perfil.tipo_persona,
        "estado": ll.estado,
        "estado_visible": ESTADO_VISIBLE[E(ll.estado)],
        "pedida_en": reloj.en_zona(ll.pedida_en),
        "agendar_antes_de": reloj.en_zona(ll.agendar_antes_de),
        "vencida": ll.estado == E.PEDIDA and ll.agendar_antes_de < reloj.ahora(),
        "agendada_para": reloj.en_zona(ll.agendada_para),
        "agendada_por": _nombre(db.get(Usuario, ll.agendada_por)) if ll.agendada_por else None,
        "enlace": ll.enlace,
        "inasistencias": ll.inasistencias,
        "resultado": ll.resultado,
        "resuelta_en": reloj.en_zona(ll.resuelta_en),
        "resuelta_por": _nombre(db.get(Usuario, ll.resuelta_por)) if ll.resuelta_por else None,
    }


def listar(db: Session, pag: Paginacion, estado: str) -> tuple[list[dict[str, Any]], int]:
    filtro = []
    if estado == "abiertas":
        filtro = [VideollamadaIdentidad.estado != E.RESUELTA]
    elif estado != "todas":
        filtro = [VideollamadaIdentidad.estado == estado]
    total = db.scalar(select(func.count()).select_from(VideollamadaIdentidad).where(*filtro)) or 0
    urgencia = case(
        (VideollamadaIdentidad.estado == E.AGENDADA, VideollamadaIdentidad.agendada_para),
        else_=VideollamadaIdentidad.agendar_antes_de,
    )
    filas = db.scalars(
        select(VideollamadaIdentidad)
        .where(*filtro)
        .order_by(urgencia, VideollamadaIdentidad.id)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    )
    return [fila(db, ll) for ll in filas], total


def _abierta(db: Session, actor: Usuario, ident: uuid.UUID) -> tuple[VerificacionIdentidad, VideollamadaIdentidad]:
    ll = db.get(VideollamadaIdentidad, ident)
    if ll is None:
        raise NoEncontrado("No encontramos esa videollamada.", "VIDEOLLAMADA_NO_ENCONTRADA")
    if ll.rifador_id == actor.id:
        raise SinPermiso("No puedes atender tu propia verificación. Pásala a otra persona del equipo.")
    v = db.get(VerificacionIdentidad, ll.verificacion_id, with_for_update=True)
    actual = _de(db, ll.verificacion_id, bloquear=True)
    assert v is not None and actual is not None
    if actual.estado == E.RESUELTA:
        raise Conflicto("VIDEOLLAMADA_RESUELTA", "Esta videollamada ya se resolvió.")
    return v, actual


def _avisar(db: Session, ll: VideollamadaIdentidad, titulo: str, detalle: str) -> None:
    obtener_interfaz("avisos").avisar(db, ll.rifador_id, "identidad", titulo, detalle, enlace=("mi_identidad", {}))


def agendar(db: Session, actor: Usuario, ident: uuid.UUID, cuando: datetime, enlace: str) -> dict[str, Any]:
    v, ll = _abierta(db, actor, ident)
    if cuando.tzinfo is None:
        cuando = cuando.replace(tzinfo=reloj.ZONA_NEGOCIO)
    if cuando <= reloj.ahora():
        raise ErrorClover("HORA_PASADA", "Elige una hora que todavía no haya pasado.", 422, {"campo": "cuando"})
    enlace = enlace.strip()
    if not enlace.lower().startswith("https://") or any(c.isspace() for c in enlace):
        raise ErrorClover(
            "ENLACE_INVALIDO", "Pega el enlace de la sala: empieza por https://.", 422, {"campo": "enlace"}
        )
    cambia = ll.estado == E.AGENDADA
    ll.estado, ll.agendada_para, ll.agendada_por, ll.enlace = E.AGENDADA, cuando, actor.id, enlace
    # La respuesta sale de la videollamada: el plazo de la cola no puede vencer antes.
    v.respuesta_estimada_en = max(v.respuesta_estimada_en or cuando, cuando)
    _anotar(db, "videollamada.agendada", ll, actor, cuando=cuando.isoformat(), cambio_de_hora=cambia)
    local = cuando.astimezone(reloj.ZONA_NEGOCIO)
    _avisar(
        db,
        ll,
        "Cambiamos la hora de tu videollamada" if cambia else "Ya tienes hora para tu videollamada",
        f"Es el {local:%d/%m/%Y} a las {local:%H:%M}. Dura unos 10 minutos. Ten a mano tu cédula original y entra "
        "desde Clover.",
    )
    db.commit()
    return fila(db, ll)


def para_resolver(db: Session, actor: Usuario, ident: uuid.UUID) -> VideollamadaIdentidad:
    _, ll = _abierta(db, actor, ident)
    if ll.estado != E.AGENDADA:
        raise Conflicto("VIDEOLLAMADA_SIN_AGENDAR", "Primero agenda la videollamada.")
    return ll


def no_asistio(db: Session, actor: Usuario, ll: VideollamadaIdentidad) -> dict[str, Any]:
    ahora = reloj.ahora()
    if ll.agendada_para is None or ahora < ll.agendada_para:
        raise Conflicto("VIDEOLLAMADA_NO_HA_EMPEZADO", "La hora de la videollamada todavía no llega.")
    v = db.get(VerificacionIdentidad, ll.verificacion_id)
    assert v is not None
    ll.estado, ll.agendada_para, ll.agendada_por, ll.enlace = E.PEDIDA, None, None, None
    ll.inasistencias += 1
    ll.agendar_antes_de = v.respuesta_estimada_en = _plazo(db, ahora)
    _anotar(db, "videollamada.no_asistio", ll, actor, inasistencias=ll.inasistencias)
    _avisar(db, ll, "No alcanzamos a verte", "Te esperamos en la videollamada. Te escribimos para darte otra hora.")
    db.commit()
    return fila(db, ll)


def al_decidir(db: Session, v: VerificacionIdentidad, actor: Usuario) -> None:
    """La verificación se decidió, desde la videollamada o desde la cola: la videollamada queda resuelta. Sin commit."""
    ll = _de(db, v.id, bloquear=True)
    if ll is None or ll.estado == E.RESUELTA:
        return
    estaba_agendada = ll.estado == E.AGENDADA
    ll.estado, ll.resultado, ll.enlace = E.RESUELTA, str(v.estado), None
    ll.resuelta_en, ll.resuelta_por = v.resuelta_en, actor.id
    _anotar(db, "videollamada.resuelta", ll, actor, resultado=ll.resultado, estaba_agendada=estaba_agendada)
