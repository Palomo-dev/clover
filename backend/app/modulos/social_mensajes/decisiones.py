"""Decisiones sobre sanciones: aplicar (A14), apelar (usuario), resolver apelaciones, levantar y la doble
aprobación de expulsiones y de su levantamiento (A15).

Acciones de doble aprobación (registradas en `al_iniciar`):
- `sancion.expulsar` · pide `reportes.sancionar`, aprueba `sanciones.expulsar`, motivos `sancion`, rechazo
  `rechazar_expulsion`. Mientras está pendiente la cuenta queda en suspensión preventiva; al aprobarse rige la
  expulsión (mensajes ocultos, grupos propios a revisión).
- `sancion.levantar_expulsion` · pide `sanciones.decidir`, aprueba `sanciones.expulsar`, motivos `levantar_sancion`.
- `sancion.advertir` · advertencia propuesta al decidir una alerta (A9): pide `reportes.sancionar`, aprueba
  `sanciones.expulsar`, motivos `sancion`, rechazo `rechazar_expulsion`. Mientras espera no rige ni la ve la persona.
Separación de funciones: quien puso la sanción (o pidió la expulsión) no resuelve su apelación ni da la segunda
aprobación (además de «quien pide no aprueba» del núcleo).
"""

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos
from app.modulos.social_mensajes import reglas, sanciones, timbre
from app.modulos.social_mensajes.modelos import (
    MAQUINA_APELACION,
    MAQUINA_CONVERSACION,
    MAQUINA_SANCION,
    Apelacion,
    Caso,
    Conversacion,
    EstadoApelacion,
    EstadoCaso,
    EstadoConversacion,
    EstadoMensaje,
    EstadoSancion,
    Mensaje,
    Sancion,
    TipoConversacion,
    TipoSancion,
)

ACCION_EXPULSAR = "sancion.expulsar"
ACCION_LEVANTAR_EXPULSION = "sancion.levantar_expulsion"
ACCION_ADVERTIR = "sancion.advertir"
ACCIONES_SEGUNDA = (ACCION_EXPULSAR, ACCION_LEVANTAR_EXPULSION, ACCION_ADVERTIR)


def _fecha(d: Any) -> str:
    return d.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y %H:%M") if d else ""


def avisar(
    db: Session, usuario_id: uuid.UUID, asunto: str, cuerpo: str, tipo: str = "cuenta", detalle: str = ""
) -> None:
    """Aviso a la persona (en la app, sin el detalle de la decisión; completo por correo). Nunca rompe la decisión."""
    proveedores.obtener("avisos").avisar(
        db,
        usuario_id,
        tipo,
        asunto,
        detalle or "Mira el detalle en Cuenta y soporte.",
        cuerpo=cuerpo,
        enlace=("cuenta", {}),
    )


def obtener_sancion(db: Session, codigo: str, bloquear: bool = False) -> Sancion:
    q = select(Sancion).where(Sancion.codigo == (codigo or "").strip().upper())
    if bloquear:
        q = q.with_for_update()
    s = db.scalar(q)
    if s is None:
        raise NoEncontrado("No encontramos esa sanción.", "SANCION_NO_ENCONTRADA")
    return s


def _reemplazar_vigentes(db: Session, usuario_id: uuid.UUID, nueva: Sancion) -> None:
    """La nueva suspensión o expulsión reemplaza a la suspensión que estaba rigiendo (A14 «Ya tiene una sanción»)."""
    for s in db.scalars(
        select(Sancion).where(
            Sancion.usuario_id == usuario_id,
            Sancion.id != nueva.id,
            Sancion.estado == EstadoSancion.VIGENTE,
            Sancion.tipo == TipoSancion.SUSPENSION,
        )
    ):
        MAQUINA_SANCION.validar(s.estado, EstadoSancion.REEMPLAZADA)
        s.estado = EstadoSancion.REEMPLAZADA
        nueva.reemplaza_a = s.id


def _avisar_aplicada(db: Session, s: Sancion) -> None:
    texto = {
        TipoSancion.ADVERTENCIA: "Recibiste una advertencia en Clover.",
        TipoSancion.SUSPENSION: f"Tu cuenta quedó suspendida hasta el {_fecha(s.hasta)}.",
    }[TipoSancion(s.tipo)]
    avisar(
        db,
        s.usuario_id,
        "Una decisión sobre tu cuenta",
        f"{texto} {s.detalle_usuario} Puedes apelar una vez en los próximos "
        f"{reglas.parametro(db, 'apelacion_dias_para_apelar')} días desde Cuenta y soporte.",
    )


def aplicar(
    db: Session,
    actor: Usuario,
    usuario_id: uuid.UUID,
    tipo: str,
    dias: int | None,
    motivo_codigo: str | None,
    detalle_usuario: str | None,
    nota_interna: str | None,
    caso: Caso | None,
) -> Sancion:
    """Crea la sanción (no hace commit salvo en la expulsión, que la confirma `aprobaciones.pedir`)."""
    if tipo not in {t.value for t in TipoSancion}:
        raise ErrorClover("SANCION_INVALIDA", "Elige advertencia, suspensión o expulsión.", 422)
    motivo = motivos.validar(db, reglas.LISTA_SANCION, motivo_codigo, detalle_usuario)
    if actor.id == usuario_id:
        raise ErrorClover("SANCION_PROPIA", "No puedes sancionarte a ti mismo.", 422)
    ahora = reloj.ahora()
    hasta = None
    if tipo == TipoSancion.SUSPENSION:
        opciones = [int(d) for d in reglas.parametro(db, "suspension_dias_opciones")]
        if dias not in opciones:
            raise ErrorClover(
                "DURACION_INVALIDA",
                "Elige una duración de la lista: " + ", ".join(f"{d} días" for d in opciones) + ".",
                422,
                detalles={"opciones": opciones},
            )
        hasta = ahora + timedelta(days=int(dias))
    else:
        dias = None
    s = Sancion(
        usuario_id=usuario_id,
        tipo=tipo,
        estado=EstadoSancion.POR_APROBAR if tipo == TipoSancion.EXPULSION else EstadoSancion.VIGENTE,
        dias=dias,
        desde=ahora,
        hasta=hasta,
        motivo_codigo=motivo.codigo,
        detalle_usuario=(detalle_usuario or "").strip(),
        nota_interna=(nota_interna or "").strip() or None,
        decidida_por=actor.id,
        caso_id=caso.id if caso else None,
    )
    db.add(s)
    db.flush()
    db.refresh(s)
    if tipo == TipoSancion.SUSPENSION:
        _reemplazar_vigentes(db, usuario_id, s)
    datos = {"codigo": s.codigo, "usuario": str(usuario_id), "tipo": tipo, "dias": dias, "motivo": motivo.codigo}
    auditoria.registrar(
        db,
        "sancion.aplicada" if tipo != TipoSancion.EXPULSION else "sancion.expulsion_pedida",
        "sancion",
        s.codigo,
        actor,
        datos,
    )
    if tipo == TipoSancion.EXPULSION:
        ap = aprobaciones.pedir(
            db, actor, ACCION_EXPULSAR, s.codigo, motivo.codigo, detalle_usuario, {"usuario_id": str(usuario_id)}
        )
        s.aprobacion_id = ap.id
        return s
    eventos.publicar(db, "sancion.aplicada", {**datos, "hasta": hasta.isoformat() if hasta else None})
    _avisar_aplicada(db, s)
    return s


# ---- Advertencia propuesta desde otra pantalla -----------------------------------------------------------------


def proponer_advertencia(
    db: Session, actor: Usuario, usuario_id: uuid.UUID, motivo_codigo: str, detalle_usuario: str, nota: str
) -> Sancion:
    """Una advertencia por aprobar. Sin commit: es parte de la decisión que la propone."""
    motivo = motivos.validar(db, reglas.LISTA_SANCION, motivo_codigo, detalle_usuario)
    if actor.id == usuario_id:
        raise ErrorClover("SANCION_PROPIA", "No puedes sancionarte a ti mismo.", 422)
    s = Sancion(
        usuario_id=usuario_id,
        tipo=TipoSancion.ADVERTENCIA,
        estado=EstadoSancion.POR_APROBAR,
        desde=reloj.ahora(),
        motivo_codigo=motivo.codigo,
        detalle_usuario=detalle_usuario.strip(),
        nota_interna=nota.strip() or None,
        decidida_por=actor.id,
    )
    db.add(s)
    db.flush()
    db.refresh(s)
    auditoria.registrar(
        db,
        "sancion.advertencia_pedida",
        "sancion",
        s.codigo,
        actor,
        {"codigo": s.codigo, "usuario": str(usuario_id), "tipo": s.tipo, "motivo": motivo.codigo},
    )
    datos = {"usuario_id": str(usuario_id)}
    ap = aprobaciones.pedir(db, actor, ACCION_ADVERTIR, s.codigo, motivo.codigo, detalle_usuario, datos, commit=False)
    s.aprobacion_id = ap.id
    db.flush()
    return s


def _al_aprobar_advertencia(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    s = obtener_sancion(db, ap.objeto_id, bloquear=True)
    MAQUINA_SANCION.validar(s.estado, EstadoSancion.VIGENTE)
    s.estado = EstadoSancion.VIGENTE
    s.desde = reloj.ahora()  # el plazo para apelar corre desde que la persona se entera
    s.datos = {**(s.datos or {}), "segunda_aprobacion_por": str(actor.id)}
    datos = {"codigo": s.codigo, "usuario": str(s.usuario_id), "tipo": s.tipo, "dias": None, "motivo": s.motivo_codigo}
    auditoria.registrar(db, "sancion.aplicada", "sancion", s.codigo, actor, {**datos, "aprobacion": ap.codigo})
    eventos.publicar(db, "sancion.aplicada", {**datos, "hasta": None})
    _avisar_aplicada(db, s)
    return {"sancion": s.codigo, "estado": s.estado}


def _validar_pedido_advertencia(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    s = obtener_sancion(db, objeto_id)
    if s.tipo != TipoSancion.ADVERTENCIA or s.estado != EstadoSancion.POR_APROBAR:
        raise Conflicto("SANCION_NO_PENDIENTE", "Esa sanción no es una advertencia por aprobar.")
    return {**datos, "usuario_id": str(s.usuario_id)}


# ---- Expulsión: efecto al aprobarse ----------------------------------------------------------------------------


def _ocultar_mensajes_de(db: Session, usuario_id: uuid.UUID, motivo: str) -> int:
    r = db.execute(
        update(Mensaje)
        .where(Mensaje.autor_id == usuario_id, Mensaje.estado == EstadoMensaje.VISIBLE)
        .values(estado=EstadoMensaje.OCULTO, oculto_motivo=motivo, cambiado_en=reloj.ahora())
    )
    return int(r.rowcount or 0)


def _grupos_a_revision(db: Session, usuario: uuid.UUID, actor: Usuario) -> list[str]:
    from app.modulos.social_mensajes import reportes

    codigos = []
    for conv in db.scalars(
        select(Conversacion).where(
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.creado_por == usuario,
            Conversacion.estado == EstadoConversacion.ACTIVA,
        )
    ):
        MAQUINA_CONVERSACION.validar(conv.estado, EstadoConversacion.EN_REVISION)
        conv.estado = EstadoConversacion.EN_REVISION
        caso = reportes.caso_de_sistema(db, "grupo", str(conv.id), usuario, "otro", "Grupo de una cuenta expulsada")
        codigos.append(caso.codigo)
        eventos.publicar(db, "grupo.en_revision", {"conversacion_id": str(conv.id), "motivo": "expulsion_del_creador"})
    return codigos


def _al_aprobar_expulsion(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    s = obtener_sancion(db, ap.objeto_id, bloquear=True)
    if s.decidida_por == actor.id:
        raise _separacion("Tú pediste esta expulsión: la segunda aprobación la da otra persona.")
    MAQUINA_SANCION.validar(s.estado, EstadoSancion.VIGENTE)
    s.estado = EstadoSancion.VIGENTE
    s.desde = reloj.ahora()
    s.datos = {**(s.datos or {}), "segunda_aprobacion_por": str(actor.id)}
    _reemplazar_vigentes(db, s.usuario_id, s)
    ocultos = _ocultar_mensajes_de(db, s.usuario_id, "expulsion")
    grupos = _grupos_a_revision(db, s.usuario_id, actor)
    auditoria.registrar(
        db,
        "sancion.expulsion_confirmada",
        "sancion",
        s.codigo,
        actor,
        {"mensajes_ocultos": ocultos, "casos_grupos": grupos},
    )
    eventos.publicar(
        db,
        "sancion.aplicada",
        {
            "codigo": s.codigo,
            "usuario": str(s.usuario_id),
            "tipo": "expulsion",
            "hasta": None,
            "motivo": s.motivo_codigo,
        },
    )
    avisar(
        db,
        s.usuario_id,
        "Tu cuenta de Clover se cerró",
        f"Cerramos tu cuenta por una expulsión. {s.detalle_usuario} Tus boletos vigentes siguen siendo válidos para el "
        f"sorteo. Puedes apelar una vez en los próximos {reglas.parametro(db, 'apelacion_dias_para_apelar')} días.",
    )
    timbre.tocar()
    return {"sancion": s.codigo, "mensajes_ocultos": ocultos, "grupos_en_revision": grupos}


def _validar_pedido_expulsion(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    s = obtener_sancion(db, objeto_id)
    if s.tipo != TipoSancion.EXPULSION or s.estado != EstadoSancion.POR_APROBAR:
        raise Conflicto("SANCION_NO_PENDIENTE", "Esa sanción no es una expulsión por aprobar.")
    return {**datos, "usuario_id": str(s.usuario_id)}


def _separacion(texto: str) -> ErrorClover:
    return ErrorClover("SEPARACION_DE_FUNCIONES", texto, 409)


def _sep_expulsion(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    if paso == "pedir":
        return None
    s = db.scalar(select(Sancion).where(Sancion.codigo == ap.objeto_id))
    if s is not None and s.usuario_id == actor.id:
        return "Esta sanción es sobre ti: la decide otra persona del equipo."
    if s is not None and s.decidida_por == actor.id:
        return "Tú pusiste esta sanción: la segunda aprobación la da otra persona."
    return None


# ---- Levantar ----------------------------------------------------------------------------------------------------


def _levantar(db: Session, s: Sancion, actor: Usuario, motivo_codigo: str, respuesta: str | None) -> None:
    MAQUINA_SANCION.validar(s.estado, EstadoSancion.LEVANTADA)
    s.estado = EstadoSancion.LEVANTADA
    s.levantada_por = actor.id
    s.levantada_en = reloj.ahora()
    s.levantada_motivo = motivo_codigo
    if s.tipo == TipoSancion.EXPULSION:
        # Vuelven sus mensajes ocultos por la expulsión (no los que moderación ocultó por un reporte).
        db.execute(
            update(Mensaje)
            .where(Mensaje.autor_id == s.usuario_id, Mensaje.oculto_motivo == "expulsion")
            .values(estado=EstadoMensaje.VISIBLE, oculto_motivo=None, cambiado_en=reloj.ahora())
        )
    auditoria.registrar(db, "sancion.levantada", "sancion", s.codigo, actor, {"motivo": motivo_codigo, "tipo": s.tipo})
    eventos.publicar(
        db,
        "sancion.levantada",
        {"codigo": s.codigo, "usuario": str(s.usuario_id), "tipo": s.tipo, "motivo": motivo_codigo},
    )
    if respuesta:
        avisar(db, s.usuario_id, "Levantamos una sanción de tu cuenta", respuesta)
    timbre.tocar()


def _al_aprobar_levantamiento(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    s = obtener_sancion(db, ap.objeto_id, bloquear=True)
    if s.decidida_por == actor.id:
        raise _separacion("Tú pusiste esta sanción: el levantamiento lo aprueba otra persona.")
    _levantar(db, s, actor, ap.motivo_codigo, (ap.datos or {}).get("respuesta"))
    s.levantamiento_aprobacion_id = ap.id
    apel = db.scalar(select(Apelacion).where(Apelacion.sancion_id == s.id))
    if apel is not None and apel.estado == EstadoApelacion.POR_RESOLVER:
        apel.estado = EstadoApelacion.LEVANTADA
        apel.resuelta_por = actor.id
        apel.resuelta_en = reloj.ahora()
        apel.motivo_codigo = ap.motivo_codigo
        apel.respuesta = (ap.datos or {}).get("respuesta")
    return {"sancion": s.codigo, "estado": s.estado}


def _validar_pedido_levantamiento(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    s = obtener_sancion(db, objeto_id)
    if s.tipo != TipoSancion.EXPULSION or s.estado != EstadoSancion.VIGENTE:
        raise Conflicto("SANCION_NO_VIGENTE", "Solo se pide levantar una expulsión vigente.")
    if s.usuario_id == actor.id:
        raise _separacion("Esta sanción es sobre ti: el levantamiento lo pide otra persona.")
    if s.decidida_por == actor.id:
        raise _separacion("Tú pusiste esta expulsión: el levantamiento lo pide otra persona.")
    return datos


def _sep_levantamiento(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    s = db.scalar(select(Sancion).where(Sancion.codigo == ap.objeto_id))
    if s is None:
        return None
    if s.usuario_id == actor.id:
        return "Esta sanción es sobre ti: la decide otra persona del equipo."
    if s.decidida_por == actor.id or (s.datos or {}).get("segunda_aprobacion_por") == str(actor.id):
        return "Tú decidiste esta expulsión: el levantamiento lo aprueba otra persona."
    return None


def registrar_acciones() -> None:
    aprobaciones.registrar_accion(
        ACCION_EXPULSAR,
        "sancion",
        "reportes.sancionar",
        "sanciones.expulsar",
        _al_aprobar_expulsion,
        _validar_pedido_expulsion,
        _sep_expulsion,
        lista_motivos=reglas.LISTA_SANCION,
        lista_rechazo=reglas.LISTA_RECHAZAR_EXPULSION,
        titulo="Expulsar una cuenta",
    )
    aprobaciones.registrar_accion(
        ACCION_LEVANTAR_EXPULSION,
        "sancion",
        "sanciones.decidir",
        "sanciones.expulsar",
        _al_aprobar_levantamiento,
        _validar_pedido_levantamiento,
        _sep_levantamiento,
        lista_motivos=reglas.LISTA_LEVANTAR,
        titulo="Levantar una expulsión",
    )
    aprobaciones.registrar_accion(
        ACCION_ADVERTIR,
        "sancion",
        "reportes.sancionar",
        "sanciones.expulsar",
        _al_aprobar_advertencia,
        _validar_pedido_advertencia,
        _sep_expulsion,
        lista_motivos=reglas.LISTA_SANCION,
        lista_rechazo=reglas.LISTA_RECHAZAR_EXPULSION,
        titulo="Poner una advertencia",
    )


def _accion_pendiente(s: Sancion) -> str:
    """Qué espera la sanción: ponerla (expulsión o advertencia) o levantar la expulsión."""
    if s.estado != EstadoSancion.POR_APROBAR:
        return ACCION_LEVANTAR_EXPULSION
    return ACCION_ADVERTIR if s.tipo == TipoSancion.ADVERTENCIA else ACCION_EXPULSAR


def aprobacion_de(db: Session, s: Sancion, accion: str = ACCION_EXPULSAR) -> Aprobacion | None:
    if s.aprobacion_id is not None and accion != ACCION_LEVANTAR_EXPULSION:
        ap = db.get(Aprobacion, s.aprobacion_id)
        return ap if ap is not None and ap.accion == accion else None
    return db.scalar(
        select(Aprobacion)
        .where(Aprobacion.accion == accion, Aprobacion.objeto_id == s.codigo)
        .order_by(Aprobacion.pedida_en.desc())
        .limit(1)
    )


def sincronizar(db: Session, s: Sancion) -> None:
    """Si lo pedido se rechazó o se retiró (aquí o en /admin/aprobaciones), la sanción queda «rechazada»."""
    if s.estado != EstadoSancion.POR_APROBAR:
        return
    ap = aprobacion_de(db, s, _accion_pendiente(s))
    if ap is not None and ap.estado in (EstadoAprobacion.RECHAZADA, EstadoAprobacion.CANCELADA):
        s.estado = EstadoSancion.RECHAZADA
        s.datos = {**(s.datos or {}), "rechazo": ap.rechazo_motivo_codigo}


# ---- A15: operaciones del panel ------------------------------------------------------------------------------


def segunda_aprobacion(db: Session, actor: Usuario, codigo: str, nota: str | None) -> Sancion:
    s = obtener_sancion(db, codigo)
    accion = _accion_pendiente(s)
    ap = aprobacion_de(db, s, accion)
    if ap is None or ap.estado != EstadoAprobacion.PENDIENTE:
        raise Conflicto("SIN_APROBACION_PENDIENTE", "Esta sanción no espera una segunda aprobación.")
    aprobaciones.aprobar(db, actor, str(ap.id), nota)
    db.refresh(s)
    return s


def rechazar_aprobacion(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle: str | None
) -> Sancion:
    s = obtener_sancion(db, codigo)
    accion = _accion_pendiente(s)
    ap = aprobacion_de(db, s, accion)
    if ap is None or ap.estado != EstadoAprobacion.PENDIENTE:
        raise Conflicto("SIN_APROBACION_PENDIENTE", "Esta sanción no espera una segunda aprobación.")
    aprobaciones.rechazar(db, actor, str(ap.id), motivo_codigo, detalle)
    s = obtener_sancion(db, codigo, bloquear=True)
    sincronizar(db, s)
    auditoria.registrar(
        db, "sancion.aprobacion_rechazada", "sancion", s.codigo, actor, {"accion": accion, "motivo": motivo_codigo}
    )
    db.commit()
    timbre.tocar()
    return s


def levantar(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, respuesta: str | None
) -> dict[str, Any]:
    """Advertencia o suspensión: inmediato. Expulsión: pide la doble aprobación."""
    s = obtener_sancion(db, codigo, bloquear=True)
    motivos.validar(db, reglas.LISTA_LEVANTAR, motivo_codigo, respuesta)
    if s.tipo == TipoSancion.EXPULSION:
        if s.estado != EstadoSancion.VIGENTE:
            raise Conflicto("SANCION_NO_VIGENTE", "Solo se levanta una expulsión vigente.")
        ap = aprobaciones.pedir(
            db,
            actor,
            ACCION_LEVANTAR_EXPULSION,
            s.codigo,
            motivo_codigo,
            respuesta,
            {"respuesta": (respuesta or "").strip()},
        )
        s = obtener_sancion(db, codigo, bloquear=True)
        s.levantamiento_aprobacion_id = ap.id
        db.commit()
        return {"sancion": s.codigo, "estado": s.estado, "aprobacion": ap.codigo, "falta_segunda_aprobacion": True}
    if s.usuario_id == actor.id:
        raise _separacion("Esta sanción es sobre ti: la levanta otra persona del equipo.")
    if s.decidida_por == actor.id:
        raise _separacion("Tú pusiste esta sanción: la levanta otra persona del equipo.")
    _levantar(db, s, actor, motivo_codigo or "", respuesta)
    apel = db.scalar(select(Apelacion).where(Apelacion.sancion_id == s.id))
    if apel is not None and apel.estado == EstadoApelacion.POR_RESOLVER:
        apel.estado = EstadoApelacion.LEVANTADA
        apel.resuelta_por = actor.id
        apel.resuelta_en = reloj.ahora()
        apel.motivo_codigo = motivo_codigo
        apel.respuesta = (respuesta or "").strip()
    db.commit()
    return {"sancion": s.codigo, "estado": s.estado, "falta_segunda_aprobacion": False}


# ---- Apelaciones ------------------------------------------------------------------------------------------------


def apelar(db: Session, usuario: Usuario, codigo: str, texto: str | None) -> Apelacion:
    s = obtener_sancion(db, codigo, bloquear=True)
    if s.usuario_id != usuario.id:
        raise NoEncontrado("No encontramos esa sanción.", "SANCION_NO_ENCONTRADA")
    if s.estado != EstadoSancion.VIGENTE:
        raise Conflicto("SANCION_NO_APELABLE", "Esta sanción ya no está vigente: no hace falta apelarla.")
    if db.scalar(select(Apelacion.id).where(Apelacion.sancion_id == s.id)) is not None:
        raise Conflicto("YA_APELASTE", "Ya apelaste esta sanción. Solo se puede apelar una vez.")
    plazo = int(reglas.parametro(db, "apelacion_dias_para_apelar"))
    ahora = reloj.ahora()
    if ahora > s.desde + timedelta(days=plazo):
        raise Conflicto(
            "PLAZO_APELACION_VENCIDO", f"El plazo para apelar ({plazo} días) ya pasó.", detalles={"dias": plazo}
        )
    texto = (texto or "").strip()
    if len(texto) < 20:
        raise ErrorClover(
            "APELACION_CORTA", "Cuéntanos con al menos 20 caracteres por qué apelas.", 422, detalles={"minimo": 20}
        )
    if len(texto) > 1000:
        raise ErrorClover(
            "APELACION_LARGA", "La apelación puede tener hasta 1.000 caracteres.", 422, detalles={"maximo": 1000}
        )
    a = Apelacion(
        sancion_id=s.id,
        usuario_id=usuario.id,
        texto=texto,
        estado=EstadoApelacion.POR_RESOLVER,
        vence_en=ahora + timedelta(hours=int(reglas.parametro(db, "apelacion_horas_respuesta"))),
    )
    db.add(a)
    db.flush()
    db.refresh(a)
    auditoria.registrar(db, "sancion.apelada", "sancion", s.codigo, usuario, {"apelacion": a.codigo})
    db.commit()
    return a


def obtener_apelacion(db: Session, codigo: str, bloquear: bool = False) -> Apelacion:
    q = select(Apelacion).where(Apelacion.codigo == (codigo or "").strip().upper())
    if bloquear:
        q = q.with_for_update()
    a = db.scalar(q)
    if a is None:
        raise NoEncontrado("No encontramos esa apelación.", "APELACION_NO_ENCONTRADA")
    return a


def _resolver_apelacion(
    db: Session, actor: Usuario, codigo: str, lista: str, motivo_codigo: str | None, respuesta: str | None
) -> tuple[Apelacion, Sancion]:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    a = obtener_apelacion(db, codigo, bloquear=True)
    s = db.get(Sancion, a.sancion_id, with_for_update=True)
    assert s is not None
    if s.usuario_id == actor.id:
        raise _separacion("Esta sanción es sobre ti: su apelación la resuelve otra persona.")
    if s.decidida_por == actor.id or (s.datos or {}).get("segunda_aprobacion_por") == str(actor.id):
        raise _separacion("Tú decidiste esta sanción: su apelación la resuelve otra persona.")
    motivos.validar(db, lista, motivo_codigo, respuesta)
    return a, s


def _cerrar_apelacion(
    a: Apelacion, actor: Usuario, estado: str, motivo_codigo: str | None, respuesta: str | None
) -> None:
    MAQUINA_APELACION.validar(a.estado, estado)
    a.estado = estado
    a.resuelta_por = actor.id
    a.resuelta_en = reloj.ahora()
    a.motivo_codigo = motivo_codigo
    a.respuesta = (respuesta or "").strip()


def confirmar_apelacion(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, respuesta: str | None
) -> Apelacion:
    a, s = _resolver_apelacion(db, actor, codigo, reglas.LISTA_CONFIRMAR, motivo_codigo, respuesta)
    _cerrar_apelacion(a, actor, EstadoApelacion.CONFIRMADA, motivo_codigo, respuesta)
    auditoria.registrar(
        db, "apelacion.confirmada", "sancion", s.codigo, actor, {"apelacion": a.codigo, "motivo": motivo_codigo}
    )
    avisar(db, a.usuario_id, "Respondimos tu apelación", a.respuesta or "")
    db.commit()
    return a


def levantar_por_apelacion(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, respuesta: str | None
) -> dict[str, Any]:
    a, s = _resolver_apelacion(db, actor, codigo, reglas.LISTA_LEVANTAR, motivo_codigo, respuesta)
    if s.tipo == TipoSancion.EXPULSION:
        db.rollback()
        return levantar(db, actor, s.codigo, motivo_codigo, respuesta)
    _levantar(db, s, actor, motivo_codigo or "", None)
    _cerrar_apelacion(a, actor, EstadoApelacion.LEVANTADA, motivo_codigo, respuesta)
    avisar(db, a.usuario_id, "Respondimos tu apelación", a.respuesta or "")
    db.commit()
    return {"apelacion": a.codigo, "estado": a.estado, "sancion": s.codigo, "falta_segunda_aprobacion": False}


def cambiar_por_apelacion(
    db: Session,
    actor: Usuario,
    codigo: str,
    nuevo_tipo: str,
    dias: int | None,
    motivo_codigo: str | None,
    respuesta: str | None,
) -> dict[str, Any]:
    """A15 «Cambiar la sanción»: a advertencia o a una suspensión más corta (nunca más dura por apelación)."""
    a, s = _resolver_apelacion(db, actor, codigo, reglas.LISTA_LEVANTAR, motivo_codigo, respuesta)
    if s.tipo == TipoSancion.EXPULSION:
        raise ErrorClover("CAMBIO_NO_PERMITIDO", "Una expulsión se confirma o se levanta (con doble aprobación).", 422)
    if nuevo_tipo == TipoSancion.SUSPENSION:
        opciones = [int(d) for d in reglas.parametro(db, "suspension_dias_opciones")]
        if dias not in opciones or (s.tipo == TipoSancion.SUSPENSION and dias >= (s.dias or 0)):
            raise ErrorClover(
                "DURACION_INVALIDA",
                "Elige una suspensión más corta que la actual.",
                422,
                detalles={"opciones": opciones},
            )
    elif nuevo_tipo != TipoSancion.ADVERTENCIA:
        raise ErrorClover(
            "SANCION_INVALIDA", "La sanción puede cambiar a advertencia o a una suspensión más corta.", 422
        )
    if s.tipo == TipoSancion.ADVERTENCIA:
        raise ErrorClover("CAMBIO_NO_PERMITIDO", "Una advertencia se confirma o se levanta.", 422)
    MAQUINA_SANCION.validar(s.estado, EstadoSancion.REEMPLAZADA)
    s.estado = EstadoSancion.REEMPLAZADA
    nueva = Sancion(
        usuario_id=s.usuario_id,
        tipo=nuevo_tipo,
        estado=EstadoSancion.VIGENTE,
        dias=dias if nuevo_tipo == TipoSancion.SUSPENSION else None,
        desde=s.desde,
        hasta=s.desde + timedelta(days=int(dias)) if nuevo_tipo == TipoSancion.SUSPENSION and dias else None,
        motivo_codigo=s.motivo_codigo,
        detalle_usuario=s.detalle_usuario,
        nota_interna=f"Cambiada por la apelación {a.codigo}",
        decidida_por=actor.id,
        caso_id=s.caso_id,
        reemplaza_a=s.id,
        datos={"por_apelacion": a.codigo},
    )
    db.add(nueva)
    db.flush()
    db.refresh(nueva)
    _cerrar_apelacion(a, actor, EstadoApelacion.CAMBIADA, motivo_codigo, respuesta)
    auditoria.registrar(
        db,
        "apelacion.sancion_cambiada",
        "sancion",
        s.codigo,
        actor,
        {"apelacion": a.codigo, "nueva": nueva.codigo, "tipo": nuevo_tipo, "dias": dias},
    )
    eventos.publicar(
        db,
        "sancion.levantada",
        {"codigo": s.codigo, "usuario": str(s.usuario_id), "tipo": s.tipo, "motivo": "cambiada"},
    )
    avisar(db, a.usuario_id, "Respondimos tu apelación", a.respuesta or "")
    db.commit()
    timbre.tocar()
    return {
        "apelacion": a.codigo,
        "estado": a.estado,
        "sancion": nueva.codigo,
        "tipo": nueva.tipo,
        "hasta": nueva.hasta,
    }


# ---- Lo que ve el usuario ------------------------------------------------------------------------------------


def mias(db: Session, usuario: Usuario) -> dict[str, Any]:
    filas = list(db.scalars(select(Sancion).where(Sancion.usuario_id == usuario.id).order_by(Sancion.creada_en.desc())))
    apelaciones = {a.sancion_id: a for a in db.scalars(select(Apelacion).where(Apelacion.usuario_id == usuario.id))}
    plazo = int(reglas.parametro(db, "apelacion_dias_para_apelar"))
    ahora = reloj.ahora()
    items = []
    for s in filas:
        estado = sanciones.estado_efectivo(db, s, ahora)
        if estado == EstadoSancion.RECHAZADA:
            continue  # una expulsión que no se aprobó no es una sanción para el usuario
        if estado == EstadoSancion.POR_APROBAR and s.tipo == TipoSancion.ADVERTENCIA:
            continue  # propuesta: no rige hasta que la apruebe otra persona
        a = apelaciones.get(s.id)
        limite = s.desde + timedelta(days=plazo)
        items.append(
            {
                "codigo": s.codigo,
                "tipo": s.tipo,
                "estado": "por_aprobar" if estado == EstadoSancion.POR_APROBAR else estado,
                "preventiva": estado == EstadoSancion.POR_APROBAR,
                "dias": s.dias,
                "desde": s.desde,
                "hasta": s.hasta,
                "motivo": s.motivo_codigo,
                "detalle": s.detalle_usuario,
                "puede_apelar": estado == EstadoSancion.VIGENTE and a is None and ahora <= limite,
                "apelar_hasta": limite,
                "apelacion": {
                    "codigo": a.codigo,
                    "estado": a.estado,
                    "respuesta": a.respuesta,
                    "enviada_en": a.creada_en,
                }
                if a
                else None,
            }
        )
    return {"vigente": sanciones.resumen(sanciones.efecto(db, usuario.id)), "items": items}


def caso_cerrado(
    db: Session, caso: Caso, actor: Usuario, estado: str, decision: dict[str, Any], sancion: Sancion | None
) -> None:
    from app.modulos.social_mensajes.modelos import MAQUINA_CASO

    MAQUINA_CASO.validar(caso.estado, estado)
    caso.estado = estado
    caso.resuelto_por = actor.id
    caso.resuelto_en = reloj.ahora()
    caso.decision = decision
    caso.sancion_id = sancion.id if sancion else None
    _ = EstadoCaso  # estados válidos: ver modelos
