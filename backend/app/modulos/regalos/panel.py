"""Panel «Regalos»: aquí llega solo lo que el sistema no puede resolver. Cada decisión lleva motivo y bitácora.

lista / detalle / metricas / comprobar      lectura
detener(ronda)                              no se elige a nadie
ultimo_plazo / escribir / pedir_prueba / aceptar_prueba / resolver       sobre una persona que ganó
levantar_freno                              el sistema lo pone; quitarlo lo decide una persona
sancionar                                   la propone uno y la aprueba otro (acción `regalo.sancionar`)
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.catalogo import motivos
from app.modulos.regalos import comun, entrega, servicio, vistas
from app.modulos.regalos.comun import iso, parametro
from app.modulos.regalos.modelos import (
    SIN_ELEGIR,
    EstadoGanador,
    EstadoPrueba,
    EstadoRonda,
    FrenoRegalo,
    Ganador,
    Prueba,
    Ronda,
)
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import Rifa

G, R = EstadoGanador, EstadoRonda
ACCION_SANCIONAR = "regalo.sancionar"
RESPUESTAS = {
    "entregar_otra_vez": "El rifador lo entrega otra vez.",
    "si_se_entrego": "Sí se entregó.",
    "bono_mismo_valor": "El rifador entrega un bono del mismo valor.",
}


def _texto(valor: str | None, que: str = "Explícalo") -> str:
    limpio = (valor or "").strip()
    if len(limpio) < 10:
        raise ErrorClover("EXPLICACION_REQUERIDA", f"{que} con al menos 10 caracteres.", 422)
    return limpio


def _decidir(g: Ganador, actor: Usuario, decision: str, texto: str) -> None:
    g.decision, g.decision_texto, g.decidido_por, g.decidido_en = decision, texto, actor.id, reloj.ahora()
    entrega.sin_persona(g)


def _exigir_estado(g: Ganador, *estados: EstadoGanador) -> None:
    if g.estado not in estados:
        raise Conflicto("REGALO_YA_RESUELTO", "Este regalo ya cambió. Vuelve a abrirlo.", detalles={"estado": g.estado})


# ---- Decisiones ----------------------------------------


def detener(db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle: str | None) -> dict[str, Any]:
    r = servicio.por_codigo(db, codigo, bloquear=True)
    motivo = motivos.validar(db, "detener_regalo", motivo_codigo, detalle)
    if r.estado not in SIN_ELEGIR:
        raise Conflicto("REGALO_YA_ELEGIDO", "Ya se eligió: no se puede detener.", detalles={"estado": r.estado})
    servicio.cancelar(db, r, f"{motivo.texto} {(detalle or '').strip()}".strip(), actor, "clover")
    db.commit()
    return detalle_de(db, codigo)


def resolver(
    db: Session, actor: Usuario, codigo: str, ganador_id: uuid.UUID, respuesta: str, explicacion: str | None
) -> dict[str, Any]:
    """«¿Cómo se resuelve?»: les avisa a los dos con la explicación."""
    if respuesta not in RESPUESTAS:
        raise ErrorClover("RESPUESTA_INVALIDA", "Elige cómo se resuelve.", 422, detalles={"opciones": list(RESPUESTAS)})
    texto = _texto(explicacion)
    r, g = entrega.bloquear(db, codigo, ganador_id)
    _exigir_estado(g, G.EN_REVISION)
    _decidir(g, actor, respuesta, texto)
    if respuesta == "si_se_entrego":
        entrega.cerrar(db, r, g, "persona", actor, {"respuesta": respuesta, "explicacion": texto})
    else:
        _otra_vez(db, r, g, actor, respuesta, texto)
    db.commit()
    return detalle_de(db, codigo)


def _otra_vez(db: Session, r: Ronda, g: Ganador, actor: Usuario, respuesta: str, texto: str) -> None:
    g.entrega_vence_en = comun.fin_del_dia(reloj.ahora(), int(parametro(db, "regalo_dias_entrega")))
    g.arreglo_vence_en, g.recordatorios = None, 0
    entrega.cambiar(
        db,
        r,
        g,
        G.POR_ENTREGAR,
        actor,
        {"respuesta": respuesta, "explicacion": texto, "entrega_hasta": iso(g.entrega_vence_en)},
    )


def _ultima_prueba(db: Session, g: Ganador) -> Prueba:
    p = db.scalar(select(Prueba).where(Prueba.ganador_id == g.id).order_by(Prueba.subida_en.desc()).limit(1))
    if p is None or p.estado != EstadoPrueba.A_PERSONA:
        raise Conflicto("PRUEBA_SIN_REVISAR", "No hay una prueba por revisar en este regalo.")
    return p


def aceptar_prueba(
    db: Session, actor: Usuario, codigo: str, ganador_id: uuid.UUID, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    """La persona que ganó todavía tiene que confirmar que lo recibió completo."""
    motivo = motivos.validar(db, "aceptar_prueba_regalo", motivo_codigo, detalle)
    r, g = entrega.bloquear(db, codigo, ganador_id)
    _exigir_estado(g, G.EN_REVISION)
    p = _ultima_prueba(db, g)
    p.estado, p.decidida_por, p.decidida_en = EstadoPrueba.ACEPTADA, actor.id, reloj.ahora()
    p.motivo = f"{motivo.texto} {(detalle or '').strip()}".strip()
    _decidir(g, actor, "prueba_aceptada", p.motivo)
    entrega.enviado(db, r, g, actor)
    db.commit()
    return detalle_de(db, codigo)


def pedir_prueba(
    db: Session, actor: Usuario, codigo: str, ganador_id: uuid.UUID, mensaje: str | None
) -> dict[str, Any]:
    texto = _texto(mensaje, "Dile qué falta")
    r, g = entrega.bloquear(db, codigo, ganador_id)
    _exigir_estado(g, G.EN_REVISION)
    p = _ultima_prueba(db, g)
    p.estado, p.decidida_por, p.decidida_en, p.motivo = EstadoPrueba.RECHAZADA, actor.id, reloj.ahora(), texto
    _decidir(g, actor, "otra_prueba", texto)
    _otra_vez(db, r, g, actor, "otra_prueba", texto)  # el aviso al rifador lleva el mensaje y el plazo nuevo
    db.commit()
    return detalle_de(db, codigo)


def ultimo_plazo(
    db: Session, actor: Usuario, codigo: str, ganador_id: uuid.UUID, hasta: datetime, que_dijo: str | None
) -> dict[str, Any]:
    """El rifador sigue frenado hasta que entregue y una persona quite el freno."""
    texto = _texto(que_dijo, "Escribe qué te dijo el rifador")
    if hasta.tzinfo is None:
        hasta = hasta.replace(tzinfo=reloj.ZONA_NEGOCIO)
    ahora = reloj.ahora()
    if not ahora < hasta <= ahora + timedelta(days=15):
        raise ErrorClover("PLAZO_INVALIDO", "Elige una fecha dentro de los próximos 15 días.", 422)
    r, g = entrega.bloquear(db, codigo, ganador_id)
    _exigir_estado(g, G.ATRASADO)
    _decidir(g, actor, "ultimo_plazo", texto)
    g.ultimo_plazo_en = hasta
    servicio.anunciar(
        db,
        r,
        "ultimo_plazo",
        actor,
        {"ganador_id": str(g.id), "usuario_id": str(g.usuario_id), "hasta": iso(hasta), "que_dijo": texto},
    )
    db.commit()
    return detalle_de(db, codigo)


def escribir(db: Session, actor: Usuario, codigo: str, ganador_id: uuid.UUID, mensaje: str | None) -> dict[str, Any]:
    texto = _texto(mensaje, "Escribe el mensaje")
    r, g = entrega.bloquear(db, codigo, ganador_id)
    entrega.publicar_mensaje(db, r, g, texto[:1000], actor)
    db.commit()
    return {"mensaje": "Enviaste el mensaje al rifador."}


def levantar_freno(
    db: Session, actor: Usuario, codigo: str, ganador_id: uuid.UUID, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    motivo = motivos.validar(db, "levantar_freno_regalo", motivo_codigo, detalle)
    r, g = entrega.bloquear(db, codigo, ganador_id)
    f = db.scalar(
        select(FrenoRegalo).where(FrenoRegalo.ganador_id == g.id, FrenoRegalo.levantado_en.is_(None)).with_for_update()
    )
    if f is None:
        raise Conflicto("SIN_FRENO", "Este regalo no está frenando al rifador.")
    f.levantado_en, f.levantado_por = reloj.ahora(), actor.id
    f.levantado_motivo = f"{motivo.texto} {(detalle or '').strip()}".strip()
    servicio.anunciar(db, r, "freno_levantado", actor, {"ganador_id": str(g.id), "motivo": f.levantado_motivo})
    db.commit()
    return detalle_de(db, codigo)


# ---- Sanción: dos personas (la segunda, con permiso de sanciones) ----------------------------------------


def validar_sancion(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    g = _ganador(db, objeto_id)
    if g.estado != G.ATRASADO:
        raise Conflicto("REGALO_NO_ATRASADO", "Solo se propone cuando el regalo está atrasado.")
    tipo = datos.get("tipo")
    if tipo not in ("advertencia", "suspension"):
        raise ErrorClover("SANCION_INVALIDA", "Elige advertencia o suspender 7 días.", 422)
    if proveedores.es_sustituto("sanciones"):
        raise ErrorClover("MODULO_NO_DISPONIBLE", "Las sanciones no están disponibles en este ambiente.", 503)
    return {"tipo": tipo, "dias": 7 if tipo == "suspension" else None}


def _ganador(db: Session, objeto_id: str) -> Ganador:
    try:
        g = db.get(Ganador, uuid.UUID(str(objeto_id)))
    except ValueError:
        g = None
    if g is None:
        raise NoEncontrado("No encontramos a esa persona en este regalo.", "GANADOR_NO_ENCONTRADO")
    return g


def al_aprobar_sancion(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    r = db.get(Ronda, _ganador(db, ap.objeto_id).ronda_id)
    assert r is not None
    r, g = entrega.bloquear(db, r.codigo, uuid.UUID(ap.objeto_id))
    texto = f"No entregaste a tiempo el regalo {r.codigo} a quien se lo ganó. {ap.motivo_detalle or ''}".strip()
    codigo = proveedores.obtener("sanciones").aplicar(
        db, actor, r.rifador_id, ap.datos["tipo"], ap.datos["dias"], "otro", texto, f"Regalo {r.codigo}, {ap.codigo}"
    )
    servicio.anunciar(db, r, "sancion_aplicada", actor, {"ganador_id": str(g.id), "sancion": codigo})
    return {"sancion": codigo}


# ---- Lectura ----------------------------------------


def _nombre_rifador(db: Session, id_: uuid.UUID) -> str | None:
    perfil = db.get(PerfilRifador, id_)
    return perfil.nombre_titular if perfil else None


def _condicion(segmento: str) -> Any:
    por_resolver = select(Ganador.ronda_id).where(Ganador.persona_desde.is_not(None))
    if segmento == "por_resolver":
        return Ronda.id.in_(por_resolver)
    if segmento == "en_curso":
        return Ronda.estado.not_in([R.CUMPLIDO, R.CANCELADO]) & Ronda.id.not_in(por_resolver)
    if segmento == "cumplidos":
        return Ronda.estado == R.CUMPLIDO
    return Ronda.id.is_not(None)


SEGMENTOS = ("por_resolver", "en_curso", "cumplidos", "todos")


def lista(
    db: Session,
    pag: Paginacion,
    segmento: str,
    q: str | None = None,
    tipo: str | None = None,
    elegidos_desde: datetime | None = None,
) -> dict[str, Any]:
    base = select(Ronda, Rifa).join(Rifa, Rifa.id == Ronda.rifa_id).where(_condicion(segmento))
    if tipo:
        base = base.where(Ronda.tipo == tipo)
    if elegidos_desde is not None:
        base = base.where(Ronda.elegidos_en >= elegidos_desde)
    if q and q.strip():
        parecido = f"%{q.strip()}%"
        base = base.where(
            or_(
                Ronda.codigo.ilike(parecido),
                Rifa.codigo.ilike(parecido),
                Ronda.nombre.ilike(parecido),
                Ronda.id.in_(select(Ganador.ronda_id).where(Ganador.alias.ilike(parecido))),
                Ronda.rifador_id.in_(
                    select(PerfilRifador.usuario_id).where(PerfilRifador.nombre_titular.ilike(parecido))
                ),
            )
        )
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    filas = db.execute(base.order_by(Ronda.elegir_en.desc()).offset(pag.desde).limit(pag.por_pagina)).all()
    items = []
    for r, rifa in filas:
        gs = vistas.ganadores(db, r)
        items.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre,
                "que": servicio.titulo(r),
                "tipo": r.tipo,
                "rifa": rifa.codigo,
                "premio": rifa.nombre_premio,
                "rifador": _nombre_rifador(db, r.rifador_id),
                "estado": r.estado,
                "estado_texto": vistas.estado_texto(r, gs),
                "elegir_en": iso(r.elegir_en),
                "vence_en": iso(min((g.persona_vence_en for g in gs if g.persona_vence_en), default=None)),
                "por_resolver": [
                    {"id": str(g.id), "alias": g.alias, "motivo": g.persona_motivo} for g in gs if g.persona_desde
                ],
            }
        )
    conteos = {s: db.scalar(select(func.count()).select_from(Ronda).where(_condicion(s))) for s in SEGMENTOS}
    return {**pag.armar(items, total).model_dump(), "segmentos": conteos}


def detalle_de(db: Session, codigo: str) -> dict[str, Any]:
    r = servicio.por_codigo(db, codigo)
    rifa = servicio.rifa_de(db, r)
    gs = vistas.ganadores(db, r)
    frenos = {
        f.ganador_id: f
        for f in db.scalars(select(FrenoRegalo).where(FrenoRegalo.ganador_id.in_([g.id for g in gs] or [uuid.uuid4()])))
    }
    participan, fuera = r.participantes, r.excluidos
    if participan is None and r.estado == R.PROGRAMADO:
        dentro, fuera = servicio.compradores(db, rifa, reloj.ahora())
        participan = len(dentro)
    return {
        **vistas.ronda(db, r),
        "rifa": {"codigo": rifa.codigo, "premio": rifa.nombre_premio, "estado": rifa.estado},
        "rifador": {"id": str(r.rifador_id), "nombre": _nombre_rifador(db, r.rifador_id)},
        "participan": participan,
        "por_fuera": fuera,
        "compromiso": {"texto": r.compromiso, "cuando": iso(r.compromiso_en)},
        "puede_detener": r.estado in SIN_ELEGIR,
        "ganadores": [_ganador_panel(db, g, frenos.get(g.id)) for g in gs],
    }


def _ganador_panel(db: Session, g: Ganador, f: FrenoRegalo | None) -> dict[str, Any]:
    ahora = reloj.ahora()
    return {
        **vistas.ganador(db, g),
        "usuario_id": str(g.usuario_id),
        "datos": g.datos_tapados,
        "datos_en": iso(g.datos_en),
        "dias_atraso": (ahora - g.atrasado_en).days if g.atrasado_en and g.estado == G.ATRASADO else 0,
        "pruebas": [vistas.prueba(p) for p in vistas.pruebas(db, g)],
        "reclamo": vistas.reclamo(db, g),
        "persona": {"motivo": g.persona_motivo, "desde": iso(g.persona_desde), "vence": iso(g.persona_vence_en)}
        if g.persona_desde
        else None,
        "decision": {"que": g.decision, "texto": g.decision_texto, "cuando": iso(g.decidido_en)}
        if g.decision
        else None,
        "freno": {"desde": iso(f.desde), "levantado_en": iso(f.levantado_en), "motivo": f.levantado_motivo}
        if f
        else None,
        "acciones": {
            "escribir": g.estado in (G.ATRASADO, G.EN_REVISION, G.POR_ENTREGAR),
            "ultimo_plazo": g.estado == G.ATRASADO,
            "sancionar": g.estado == G.ATRASADO,
            "resolver": g.estado == G.EN_REVISION,
            "revisar_prueba": g.estado == G.EN_REVISION and (g.persona_motivo or "").startswith("prueba"),
            "levantar_freno": f is not None and f.levantado_en is None,
        },
    }


def metricas(db: Session, desde: datetime, hasta: datetime) -> dict[str, Any]:
    """«42 regalos · 95 % a tiempo · 93 % los cerró el sistema · $ 6.140.000 directo de los rifadores»."""
    filas = db.execute(
        select(Ganador.estado, Ganador.a_tiempo, Ganador.cerrado_por, Ganador.decision, Ronda.valor)
        .join(Ronda, Ronda.id == Ganador.ronda_id)
        .where(Ganador.elegido_en >= desde, Ganador.elegido_en < hasta)
    ).all()
    rondas = db.scalar(
        select(func.count()).select_from(Ronda).where(Ronda.elegidos_en >= desde, Ronda.elegidos_en < hasta)
    )
    cumplidos = [f for f in filas if f.estado == G.CUMPLIDO]
    debidos = [f for f in filas if f.estado in (G.CUMPLIDO, G.ATRASADO)]
    return {
        "regalos": rondas,
        "personas": sum(1 for f in filas if f.estado != G.VENCIDO),
        "a_tiempo": {"cuantos": sum(1 for f in debidos if f.a_tiempo), "de": len(debidos)},
        # Sin que una persona de Clover tuviera que decidir algo.
        "sin_intervenir": {"cuantos": sum(1 for f in cumplidos if f.decision is None), "de": len(cumplidos)},
        "valor_entregado": sum(int(f.valor) for f in cumplidos),
        "nota": "La plata va directo de los rifadores a quienes ganan: Clover no la recibe.",
    }
