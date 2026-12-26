"""Cola de A9 (casos de soporte, alertas de fraude y bloqueos en chats) y su detalle. Solo lectura.

resumen(db, lector) -> dict
cola(db, lector, pestana, segmento, mios, rifa, responsable, q, pag) -> (items, total)
detalle(db, lector, codigo) -> dict
"""

import uuid
from typing import Any

from sqlalchemy import Select, String, case, cast, func, or_, select
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, Reserva
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control import alertas, casos, comun
from app.modulos.soporte_control.modelos import (
    ESTADOS_ALERTA_ABIERTOS,
    ESTADOS_CASO_ABIERTOS,
    ClaseAlerta,
    SopAlerta,
    SopBloqueo,
    SopCaso,
)

PESTANAS = {"soporte", "alertas", "chats"}
ESTADO_ALERTA_TEXTO = {
    "abierta": "Abierta",
    "en_revision": "En revisión",
    "escalada": "Escalada",
    "descartada": "Descartada",
    "accion_tomada": "Decidida",
}
AVISO_ALERTAS = (
    "Las alertas las marca el asistente o una regla automática. Son sugerencias: nada se bloquea ni se sanciona "
    "hasta que una persona decida."
)


def _patron(texto: str) -> str:
    limpio = texto.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{limpio}%"


def resumen(db: Session, lector: Usuario) -> dict[str, Any]:
    soporte = db.scalar(select(func.count()).select_from(SopCaso).where(SopCaso.estado.in_(ESTADOS_CASO_ABIERTOS))) or 0
    por_clase = dict(
        db.execute(
            select(SopAlerta.clase, func.count())
            .where(SopAlerta.estado.in_(ESTADOS_ALERTA_ABIERTOS))
            .group_by(SopAlerta.clase)
        ).all()
    )
    mios = (
        db.scalar(
            select(func.count())
            .select_from(SopCaso)
            .where(SopCaso.estado.in_(ESTADOS_CASO_ABIERTOS), SopCaso.responsable_id == lector.id)
        )
        or 0
    )
    mios += (
        db.scalar(
            select(func.count())
            .select_from(SopAlerta)
            .where(SopAlerta.estado.in_(ESTADOS_ALERTA_ABIERTOS), SopAlerta.responsable_id == lector.id)
        )
        or 0
    )
    fraude, chat = por_clase.get(ClaseAlerta.FRAUDE, 0), por_clase.get(ClaseAlerta.CHAT, 0)
    total = soporte + fraude + chat
    bloqueadas = db.scalar(select(func.count()).select_from(SopBloqueo).where(SopBloqueo.estado == "vigente")) or 0
    return {
        "pendientes": total,
        "soporte": soporte,
        "alertas": fraude,
        "chats": chat,
        "asignados_a_mi": mios,
        "cuentas_bloqueadas": bloqueadas,
        "texto": (
            f"{total} pendientes · {soporte} casos de soporte · {fraude} alertas de fraude · {chat} bloqueos en chats"
        ),
        "aviso_alertas": AVISO_ALERTAS,
    }


def _filtros_comunes(q: Select, modelo: Any, mios: bool, lector: Usuario, rifa: str | None, responsable: str | None):  # type: ignore[no-untyped-def]
    if mios:
        q = q.where(modelo.responsable_id == lector.id)
    if rifa:
        q = q.where(modelo.rifa_id.in_(select(Rifa.id).where(Rifa.codigo == rifa.strip().upper())))
    if responsable:
        q = q.where(
            modelo.responsable_id.in_(
                select(Usuario.id).where(
                    or_(
                        Usuario.codigo == responsable.strip().upper(),
                        Usuario.usuario_panel == responsable.strip().lower(),
                    )
                )
            )
        )
    return q


def _usuarios(db: Session, ids: set[Any]) -> dict[uuid.UUID, Usuario]:
    ids = {uuid.UUID(str(i)) for i in ids if i}
    return {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_(ids)))} if ids else {}


def _rifas(db: Session, ids: set[Any]) -> dict[uuid.UUID, Rifa]:
    ids = {i for i in ids if i}
    return {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_(ids)))} if ids else {}


def cola(
    db: Session,
    lector: Usuario,
    pestana: str,
    segmento: str,
    mios: bool,
    rifa: str | None,
    responsable: str | None,
    q: str | None,
    pag: Paginacion,
) -> tuple[list[dict[str, Any]], int]:
    if pestana not in PESTANAS:
        raise ErrorClover("PESTANA_INVALIDA", "La pestaña es soporte, alertas o chats.", 422)
    abiertos = segmento != "cerrados"
    if pestana == "soporte":
        consulta = select(SopCaso).where(
            SopCaso.estado.in_(ESTADOS_CASO_ABIERTOS) if abiertos else SopCaso.estado.not_in(ESTADOS_CASO_ABIERTOS)
        )
        consulta = _filtros_comunes(consulta, SopCaso, mios, lector, rifa, responsable)
        if q:
            p = _patron(q)
            consulta = consulta.where(
                or_(
                    SopCaso.codigo.ilike(p),
                    SopCaso.numero_publico.ilike(p),
                    SopCaso.asunto.ilike(p),
                    SopCaso.usuario_id.in_(
                        select(Usuario.id).where(or_(Usuario.alias.ilike(p), Usuario.codigo.ilike(p)))
                    ),
                    SopCaso.rifa_id.in_(select(Rifa.id).where(Rifa.codigo.ilike(p))),
                )
            )
        total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
        orden = SopCaso.vence_en.asc() if abiertos else SopCaso.cerrado_en.desc()
        filas = list(db.scalars(consulta.order_by(orden, SopCaso.codigo).offset(pag.desde).limit(pag.por_pagina)))
        usuarios = _usuarios(db, {f.usuario_id for f in filas} | {f.responsable_id for f in filas})
        rifas = _rifas(db, {f.rifa_id for f in filas})
        return [_item_caso(c, usuarios, rifas) for c in filas], total
    clase = ClaseAlerta.FRAUDE if pestana == "alertas" else ClaseAlerta.CHAT
    consulta = select(SopAlerta).where(
        SopAlerta.clase == clase,
        SopAlerta.estado.in_(ESTADOS_ALERTA_ABIERTOS) if abiertos else SopAlerta.estado.not_in(ESTADOS_ALERTA_ABIERTOS),
    )
    consulta = _filtros_comunes(consulta, SopAlerta, mios, lector, rifa, responsable)
    if q:
        p = _patron(q)
        consulta = consulta.where(
            or_(SopAlerta.codigo.ilike(p), SopAlerta.titulo.ilike(p), cast(SopAlerta.evidencia, String).ilike(p))
        )
    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    orden_nivel = case({"alto": 0, "medio": 1}, value=SopAlerta.nivel, else_=2)
    filas = list(
        db.scalars(
            consulta.order_by(orden_nivel, SopAlerta.confianza.desc(), SopAlerta.vence_en)
            .offset(pag.desde)
            .limit(pag.por_pagina)
        )
    )
    usuarios = _usuarios(db, {u for f in filas for u in (f.usuarios or [])} | {f.responsable_id for f in filas})
    rifas = _rifas(db, {f.rifa_id for f in filas})
    return [_item_alerta(a, usuarios, rifas) for a in filas], total


def _item_caso(c: SopCaso, usuarios: dict, rifas: dict) -> dict[str, Any]:
    u = usuarios.get(c.usuario_id)
    r = rifas.get(c.rifa_id)
    return {
        "codigo": c.codigo,
        "tipo_item": "caso",
        "asunto": c.asunto,
        "numero_publico": c.numero_publico,
        "perfil": c.perfil,
        "usuario": (u.alias or u.nombre_publico) if u else None,
        "rifa_codigo": r.codigo if r else None,
        "estado": c.estado,
        "estado_texto": casos.estado_panel(c),
        "nivel": None,
        "confianza": None,
        "vence_en": c.vence_en,  # la meta del equipo
        "respuesta_antes_de": c.respuesta_antes_de,  # el plazo que ve quien escribió
        "responsable": comun.persona_equipo(usuarios.get(c.responsable_id)),
    }


def _item_alerta(a: SopAlerta, usuarios: dict, rifas: dict) -> dict[str, Any]:
    r = rifas.get(a.rifa_id)
    nombres = [
        (usuarios[uuid.UUID(i)].alias or usuarios[uuid.UUID(i)].nombre_publico)
        for i in (a.usuarios or [])
        if uuid.UUID(i) in usuarios
    ]
    return {
        "codigo": a.codigo,
        "tipo_item": "alerta",
        "asunto": a.titulo,
        "numero_publico": None,
        "perfil": None,
        "usuario": " y ".join(nombres) or None,
        "rifa_codigo": r.codigo if r else None,
        "estado": a.estado,
        "estado_texto": ESTADO_ALERTA_TEXTO.get(a.estado, a.estado),
        "nivel": a.nivel,
        "confianza": a.confianza,
        "vence_en": a.vence_en,
        "responsable": comun.persona_equipo(usuarios.get(a.responsable_id)),
    }


# ---- Detalle ----------------------------------------------------------------------------------------------


def _lo_que_encontramos(db: Session, caso: SopCaso) -> dict[str, Any]:
    """Pagos, reservas y boletos del usuario en la rifa del caso (o el pago de la referencia). Solo lectura."""
    salida: dict[str, Any] = {"pagos": [], "reservas": [], "boletos": 0, "rifa": None}
    rifa = db.get(Rifa, caso.rifa_id) if caso.rifa_id else None
    if rifa:
        vendidos = (
            db.scalar(
                select(func.count()).select_from(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.estado != "anulado")
            )
            or 0
        )
        salida["rifa"] = {
            "codigo": rifa.codigo,
            "nombre": rifa.nombre_premio,
            "estado": rifa.estado,
            "vendidos": vendidos,
            "emitidos": rifa.cantidad_boletos,
            "fecha_sorteo": rifa.fecha_sorteo,
        }
    filtro_pago = []
    if caso.referencia:
        filtro_pago.append(Pago.referencia == caso.referencia.upper())
    if caso.usuario_id and rifa:
        filtro_pago.append((Pago.pagador_id == caso.usuario_id) & (Pago.rifa_id == rifa.id))
    if filtro_pago:
        for p in db.scalars(select(Pago).where(or_(*filtro_pago)).order_by(Pago.creado_en.desc()).limit(5)):
            salida["pagos"].append(
                {
                    "referencia": p.referencia,
                    "estado": p.estado,
                    "monto": p.monto,
                    "medio": p.medio,
                    "creado_en": p.creado_en,
                    "resuelto_en": p.resuelto_en,
                }
            )
    if caso.usuario_id and rifa:
        for r in db.scalars(
            select(Reserva)
            .where(Reserva.usuario_id == caso.usuario_id, Reserva.rifa_id == rifa.id)
            .order_by(Reserva.creada_en.desc())
            .limit(5)
        ):
            salida["reservas"].append(
                {
                    "id": str(r.id),
                    "estado": r.estado,
                    "numeros": r.numeros,
                    "creada_en": r.creada_en,
                    "expira_en": r.expira_en,
                    "monto": r.monto_total,
                }
            )
        salida["boletos"] = (
            db.scalar(
                select(func.count())
                .select_from(Boleto)
                .where(Boleto.titular_id == caso.usuario_id, Boleto.rifa_id == rifa.id)
            )
            or 0
        )
    return salida


def detalle(db: Session, lector: Usuario, codigo: str) -> dict[str, Any]:
    caso = casos.por_codigo(db, codigo)
    if caso is not None:
        usuario = db.get(Usuario, caso.usuario_id) if caso.usuario_id else None
        bloqueo = alertas.bloqueo_vigente(db, usuario.id) if usuario else None
        return {
            "tipo_item": "caso",
            "codigo": caso.codigo,
            "numero_publico": caso.numero_publico,
            "asunto": caso.asunto,
            "perfil": caso.perfil,
            "tipo": caso.tipo,
            "tipo_texto": casos.TODOS_LOS_TIPOS.get(caso.tipo, caso.tipo),
            "canal": caso.canal,
            "estado": caso.estado,
            "estado_texto": casos.estado_panel(caso),
            "area": caso.area,
            "usuario": comun.persona_app(usuario),
            "cuenta_bloqueada": bloqueo is not None,
            "recibido_en": caso.recibido_en,
            "vence_en": caso.vence_en,
            "respuesta_antes_de": caso.respuesta_antes_de,
            "responsable": comun.persona_equipo(db.get(Usuario, caso.responsable_id) if caso.responsable_id else None),
            "descripcion": caso.descripcion,
            "referencia": caso.referencia,
            "adjuntos": caso.adjuntos or [],
            "lo_que_encontramos": _lo_que_encontramos(db, caso),
            "mensajes": casos.mensajes(db, caso, incluir_internos=True),
            "historial": comun.historial(db, caso_id=caso.id),
            "resultado": caso.resultado,
            "accion": caso.accion,
            "motivo_codigo": caso.motivo_codigo,
            "motivo_detalle": caso.motivo_detalle,
            "respuesta_final": caso.respuesta_final,
            "cerrado_en": caso.cerrado_en,
            "puedes_resolver": permisos.puede(db, lector, "reclamos.resolver"),
            "puedes_bloquear": permisos.puede(db, lector, "reclamos.bloquear"),
        }
    alerta = alertas.por_codigo(db, codigo)
    if alerta is None:
        raise NoEncontrado("No encontramos ese caso ni esa alerta.", "CASO_NO_ENCONTRADO")
    cuentas = _usuarios(db, set(alerta.usuarios or []))
    # Primero quien escribió el mensaje, después quien lo recibió.
    autor = alertas.autor_de(db, alerta, list(cuentas.values())) if alerta.clase == ClaseAlerta.CHAT else None
    en_orden = sorted(cuentas.values(), key=lambda u: autor is not None and u.id != autor.id)
    rifa = db.get(Rifa, alerta.rifa_id) if alerta.rifa_id else None
    relacionados = list(
        db.scalars(
            select(SopAlerta)
            .where(
                SopAlerta.id != alerta.id,
                or_(*[SopAlerta.usuarios.contains([i]) for i in (alerta.usuarios or [])]) if alerta.usuarios else False,
            )
            .order_by(SopAlerta.recibida_en.desc())
            .limit(10)
        )
    )
    return {
        "tipo_item": "alerta",
        "codigo": alerta.codigo,
        "clase": alerta.clase,
        "titulo": alerta.titulo,
        "regla": alerta.regla,
        "origen": alerta.origen,
        "origen_texto": alertas.ORIGEN_TEXTO.get(alerta.origen, alerta.origen),
        "nivel": alerta.nivel,
        "nivel_texto": alertas.NIVEL_TEXTO.get(alerta.nivel, alerta.nivel),
        "confianza": alerta.confianza,
        "explicacion": alerta.explicacion,
        "aviso": "Es una sugerencia. Decide una persona.",
        "evidencia": alerta.evidencia or {},
        "cuentas": [{**comun.persona_app(u), "bloqueada": alertas.cuenta_bloqueada(db, u.id)} for u in en_orden],
        "rifa": {"codigo": rifa.codigo, "nombre": rifa.nombre_premio} if rifa else None,
        "estado": alerta.estado,
        "estado_texto": ESTADO_ALERTA_TEXTO.get(alerta.estado, alerta.estado),
        "area": alerta.area,
        "recibida_en": alerta.recibida_en,
        "vence_en": alerta.vence_en,
        "responsable": comun.persona_equipo(db.get(Usuario, alerta.responsable_id) if alerta.responsable_id else None),
        "decision": alerta.decision,
        "decision_datos": alerta.decision_datos,
        "motivo_codigo": alerta.motivo_codigo,
        "motivo_detalle": alerta.motivo_detalle,
        "decidida_por": comun.persona_equipo(db.get(Usuario, alerta.decidida_por) if alerta.decidida_por else None),
        "decidida_en": alerta.decidida_en,
        "relacionados": [{"codigo": a.codigo, "titulo": a.titulo, "estado": a.estado} for a in relacionados],
        "historial": comun.historial(db, alerta_id=alerta.id),
        "decisiones": sorted(
            alertas.DECISIONES_FRAUDE if alerta.clase == ClaseAlerta.FRAUDE else alertas.DECISIONES_CHAT
        ),
        "puedes_resolver": permisos.puede(db, lector, "reclamos.resolver"),
        "puedes_bloquear": permisos.puede(db, lector, "reclamos.bloquear"),
    }
