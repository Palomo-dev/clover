"""A15 · Sanciones: cola por pestaña y detalle de una sanción (`SN-…`) o una apelación (`AP-…`).

Pestañas: pendientes (apelaciones por resolver + expulsiones, levantamientos y advertencias propuestas que esperan la
segunda aprobación), advertidos, suspendidos (vigentes, termina antes primero), expulsados y levantadas.
Ver el detalle deja evento en la bitácora (muestra lo que se sancionó, enmascarado).
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.social_mensajes import decisiones, filtro, personas, reportes, sanciones
from app.modulos.social_mensajes.modelos import (
    Apelacion,
    Caso,
    EstadoApelacion,
    EstadoSancion,
    Intento,
    Reporte,
    Sancion,
    TipoSancion,
)

QUE_ESPERA = {
    decisiones.ACCION_EXPULSAR: "Expulsión",
    decisiones.ACCION_LEVANTAR_EXPULSION: "Levantar expulsión",
    decisiones.ACCION_ADVERTIR: "Advertencia",
}
PESTANAS = ("pendientes", "advertidos", "suspendidos", "expulsados", "levantadas")


def _fila_sancion(
    db: Session, s: Sancion, nombres: dict[uuid.UUID, personas.Persona], que: str, estado: str, vence: Any
) -> dict[str, Any]:
    p = nombres.get(s.usuario_id)
    return {
        "codigo": s.codigo,
        "usuario": p.salida() if p else None,
        "que": que,
        "tipo": s.tipo,
        "dias": s.dias,
        "motivo": {"codigo": s.motivo_codigo, "texto": reportes._texto_sancion(db, s.motivo_codigo)},
        "estado": estado,
        "vence_en": vence,
    }


def cola(
    db: Session, pag: Paginacion, pestana: str, tipo: str | None, motivo: str | None, q: str | None
) -> dict[str, Any]:
    if pestana not in PESTANAS:
        raise ErrorClover(
            "PESTANA_INVALIDA", "Elige una pestaña de la lista.", 422, detalles={"opciones": list(PESTANAS)}
        )
    ahora = reloj.ahora()
    filas: list[dict[str, Any]] = []
    todas = list(db.scalars(select(Sancion).order_by(Sancion.creada_en.desc())))
    for s in todas:
        decisiones.sincronizar(db, s)
    db.commit()
    nombres = personas.personas(db, {s.usuario_id for s in todas})
    if pestana == "pendientes":
        for a in db.scalars(select(Apelacion).where(Apelacion.estado == EstadoApelacion.POR_RESOLVER)):
            s = db.get(Sancion, a.sancion_id)
            etiqueta = {
                "advertencia": "Advertencia",
                "suspension": f"Suspensión {s.dias} días",
                "expulsion": "Expulsión",
            }[s.tipo]
            fila = _fila_sancion(db, s, nombres, f"Apelación · {etiqueta}", "por_resolver", a.vence_en)
            fila["codigo"] = a.codigo
            fila["sancion"] = s.codigo
            filas.append(fila)
        for ap in db.scalars(
            select(Aprobacion).where(
                Aprobacion.accion.in_(decisiones.ACCIONES_SEGUNDA),
                Aprobacion.estado == EstadoAprobacion.PENDIENTE,
            )
        ):
            s = db.scalar(select(Sancion).where(Sancion.codigo == ap.objeto_id))
            if s is None:
                continue
            que = QUE_ESPERA[ap.accion]
            filas.append(
                {
                    **_fila_sancion(db, s, nombres, que, "aprobacion_1_de_2", _vence(ap)),
                    "aprobacion": ap.codigo,
                }
            )
    else:
        for s in todas:
            estado = sanciones.estado_efectivo(db, s, ahora)
            if pestana == "advertidos" and s.tipo == TipoSancion.ADVERTENCIA and estado == EstadoSancion.VIGENTE:
                filas.append(_fila_sancion(db, s, nombres, "Advertencia", "advertido", s.desde))
            elif pestana == "suspendidos" and s.tipo == TipoSancion.SUSPENSION and estado == EstadoSancion.VIGENTE:
                apelada = db.scalar(
                    select(Apelacion.id).where(
                        Apelacion.sancion_id == s.id, Apelacion.estado == EstadoApelacion.POR_RESOLVER
                    )
                )
                filas.append(
                    _fila_sancion(db, s, nombres, f"{s.dias} días", "apelada" if apelada else "suspendido", s.hasta)
                )
            elif pestana == "expulsados" and s.tipo == TipoSancion.EXPULSION and estado == EstadoSancion.VIGENTE:
                filas.append(_fila_sancion(db, s, nombres, "Expulsión", "expulsado", s.desde))
            elif pestana == "levantadas" and estado in (EstadoSancion.LEVANTADA, "cumplida", EstadoSancion.REEMPLAZADA):
                filas.append(_fila_sancion(db, s, nombres, s.tipo, estado, s.levantada_en or s.hasta))
    if tipo:
        filas = [f for f in filas if f["tipo"] == tipo]
    if motivo:
        filas = [f for f in filas if f["motivo"]["codigo"] == motivo]
    termino = (q or "").strip().lower()
    if termino:
        filas = [
            f
            for f in filas
            if termino in f["codigo"].lower() or (f["usuario"] and termino in (f["usuario"]["nombre"] or "").lower())
        ]
    filas.sort(key=lambda f: (f["vence_en"] is None, f["vence_en"] or ahora))
    pagina = pag.cortar(filas).model_dump()
    vigentes = [(s, sanciones.estado_efectivo(db, s, ahora)) for s in todas]
    pagina["resumen"] = {
        "pendientes": db.scalar(select(func.count()).where(Apelacion.estado == EstadoApelacion.POR_RESOLVER))
        + db.scalar(
            select(func.count()).where(
                Aprobacion.accion.in_(decisiones.ACCIONES_SEGUNDA),
                Aprobacion.estado == EstadoAprobacion.PENDIENTE,
            )
        ),
        "apelaciones": db.scalar(select(func.count()).where(Apelacion.estado == EstadoApelacion.POR_RESOLVER)),
        "esperan_segunda_aprobacion": db.scalar(
            select(func.count()).where(
                Aprobacion.accion.in_(decisiones.ACCIONES_SEGUNDA),
                Aprobacion.estado == EstadoAprobacion.PENDIENTE,
            )
        ),
        "advertidos": sum(1 for s, e in vigentes if s.tipo == TipoSancion.ADVERTENCIA and e == EstadoSancion.VIGENTE),
        "suspendidos": sum(1 for s, e in vigentes if s.tipo == TipoSancion.SUSPENSION and e == EstadoSancion.VIGENTE),
        "expulsados": sum(1 for s, e in vigentes if s.tipo == TipoSancion.EXPULSION and e == EstadoSancion.VIGENTE),
    }
    return pagina


def _lo_sancionado(db: Session, s: Sancion) -> dict[str, Any] | None:
    if s.caso_id is None:
        return None
    caso = db.get(Caso, s.caso_id)
    r = db.scalar(select(Reporte).where(Reporte.caso_id == s.caso_id).order_by(Reporte.creado_en).limit(1))
    copia = reportes._enmascarar_copia(r.contexto) if r and r.contexto else {}
    return {"caso": caso.codigo if caso else None, **copia}


def _vence(ap: Aprobacion) -> datetime:
    """La segunda aprobación se da en un día: la misma hora en la cola y en el detalle."""
    return ap.pedida_en + timedelta(days=1)


def _bloque_aprobacion(db: Session, s: Sancion, lector: Usuario) -> dict[str, Any] | None:
    ap = None
    for accion in decisiones.ACCIONES_SEGUNDA:
        candidata = decisiones.aprobacion_de(db, s, accion)
        if candidata is not None and candidata.estado == EstadoAprobacion.PENDIENTE:
            ap = candidata
    if ap is None:
        return None
    base = aprobaciones.salida(db, ap, lector)
    puede = bool(base.get("puedes_aprobar")) and s.decidida_por != lector.id
    razon = None
    if ap.pedida_por == lector.id:
        razon = "Diste la primera aprobación. La segunda la tiene que dar otra persona con permiso."
    elif s.decidida_por == lector.id:
        razon = "Tú pusiste esta sanción: la segunda aprobación la da otra persona."
    elif not permisos.puede(db, lector, "sanciones.expulsar"):
        razon = "Tu rol no puede dar la segunda aprobación."
    return {
        "codigo": ap.codigo,
        "accion": ap.accion,
        "aprobacion_1": {"quien": reportes._nombre_equipo(db, ap.pedida_por), "cuando": ap.pedida_en},
        "motivo": {"codigo": ap.motivo_codigo, "detalle": ap.motivo_detalle},
        "vence_en": _vence(ap),
        "puedes_aprobar": puede and razon is None,
        "razon": razon,
    }


def detalle(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    codigo = (codigo or "").strip().upper()
    apel = None
    if codigo.startswith("AP-"):
        apel = decisiones.obtener_apelacion(db, codigo)
        s = db.get(Sancion, apel.sancion_id)
        assert s is not None
    else:
        s = decisiones.obtener_sancion(db, codigo)
        apel = db.scalar(select(Apelacion).where(Apelacion.sancion_id == s.id))
    decisiones.sincronizar(db, s)
    ahora = reloj.ahora()
    estado = sanciones.estado_efectivo(db, s, ahora)
    antecedentes = [h for h in reportes.historial_sanciones(db, s.usuario_id) if h["codigo"] != s.codigo]
    desde_sancion = {
        "reportes_nuevos": db.scalar(
            select(func.count())
            .select_from(Reporte)
            .join(Caso, Caso.id == Reporte.caso_id)
            .where(Caso.reportado_id == s.usuario_id, Reporte.creado_en > s.desde)
        ),
        "intentos_bloqueados": db.scalar(
            select(func.count()).where(
                Intento.usuario_id == s.usuario_id, Intento.tipo == "bloqueado_por_sancion", Intento.creado_en > s.desde
            )
        ),
        "apelaciones_anteriores": db.scalar(
            select(func.count()).where(Apelacion.usuario_id == s.usuario_id, Apelacion.sancion_id != s.id)
        ),
    }
    auditoria.registrar(
        db, "moderacion.sancion_consultada", "sancion", s.codigo, actor, {"apelacion": apel.codigo if apel else None}
    )
    db.commit()
    return {
        "codigo": apel.codigo if apel and codigo.startswith("AP-") else s.codigo,
        "usuario": reportes._ficha_usuario(db, s.usuario_id),
        "sancion": {
            "codigo": s.codigo,
            "tipo": s.tipo,
            "dias": s.dias,
            "estado": estado,
            "desde": s.desde,
            "hasta": s.hasta,
            "motivo": {"codigo": s.motivo_codigo, "texto": reportes._texto_sancion(db, s.motivo_codigo)},
            "detalle_usuario": filtro.enmascarar(s.detalle_usuario),
            "nota_interna": s.nota_interna,
            "decidio": reportes._nombre_equipo(db, s.decidida_por),
            "decidio_eres_tu": s.decidida_por == actor.id,
            "origen": db.get(Caso, s.caso_id).codigo if s.caso_id else None,
        },
        "lo_sancionado": _lo_sancionado(db, s),
        "apelacion": {
            "codigo": apel.codigo,
            "estado": apel.estado,
            "texto": filtro.enmascarar(apel.texto),
            "enviada_en": apel.creada_en,
            "vence_en": apel.vence_en,
            "respuesta": apel.respuesta,
            "resuelta_por": reportes._nombre_equipo(db, apel.resuelta_por),
        }
        if apel
        else None,
        "antecedentes": antecedentes,
        "desde_la_sancion": desde_sancion,
        "doble_aprobacion": _bloque_aprobacion(db, s, actor),
        "sugerencia": None,
        "historial": reportes.historial_bitacora(db, "sancion", s.codigo),
    }
