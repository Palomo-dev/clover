"""Casos de soporte: reclamos del comprador (C16), soporte del rifador (R18) y la cola de A9.

Contrato del servicio (las rutas son delgadas):
    tipos(perfil) -> list[dict]
    abrir_desde_app(db, usuario, perfil, datos) -> SopCaso            # hace commit
    abrir_desde_panel(db, actor, datos) -> SopCaso                    # hace commit
    abrir_caso_sistema(db, usuario_id, tipo, asunto, descripcion, ...) -> SopCaso   # NO hace commit
    propios(db, usuario, perfil, pag) / propio(db, usuario, perfil, numero)
    mensaje_usuario(db, usuario, perfil, numero, texto, adjuntos) / retirar(db, usuario, perfil, numero)
    responder(db, actor, codigo, texto, interno, esperar_usuario)
    resolver(db, actor, codigo, resultado, respuesta, accion, motivo_codigo, motivo_detalle)

Reglas: el estado cambia solo por MAQUINA_CASO (409 TRANSICION_NO_PERMITIDA); los plazos se cuentan en días
hábiles con los festivos del catálogo; cada paso deja historial corto y evento en la bitácora (sin datos sensibles).
"""

import uuid
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control import comun, declaraciones
from app.modulos.soporte_control.modelos import (
    ESTADOS_CASO_ABIERTOS,
    MAQUINA_CASO,
    AreaCaso,
    AutorMensaje,
    EstadoCaso,
    PerfilCaso,
    ResultadoCaso,
    SopCaso,
    SopMensajeCaso,
    TipoCaso,
)

PROPOSITO_ADJUNTO = "adjunto_reclamo"
MAX_ADJUNTOS = 3
DESCRIPCION_MIN, DESCRIPCION_MAX = 20, 1000
MENSAJE_MAX = 2000
RESPUESTA_MIN = 20

TIPOS_POR_PERFIL: dict[str, list[tuple[str, str]]] = {
    PerfilCaso.COMPRADOR: [
        (TipoCaso.PAGO, "Pago o cobro"),
        (TipoCaso.BOLETO, "Mi boleto"),
        (TipoCaso.SORTEO, "Sorteo o resultado"),
        (TipoCaso.ENTREGA, "Entrega del premio"),
        (TipoCaso.CUENTA, "Mi cuenta"),
        (TipoCaso.OTRO, "Otro"),
    ],
    PerfilCaso.RIFADOR: [
        (TipoCaso.LIQUIDACION, "Liquidación o desembolso"),
        (TipoCaso.RIFA, "Mi rifa"),
        (TipoCaso.PAGO, "Pagos de mis compradores"),
        (TipoCaso.ENTREGA, "Entrega del premio"),
        (TipoCaso.CUENTA, "Mi cuenta o documentos"),
        (TipoCaso.OTRO, "Otro"),
    ],
}
TODOS_LOS_TIPOS = {
    **dict(TIPOS_POR_PERFIL[PerfilCaso.RIFADOR]),
    **dict(TIPOS_POR_PERFIL[PerfilCaso.COMPRADOR]),
    TipoCaso.PAGO: "Pago o cobro",
}

ESTADO_LEGIBLE = {
    EstadoCaso.ABIERTO: "Abierto",
    EstadoCaso.EN_TRAMITE: "En trámite",
    EstadoCaso.ESPERANDO_USUARIO: "Esperando tu respuesta",
    EstadoCaso.ESCALADO: "En trámite",
    EstadoCaso.RESUELTO: "Resuelto",
    EstadoCaso.CERRADO_SIN_ACCION: "Cerrado",
    EstadoCaso.RETIRADO: "Cerrado por ti",
}
AREA_LEGIBLE = {AreaCaso.OPERACIONES: "Operaciones", AreaCaso.FINANZAS: "Finanzas", AreaCaso.CUMPLIMIENTO: "Cumplimiento"}
CANAL = {PerfilCaso.COMPRADOR: "app_compradores", PerfilCaso.RIFADOR: "app_rifadores", PerfilCaso.PANEL: "panel"}


def estado_panel(caso: SopCaso) -> str:
    if caso.estado == EstadoCaso.ESCALADO:
        return f"Esperando a {AREA_LEGIBLE.get(caso.area, caso.area)}"
    if caso.estado == EstadoCaso.ESPERANDO_USUARIO:
        return "Esperando al usuario"
    return ESTADO_LEGIBLE.get(caso.estado, caso.estado)


def tipos(perfil: str) -> list[dict[str, str]]:
    return [{"codigo": c, "texto": t} for c, t in TIPOS_POR_PERFIL[perfil]]


def _cambiar(caso: SopCaso, hacia: EstadoCaso) -> None:
    if caso.estado == hacia:
        return
    MAQUINA_CASO.validar(caso.estado, hacia)
    caso.estado = hacia
    caso.actualizado_en = reloj.ahora()


def _bitacora(db: Session, accion: str, caso: SopCaso, actor: Usuario | None, extra: dict | None = None) -> None:
    datos = {
        "codigo": caso.codigo,
        "numero": caso.numero_publico,
        "perfil": caso.perfil,
        "tipo": caso.tipo,
        "estado": caso.estado,
        "rifa_codigo": _rifa_codigo(db, caso),
        **(extra or {}),
    }
    auditoria.registrar(db, accion, "caso_soporte", caso.codigo, actor, datos)


def _rifa_codigo(db: Session, caso: SopCaso) -> str | None:
    if caso.rifa_id is None:
        return None
    return db.scalar(select(Rifa.codigo).where(Rifa.id == caso.rifa_id))


def _validar_texto(texto: str | None, minimo: int, maximo: int, campo: str, codigo: str) -> str:
    limpio = (texto or "").strip()
    if len(limpio) < minimo:
        raise ErrorClover(
            codigo,
            f"Cuéntanos un poco más: escribe al menos {minimo} caracteres.",
            422,
            detalles={"campo": campo, "minimo": minimo},
        )
    if len(limpio) > maximo:
        raise ErrorClover(
            "TEXTO_MUY_LARGO",
            f"El texto no puede pasar de {maximo} caracteres.",
            422,
            detalles={"campo": campo, "maximo": maximo},
        )
    return limpio


def _adjuntos(db: Session, refs: list[str] | None, dueno: uuid.UUID) -> list[str]:
    refs = [r.strip() for r in (refs or []) if r and r.strip()]
    if len(refs) > MAX_ADJUNTOS:
        raise ErrorClover(
            "DEMASIADOS_ADJUNTOS",
            f"Puedes adjuntar hasta {MAX_ADJUNTOS} archivos.",
            422,
            detalles={"campo": "adjuntos", "maximo": MAX_ADJUNTOS},
        )
    for r in refs:
        archivos.validar_referencia(db, r, dueno, {PROPOSITO_ADJUNTO})
    return refs


def _asunto(descripcion: str, tipo: str, asunto: str | None) -> str:
    if asunto and asunto.strip():
        return asunto.strip()[:160]
    primera = descripcion.split("\n", 1)[0].strip()
    for corte in (". ", "? ", "! "):
        if corte in primera:
            primera = primera.split(corte, 1)[0] + corte.strip()
            break
    return (primera[:117] + "…") if len(primera) > 120 else primera or TODOS_LOS_TIPOS.get(tipo, "Caso")


def _numero_publico(db: Session, perfil: str) -> str:
    if perfil == PerfilCaso.COMPRADOR:
        n = db.scalar(text("SELECT nextval('sop_reclamo_seq')"))
        return f"REC-{reloj.hoy_bogota().year}-{n:04d}"
    if perfil == PerfilCaso.RIFADOR:
        n = db.scalar(text("SELECT nextval('sop_soporte_seq')"))
        return f"SP-{n:04d}"
    return f"TMP-{uuid.uuid4().hex[:12]}"  # el del panel es su propio código CS-…; se pone después de insertar


def _nuevo(
    db: Session,
    *,
    perfil: str,
    tipo: str,
    descripcion: str,
    asunto: str | None,
    usuario_id: uuid.UUID | None,
    rifa_id: uuid.UUID | None,
    referencia: str | None,
    adjuntos: list[str],
    area: str = AreaCaso.OPERACIONES,
) -> SopCaso:
    ahora = reloj.ahora()
    caso = SopCaso(
        id=uuid.uuid4(),
        numero_publico=_numero_publico(db, perfil),
        perfil=perfil,
        tipo=tipo,
        asunto=_asunto(descripcion, tipo, asunto),
        descripcion=descripcion,
        usuario_id=usuario_id,
        rifa_id=rifa_id,
        referencia=(referencia or "").strip()[:64] or None,
        adjuntos=adjuntos,
        canal=CANAL[perfil],
        estado=EstadoCaso.ABIERTO,
        area=area,
        recibido_en=ahora,
        vence_en=comun.mas_dias_habiles(db, ahora, declaraciones.P_PLAZO_INTERNO),
        respuesta_antes_de=comun.mas_dias_habiles(db, ahora, declaraciones.P_PLAZO_RECLAMO),
        actualizado_en=ahora,
    )
    db.add(caso)
    db.flush()
    db.refresh(caso)
    if perfil == PerfilCaso.PANEL:
        caso.numero_publico = caso.codigo
    return caso


def _publicar(db: Session, caso: SopCaso) -> None:
    eventos.publicar(
        db,
        "reclamo.abierto",
        {
            "codigo": caso.codigo,
            "numero": caso.numero_publico,
            "perfil": caso.perfil,
            "tipo": caso.tipo,
            "usuario_id": str(caso.usuario_id) if caso.usuario_id else None,
            "rifa_codigo": _rifa_codigo(db, caso),
            "referencia": caso.referencia,
        },
    )


# ---- Desde las apps (C16 y R18) ------------------------------------------------------------------------


def _exigir_perfil(usuario: Usuario, perfil: str) -> None:
    if perfil == PerfilCaso.RIFADOR and not usuario.tiene_rol(Rol.RIFADOR):
        raise ErrorClover("SOLO_RIFADORES", "Esta sección es para rifadores.", 403)


def _rifa_del_usuario(db: Session, usuario: Usuario, perfil: str, rifa_codigo: str | None) -> Rifa | None:
    if not rifa_codigo:
        return None
    rifa = comun.rifa_por_codigo(db, rifa_codigo)
    if perfil == PerfilCaso.RIFADOR and rifa.rifador_id != usuario.id:
        raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
    return rifa


def abrir_desde_app(db: Session, usuario: Usuario, perfil: str, datos: dict[str, Any]) -> SopCaso:
    try:
        _exigir_perfil(usuario, perfil)
        tipo = datos.get("tipo")
        validos = {c for c, _ in TIPOS_POR_PERFIL[perfil]}
        if tipo not in validos:
            raise ErrorClover(
                "TIPO_RECLAMO_REQUERIDO",
                "Elige el tipo de reclamo.",
                422,
                detalles={"campo": "tipo", "opciones": sorted(validos)},
            )
        descripcion = _validar_texto(
            datos.get("descripcion"), DESCRIPCION_MIN, DESCRIPCION_MAX, "descripcion", "DESCRIPCION_CORTA"
        )
        rifa = _rifa_del_usuario(db, usuario, perfil, datos.get("rifa_codigo"))
        adjuntos = _adjuntos(db, datos.get("adjuntos"), usuario.id)
        caso = _nuevo(
            db,
            perfil=perfil,
            tipo=tipo,
            descripcion=descripcion,
            asunto=datos.get("asunto"),
            usuario_id=usuario.id,
            rifa_id=rifa.id if rifa else None,
            referencia=datos.get("referencia"),
            adjuntos=adjuntos,
            area=AreaCaso.FINANZAS if tipo == TipoCaso.LIQUIDACION else AreaCaso.OPERACIONES,
        )
        db.add(
            SopMensajeCaso(
                caso_id=caso.id,
                autor_id=usuario.id,
                autor_tipo=AutorMensaje.USUARIO,
                texto=descripcion,
                adjuntos=adjuntos,
                creado_en=caso.recibido_en,
            )
        )
        comun.evento(db, "Abrió el caso", "", usuario, caso_id=caso.id)
        _bitacora(db, "reclamo.abierto", caso, usuario)
        fecha = caso.respuesta_antes_de.strftime("%d/%m/%Y")
        comun.avisar(
            db,
            usuario,
            f"Recibimos tu reclamo {caso.numero_publico}",
            f"Tu número es {caso.numero_publico}. Te respondemos en máximo "
            f"{declaraciones.valor(db, declaraciones.P_PLAZO_RECLAMO)} días hábiles, antes del {fecha}.",
        )
        _publicar(db, caso)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return caso


def propios(db: Session, usuario: Usuario, perfil: str, pag: Paginacion) -> tuple[list[SopCaso], int]:
    _exigir_perfil(usuario, perfil)
    filtro = (SopCaso.usuario_id == usuario.id, SopCaso.perfil == perfil)
    total = db.scalar(select(func.count()).select_from(SopCaso).where(*filtro)) or 0
    filas = db.scalars(
        select(SopCaso).where(*filtro).order_by(SopCaso.recibido_en.desc()).offset(pag.desde).limit(pag.por_pagina)
    )
    return list(filas), total


def propio(db: Session, usuario: Usuario, perfil: str, numero: str, bloquear: bool = False) -> SopCaso:
    _exigir_perfil(usuario, perfil)
    q = select(SopCaso).where(
        SopCaso.numero_publico == numero.strip().upper(), SopCaso.usuario_id == usuario.id, SopCaso.perfil == perfil
    )
    caso = db.scalar(q.with_for_update() if bloquear else q)
    if caso is None:
        raise NoEncontrado("No encontramos ese reclamo entre los tuyos.", "CASO_NO_ENCONTRADO")
    return caso


def _exigir_abierto(caso: SopCaso) -> None:
    if caso.estado not in ESTADOS_CASO_ABIERTOS:
        raise ErrorClover(
            "CASO_CERRADO",
            "Este caso ya está cerrado. Si necesitas algo más, abre uno nuevo.",
            409,
            detalles={"estado": caso.estado},
        )


def mensaje_usuario(
    db: Session, usuario: Usuario, perfil: str, numero: str, texto: str | None, adjuntos: list[str] | None
) -> SopMensajeCaso:
    try:
        caso = propio(db, usuario, perfil, numero, bloquear=True)
        _exigir_abierto(caso)
        limpio = _validar_texto(texto, 1, MENSAJE_MAX, "texto", "MENSAJE_VACIO")
        refs = _adjuntos(db, adjuntos, usuario.id)
        if caso.estado == EstadoCaso.ESPERANDO_USUARIO:
            _cambiar(caso, EstadoCaso.EN_TRAMITE)
        msg = SopMensajeCaso(
            caso_id=caso.id,
            autor_id=usuario.id,
            autor_tipo=AutorMensaje.USUARIO,
            texto=limpio,
            adjuntos=refs,
            creado_en=reloj.ahora(),
        )
        db.add(msg)
        caso.actualizado_en = msg.creado_en
        comun.evento(db, "Agregó información", "", usuario, caso_id=caso.id)
        _bitacora(db, "reclamo.mensaje_usuario", caso, usuario)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return msg


def retirar(db: Session, usuario: Usuario, perfil: str, numero: str) -> SopCaso:
    try:
        caso = propio(db, usuario, perfil, numero, bloquear=True)
        _exigir_abierto(caso)
        _cambiar(caso, EstadoCaso.RETIRADO)
        caso.resultado = ResultadoCaso.RETIRADO
        caso.cerrado_en = reloj.ahora()
        caso.cerrado_por = usuario.id
        comun.evento(db, "Cerró el reclamo", "", usuario, caso_id=caso.id)
        _bitacora(db, "reclamo.retirado", caso, usuario)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return caso


def mensajes(db: Session, caso: SopCaso, incluir_internos: bool) -> list[dict[str, Any]]:
    q = select(SopMensajeCaso).where(SopMensajeCaso.caso_id == caso.id).order_by(SopMensajeCaso.creado_en)
    if not incluir_internos:
        q = q.where(SopMensajeCaso.interno.is_(False))
    filas = list(db.scalars(q))
    autores = {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_({f.autor_id for f in filas})))}
    salida = []
    for m in filas:
        autor = autores.get(m.autor_id) if m.autor_id else None
        if m.autor_tipo == AutorMensaje.EQUIPO:
            quien = comun.nombre(autor) if (incluir_internos and autor) else "Equipo de soporte de Clover"
        elif m.autor_tipo == AutorMensaje.SISTEMA:
            quien = "Clover"
        else:
            quien = (autor.alias or autor.nombre_publico) if autor else "Usuario"
        salida.append(
            {
                "id": str(m.id),
                "autor": quien,
                "autor_tipo": m.autor_tipo,
                "texto": m.texto,
                "adjuntos": m.adjuntos or [],
                "interno": m.interno,
                "creado_en": m.creado_en,
            }
        )
    return salida


def salida_app(db: Session, caso: SopCaso, con_hilo: bool = False) -> dict[str, Any]:
    rifa = db.get(Rifa, caso.rifa_id) if caso.rifa_id else None
    datos = {
        "numero": caso.numero_publico,
        "tipo": caso.tipo,
        "tipo_texto": TODOS_LOS_TIPOS.get(caso.tipo, caso.tipo),
        "asunto": caso.asunto,
        "estado": caso.estado,
        "estado_texto": ESTADO_LEGIBLE.get(caso.estado, caso.estado),
        "abierto": caso.estado in ESTADOS_CASO_ABIERTOS,
        "rifa": {"codigo": rifa.codigo, "nombre": rifa.nombre_premio} if rifa else None,
        "referencia": caso.referencia,
        "abierto_en": caso.recibido_en,
        "respuesta_antes_de": caso.respuesta_antes_de,
        "cerrado_en": caso.cerrado_en,
        "respuesta_final": caso.respuesta_final,
    }
    if con_hilo:
        datos["mensajes"] = mensajes(db, caso, incluir_internos=False)
    return datos


# ---- Desde el panel (A9) y desde otros módulos ---------------------------------------------------------


def abrir_caso_sistema(
    db: Session,
    usuario_id: uuid.UUID | None,
    tipo: str,
    asunto: str,
    descripcion: str,
    rifa_id: uuid.UUID | None = None,
    referencia: str | None = None,
    area: str = AreaCaso.OPERACIONES,
) -> SopCaso:
    """Caso abierto por el sistema (otro módulo o una regla). NO hace commit."""
    if tipo not in set(TipoCaso):
        tipo = TipoCaso.OTRO
    caso = _nuevo(
        db,
        perfil=PerfilCaso.PANEL,
        tipo=tipo,
        descripcion=descripcion.strip()[:DESCRIPCION_MAX] or asunto,
        asunto=asunto,
        usuario_id=usuario_id,
        rifa_id=rifa_id,
        referencia=referencia,
        adjuntos=[],
        area=area,
    )
    db.add(
        SopMensajeCaso(
            caso_id=caso.id,
            autor_tipo=AutorMensaje.SISTEMA,
            texto=caso.descripcion,
            adjuntos=[],
            interno=True,
            creado_en=caso.recibido_en,
        )
    )
    comun.evento(db, "Abrió el caso", "Sistema", None, caso_id=caso.id)
    _bitacora(db, "caso.abierto", caso, None)
    return caso


def abrir_desde_panel(db: Session, actor: Usuario, datos: dict[str, Any]) -> SopCaso:
    try:
        motivo = motivos.validar(db, "abrir_caso", datos.get("motivo_codigo"), datos.get("motivo_detalle"))
        tipo = datos.get("tipo") or TipoCaso.PAGO
        if tipo not in set(TipoCaso):
            raise ErrorClover("TIPO_INVALIDO", "Elige un tipo de caso válido.", 422, detalles={"campo": "tipo"})
        descripcion = _validar_texto(
            datos.get("descripcion"), DESCRIPCION_MIN, DESCRIPCION_MAX, "descripcion", "DESCRIPCION_CORTA"
        )
        usuario = comun.usuario_por_codigo(db, datos["usuario_codigo"]) if datos.get("usuario_codigo") else None
        rifa = comun.rifa_por_codigo(db, datos["rifa_codigo"]) if datos.get("rifa_codigo") else None
        caso = _nuevo(
            db,
            perfil=PerfilCaso.PANEL,
            tipo=tipo,
            descripcion=descripcion,
            asunto=datos.get("asunto") or motivo.texto,
            usuario_id=usuario.id if usuario else None,
            rifa_id=rifa.id if rifa else None,
            referencia=datos.get("referencia"),
            adjuntos=[],
        )
        caso.responsable_id = actor.id
        caso.motivo_codigo = motivo.codigo
        caso.motivo_detalle = (datos.get("motivo_detalle") or "").strip()
        db.add(
            SopMensajeCaso(
                caso_id=caso.id,
                autor_id=actor.id,
                autor_tipo=AutorMensaje.EQUIPO,
                texto=descripcion,
                adjuntos=[],
                interno=True,
                creado_en=caso.recibido_en,
            )
        )
        _cambiar(caso, EstadoCaso.EN_TRAMITE)
        comun.evento(db, "Abrió el caso", motivo.texto, actor, caso_id=caso.id)
        _bitacora(db, "caso.abierto", caso, actor, {"motivo_codigo": motivo.codigo})
        _publicar(db, caso)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return caso


def por_codigo(db: Session, codigo: str, bloquear: bool = False) -> SopCaso | None:
    q = select(SopCaso).where(SopCaso.codigo == codigo.strip().upper())
    return db.scalar(q.with_for_update() if bloquear else q)


def tomar(db: Session, actor: Usuario, caso: SopCaso, responsable: Usuario) -> None:
    """No hace commit. Asigna y, si estaba abierto, lo pasa a «en trámite»."""
    _exigir_abierto(caso)
    anterior = caso.responsable_id
    caso.responsable_id = responsable.id
    if caso.estado == EstadoCaso.ABIERTO:
        _cambiar(caso, EstadoCaso.EN_TRAMITE)
    caso.actualizado_en = reloj.ahora()
    texto = "Tomó el caso" if responsable.id == actor.id else f"Asignó el caso a {comun.nombre(responsable)}"
    comun.evento(db, texto, "", actor, caso_id=caso.id)
    _bitacora(
        db,
        "caso.asignado",
        caso,
        actor,
        {"responsable": responsable.codigo, "anterior": str(anterior) if anterior else None},
    )


def responder(
    db: Session, actor: Usuario, codigo: str, texto: str | None, interno: bool, esperar_usuario: bool
) -> SopCaso:
    try:
        caso = por_codigo(db, codigo, bloquear=True)
        if caso is None:
            raise NoEncontrado("No encontramos ese caso.", "CASO_NO_ENCONTRADO")
        _exigir_abierto(caso)
        limpio = _validar_texto(texto, 1, MENSAJE_MAX, "texto", "MENSAJE_VACIO")
        if caso.responsable_id is None:
            caso.responsable_id = actor.id
        if not interno:
            _cambiar(caso, EstadoCaso.ESPERANDO_USUARIO if esperar_usuario else EstadoCaso.EN_TRAMITE)
        elif caso.estado == EstadoCaso.ABIERTO:
            _cambiar(caso, EstadoCaso.EN_TRAMITE)
        ahora = reloj.ahora()
        db.add(
            SopMensajeCaso(
                caso_id=caso.id,
                autor_id=actor.id,
                autor_tipo=AutorMensaje.EQUIPO,
                texto=limpio,
                adjuntos=[],
                interno=interno,
                creado_en=ahora,
            )
        )
        caso.actualizado_en = ahora
        comun.evento(db, "Dejó una nota interna" if interno else "Respondió al usuario", "", actor, caso_id=caso.id)
        _bitacora(db, "caso.nota_interna" if interno else "caso.respondido", caso, actor)
        if not interno and caso.usuario_id:
            comun.avisar(
                db,
                db.get(Usuario, caso.usuario_id),
                f"Respondimos tu caso {caso.numero_publico}",
                "Tienes una respuesta del equipo de soporte de Clover. Ábrela en Cuenta y soporte.",
            )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return caso


def escalar(db: Session, actor: Usuario, caso: SopCaso, area: str, motivo_codigo: str, motivo_detalle: str) -> None:
    """No hace commit."""
    _exigir_abierto(caso)
    _cambiar(caso, EstadoCaso.ESCALADO)
    caso.area = area
    comun.evento(db, f"Escaló a {AREA_LEGIBLE[area]}", motivo_detalle, actor, caso_id=caso.id)
    _bitacora(db, "caso.escalado", caso, actor, {"area": area, "motivo_codigo": motivo_codigo})


def resolver(
    db: Session,
    actor: Usuario,
    codigo: str,
    resultado: str,
    respuesta: str | None,
    accion: str | None,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
) -> SopCaso:
    try:
        caso = por_codigo(db, codigo, bloquear=True)
        if caso is None:
            raise NoEncontrado("No encontramos ese caso.", "CASO_NO_ENCONTRADO")
        _exigir_abierto(caso)
        respuesta_limpia = (respuesta or "").strip()
        if resultado == ResultadoCaso.ACCION_TOMADA:
            respuesta_limpia = _validar_texto(
                respuesta, RESPUESTA_MIN, MENSAJE_MAX, "respuesta", "RESPUESTA_REQUERIDA"
            )
            _cambiar(caso, EstadoCaso.RESUELTO)
        elif resultado == ResultadoCaso.SIN_ACCION:
            motivo = motivos.validar(db, "cerrar_sin_accion", motivo_codigo, motivo_detalle)
            caso.motivo_codigo = motivo.codigo
            caso.motivo_detalle = (motivo_detalle or "").strip()
            _cambiar(caso, EstadoCaso.CERRADO_SIN_ACCION)
        else:
            raise ErrorClover(
                "RESULTADO_INVALIDO",
                "Elige cómo se resuelve: con acción o sin acción.",
                422,
                detalles={"campo": "resultado", "opciones": [ResultadoCaso.ACCION_TOMADA, ResultadoCaso.SIN_ACCION]},
            )
        ahora = reloj.ahora()
        caso.resultado = resultado
        caso.accion = (accion or "").strip()[:48] or None
        caso.respuesta_final = respuesta_limpia or None
        caso.cerrado_en = ahora
        caso.cerrado_por = actor.id
        if caso.responsable_id is None:
            caso.responsable_id = actor.id
        if respuesta_limpia:
            db.add(
                SopMensajeCaso(
                    caso_id=caso.id,
                    autor_id=actor.id,
                    autor_tipo=AutorMensaje.EQUIPO,
                    texto=respuesta_limpia,
                    adjuntos=[],
                    creado_en=ahora,
                )
            )
        texto = "Resolvió el caso" if resultado == ResultadoCaso.ACCION_TOMADA else "Cerró el caso sin acción"
        comun.evento(db, texto, caso.accion or caso.motivo_detalle or "", actor, caso_id=caso.id)
        _bitacora(
            db,
            "caso.resuelto" if resultado == ResultadoCaso.ACCION_TOMADA else "caso.cerrado_sin_accion",
            caso,
            actor,
            {"accion": caso.accion, "motivo_codigo": caso.motivo_codigo, "motivo": caso.motivo_detalle},
        )
        if caso.usuario_id and respuesta_limpia:
            comun.avisar(
                db,
                db.get(Usuario, caso.usuario_id),
                f"Cerramos tu caso {caso.numero_publico}",
                "Tu caso tiene respuesta del equipo de soporte de Clover. Ábrela en Cuenta y soporte.",
            )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return caso
