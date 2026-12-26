"""Reportar (C29, R23) y la cola de A14.

- Cualquiera puede reportar lo que puede ver: un mensaje, una conversación, un grupo, un canal o un perfil; y los
  tipos que registren otros módulos (`video`, `pregunta`… por `proveedores.registrar_objetivo_reporte`).
- Los reportes de un mismo objetivo se agrupan en un CASO mientras está por revisar (una fila de la cola).
  Riesgo: el del motivo más grave; alto también si lo reportan N personas distintas. Plazo por riesgo.
- Al reportar un mensaje se congela una copia: ese mensaje y los N anteriores, con su original (C29 «Incluimos
  este mensaje y los 10 anteriores»). El panel la ve ENMASCARADA y cada consulta queda en la bitácora.
- «Ya reportado»: el mismo reportante sobre el mismo objetivo abierto agrega información al reporte que ya hizo.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import motivos
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_mensajes import decisiones, filtro, grupos, personas, reglas, sanciones, servicio, timbre
from app.modulos.social_mensajes.modelos import (
    MAQUINA_CONVERSACION,
    Caso,
    Conversacion,
    EstadoCaso,
    EstadoConversacion,
    EstadoMensaje,
    EstadoParticipante,
    Intento,
    Mensaje,
    Participante,
    Reporte,
    Riesgo,
    Sancion,
    TipoConversacion,
    TipoSancion,
)

PROPOSITO_EVIDENCIA = "evidencia_reporte"
TIPOS_PROPIOS = ("mensaje", "conversacion", "grupo", "canal", "perfil")
_ORDEN_RIESGO = {Riesgo.ALTO: 0, Riesgo.MEDIO: 1, Riesgo.BAJO: 2}


# ---- Objetivos ----------------------------------------------------------------------------------------------


def _mensaje(db: Session, ident: str) -> Mensaje | None:
    try:
        return db.get(Mensaje, uuid.UUID(str(ident)))
    except ValueError:
        return None


def _foto_mensaje(m: Mensaje, nombres: dict[uuid.UUID, personas.Persona], reportados: set[str]) -> dict[str, Any]:
    autor = nombres.get(m.autor_id) if m.autor_id else None
    return {
        "id": str(m.id),
        "secuencia": m.secuencia,
        "autor_id": str(m.autor_id) if m.autor_id else None,
        "autor": autor.nombre if autor else "Clover",
        "tipo": m.tipo,
        "texto": m.texto,
        "original": m.original,  # sensible: solo sale enmascarado
        "fragmentos": m.fragmentos,
        "estado": m.estado,
        "enviado_en": m.creado_en.isoformat(),
        "reportado": str(m.id) in reportados,
    }


def _copia_conversacion(
    db: Session, conv: Conversacion, hasta: int | None, cuantos: int, reportados: set[str]
) -> dict[str, Any]:
    q = select(Mensaje).where(Mensaje.conversacion_id == conv.id)
    if hasta is not None:
        q = q.where(Mensaje.secuencia <= hasta)
    filas = list(reversed(list(db.scalars(q.order_by(Mensaje.secuencia.desc()).limit(cuantos)))))
    nombres = personas.personas(db, {m.autor_id for m in filas})
    miembros = None
    if conv.tipo == TipoConversacion.GRUPO:
        miembros = db.scalar(
            select(func.count()).where(
                Participante.conversacion_id == conv.id, Participante.estado == EstadoParticipante.ACTIVO
            )
        )
    nombres_part = personas.personas(
        db, set(db.scalars(select(Participante.usuario_id).where(Participante.conversacion_id == conv.id).limit(3)))
    )
    return {
        "conversacion": {
            "id": str(conv.id),
            "codigo": conv.codigo,
            "tipo": conv.tipo,
            "nombre": conv.nombre,
            "miembros": miembros,
            "participantes": [p.nombre for p in nombres_part.values()] if conv.tipo != TipoConversacion.GRUPO else None,
        },
        "mensajes": [_foto_mensaje(m, nombres, reportados) for m in filas],
        "copiado_en": reloj.ahora().isoformat(),
    }


def _puede_ver_conversacion(db: Session, conv: Conversacion, usuario: Usuario) -> bool:
    try:
        servicio.acceso(db, conv, usuario)
    except NoEncontrado:
        return False
    return True


def describir(db: Session, tipo: str, objeto_id: str, reportante: Usuario | None) -> dict[str, Any]:
    """{titulo, dueno_id, conversacion_id?, contexto} del objetivo; 404 si no existe o el reportante no lo ve."""
    no = NoEncontrado("No encontramos lo que quieres reportar.", "OBJETIVO_NO_ENCONTRADO")
    cuantos = int(reglas.parametro(db, "reporte_contexto_mensajes"))
    if tipo == "mensaje":
        m = _mensaje(db, objeto_id)
        if m is None:
            raise no
        conv = db.get(Conversacion, m.conversacion_id)
        if conv is None or (reportante is not None and not _puede_ver_conversacion(db, conv, reportante)):
            raise no
        autor = personas.persona(db, m.autor_id) if m.autor_id else None
        return {
            "titulo": f"Mensaje de {autor.nombre if autor else 'Clover'}",
            "dueno_id": m.autor_id,
            "conversacion_id": conv.id,
            "contexto": _copia_conversacion(db, conv, m.secuencia, cuantos + 1, {str(m.id)}),
        }
    if tipo in ("conversacion", "grupo", "canal"):
        try:
            conv = servicio.obtener(db, objeto_id)
        except NoEncontrado as exc:
            raise no from exc
        esperado = {
            "conversacion": (TipoConversacion.DIRECTA, TipoConversacion.RIFADOR),
            "grupo": (TipoConversacion.GRUPO,),
            "canal": (TipoConversacion.CANAL,),
        }[tipo]
        if conv.tipo not in esperado:
            raise no
        # Un grupo público se puede reportar sin estar adentro: lo que se ve de él es su nombre, foto y descripción.
        abierto = tipo == "grupo" and conv.publico and conv.estado == EstadoConversacion.ACTIVA
        if reportante is not None and not abierto and not _puede_ver_conversacion(db, conv, reportante):
            raise no
        if tipo == "conversacion":
            otro = db.scalar(
                select(Participante.usuario_id).where(
                    Participante.conversacion_id == conv.id,
                    Participante.usuario_id != (reportante.id if reportante else uuid.uuid4()),
                )
            )
            dueno = otro
            p = personas.persona(db, otro) if otro else None
            titulo = f"Conversación con {p.nombre if p else 'otra persona'}"
        elif tipo == "grupo":
            dueno = conv.creado_por
            titulo = f"Grupo {conv.nombre}"
        else:
            rifa = db.get(Rifa, conv.rifa_id) if conv.rifa_id else None
            dueno = rifa.rifador_id if rifa else None
            titulo = f"Canal de {rifa.nombre_premio if rifa else 'la rifa'}"
        return {
            "titulo": titulo,
            "dueno_id": dueno,
            "conversacion_id": conv.id,
            "contexto": _copia_conversacion(db, conv, None, max(cuantos, 20), set()),
        }
    impl = proveedores.objetivo_reporte(tipo)
    if impl is not None:
        d = impl.describir(db, objeto_id)
        if d is None:
            raise no
        dueno = d.get("dueno_id")
        return {
            "titulo": d.get("titulo"),
            "dueno_id": uuid.UUID(str(dueno)) if dueno else None,
            "conversacion_id": None,
            "contexto": {"objetivo": {k: v for k, v in d.items() if k != "dueno_id"}},
        }
    if tipo == "perfil":
        u = personas.buscar_usuario(db, objeto_id)
        if u is None or personas.es_del_panel_solamente(db, u.id):
            raise no
        p = personas.persona(db, u.id)
        return {
            "titulo": f"Perfil de {p.nombre if p else 'una persona'}",
            "dueno_id": u.id,
            "conversacion_id": None,
            "contexto": {"perfil": p.salida() if p else None},
        }
    raise ErrorClover(
        "TIPO_NO_REPORTABLE",
        "Eso no se puede reportar desde aquí.",
        422,
        detalles={"tipos": sorted(set(TIPOS_PROPIOS) | set(proveedores.tipos_reportables()))},
    )


class ObjetivoConversacion:
    """Objetivos de reporte que este módulo registra en el núcleo (para A12 y quien los necesite)."""

    def __init__(self, tipo: str) -> None:
        self.tipo = tipo

    def describir(self, db: Session, objetivo_id: str) -> dict[str, Any] | None:
        try:
            d = describir(db, self.tipo, objetivo_id, None)
        except (NoEncontrado, ErrorClover):
            return None
        return {
            "titulo": d["titulo"],
            "dueno_id": str(d["dueno_id"]) if d["dueno_id"] else None,
            "enlace": None,
            "contexto": None,
        }

    def ocultar(self, db: Session, objetivo_id: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        if self.tipo == "mensaje":
            m = _mensaje(db, objetivo_id)
            if m is None or m.estado != EstadoMensaje.VISIBLE:
                return False
            m.estado = EstadoMensaje.OCULTO
            m.oculto_motivo = "moderacion"
            m.cambiado_en = reloj.ahora()
            return True
        if self.tipo == "grupo":
            try:
                conv = servicio.obtener(db, objetivo_id)
            except NoEncontrado:
                return False
            if conv.tipo != TipoConversacion.GRUPO or conv.estado != EstadoConversacion.ACTIVA:
                return False
            conv.estado = EstadoConversacion.EN_REVISION
            return True
        return False


# ---- Crear un reporte ------------------------------------------------------------------------------------------


def _riesgo(db: Session, caso: Caso) -> str:
    motivos_caso = list(db.scalars(select(Reporte.motivo_codigo).where(Reporte.caso_id == caso.id)))
    personas_distintas = (
        db.scalar(select(func.count(func.distinct(Reporte.reportante_id))).where(Reporte.caso_id == caso.id)) or 0
    )
    riesgo = min(
        (reglas.RIESGO_DE.get(m, Riesgo.BAJO) for m in motivos_caso),
        key=lambda r: _ORDEN_RIESGO[Riesgo(r)],
        default=Riesgo.BAJO,
    )
    if personas_distintas >= int(reglas.parametro(db, "reportantes_para_riesgo_alto")):
        riesgo = Riesgo.ALTO
    return str(riesgo)


def _plazo(db: Session, riesgo: str) -> timedelta:
    return timedelta(hours=int(reglas.parametro(db, f"reporte_horas_riesgo_{riesgo}")))


def _nuevo_codigo(db: Session) -> str:
    from sqlalchemy import text

    return str(db.scalar(text("SELECT 'RP-' || lpad(nextval('msj_reporte_codigo_seq')::text, 5, '0')")))


def caso_de_sistema(
    db: Session, tipo: str, objeto_id: str, reportado: uuid.UUID | None, motivo: str, nota: str
) -> Caso:
    """Caso abierto por Clover sin reporte de una persona (p. ej. el grupo de una cuenta expulsada). No hace commit."""
    buscar = select(Caso).where(
        Caso.objeto_tipo == tipo, Caso.objeto_id == objeto_id, Caso.estado == EstadoCaso.POR_REVISAR
    )
    abierto = db.scalar(buscar)
    if abierto is not None:
        return abierto
    ahora = reloj.ahora()
    caso = Caso(
        codigo=_nuevo_codigo(db),
        objeto_tipo=tipo,
        objeto_id=objeto_id,
        reportado_id=reportado,
        estado=EstadoCaso.POR_REVISAR,
        riesgo=Riesgo.ALTO,
        motivo_principal=reglas.MOTIVO_SANCION_DE.get(motivo, "otro"),
        vence_en=ahora + _plazo(db, Riesgo.ALTO),
        decision={"nota_sistema": nota},
    )
    caso, nuevo = servicio.crear_o_leer(db, caso, lambda: db.scalar(buscar))
    if not nuevo:
        return caso
    auditoria.registrar(
        db, "reporte.caso_de_sistema", "reporte_caso", caso.codigo, None, {"objeto_tipo": tipo, "nota": nota}
    )
    return caso


def crear(db: Session, usuario: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    tipo = (datos.get("objeto_tipo") or "").strip()
    objeto_id = str(datos.get("objeto_id") or "").strip()
    if not tipo or not objeto_id:
        raise ErrorClover("OBJETIVO_REQUERIDO", "Dinos qué quieres reportar.", 422)
    motivo = motivos.validar(db, reglas.LISTA_REPORTE, datos.get("motivo_codigo"), datos.get("detalle"))
    tipos_motivo = {m["codigo"] for m in reglas.motivos_para(tipo)}
    if motivo.codigo not in tipos_motivo:
        raise ErrorClover(
            "MOTIVO_DESCONOCIDO", "Elige un motivo de la lista.", 422, detalles={"codigos": sorted(tipos_motivo)}
        )
    detalle = (datos.get("detalle") or "").strip() or None
    if detalle and len(detalle) > 500:
        raise ErrorClover(
            "DETALLE_MUY_LARGO", "Cuéntanos lo que pasó en hasta 500 caracteres.", 422, detalles={"maximo": 500}
        )
    evidencias = [str(e).strip() for e in (datos.get("evidencias") or []) if str(e).strip()]
    max_ev = int(reglas.parametro(db, "reporte_evidencias_maximo"))
    if len(evidencias) > max_ev:
        raise ErrorClover(
            "DEMASIADAS_EVIDENCIAS", f"Puedes adjuntar hasta {max_ev} capturas.", 422, detalles={"maximo": max_ev}
        )
    for ref in evidencias:
        if not ref.startswith(archivos.PREFIJO_REFERENCIA):
            raise ErrorClover("ARCHIVO_INVALIDO", "Sube la captura antes de enviar el reporte.", 422)
        archivos.validar_referencia(db, ref, usuario.id, {PROPOSITO_EVIDENCIA})
    desde = reloj.ahora() - timedelta(days=1)
    hechos = db.scalar(select(func.count()).where(Reporte.reportante_id == usuario.id, Reporte.creado_en >= desde))
    maximo = int(reglas.parametro(db, "reportes_por_dia"))
    if (hechos or 0) >= maximo:
        raise ErrorClover(
            "DEMASIADOS_REPORTES",
            "Enviaste muchos reportes hoy. Vuelve a intentarlo mañana.",
            429,
            detalles={"limite": maximo},
        )

    d = describir(db, tipo, objeto_id, usuario)
    if d["dueno_id"] == usuario.id:
        raise ErrorClover("REPORTE_PROPIO", "No puedes reportar algo tuyo.", 422)

    # «Ya reportado»: agrega información al reporte que ya hizo esta persona sobre el mismo objetivo abierto.
    previo = db.scalar(
        select(Reporte)
        .join(Caso, Caso.id == Reporte.caso_id)
        .where(
            Reporte.reportante_id == usuario.id,
            Reporte.objeto_tipo == tipo,
            Reporte.objeto_id == objeto_id,
            Caso.estado == EstadoCaso.POR_REVISAR,
        )
    )
    if previo is not None:
        previo.agregados = [
            *previo.agregados,
            {"motivo": motivo.codigo, "detalle": detalle, "evidencias": evidencias, "en": reloj.ahora().isoformat()},
        ]
        auditoria.registrar(
            db,
            "reporte.ampliado",
            "reporte_caso",
            db.get(Caso, previo.caso_id).codigo,
            usuario,
            {"reporte": previo.codigo},
        )
        db.commit()
        return _respuesta(previo, ya_reportado=True)

    ahora = reloj.ahora()
    codigo = _nuevo_codigo(db)
    for intento in range(2):
        caso = db.scalar(
            select(Caso)
            .where(Caso.objeto_tipo == tipo, Caso.objeto_id == objeto_id, Caso.estado == EstadoCaso.POR_REVISAR)
            .with_for_update()
        )
        if caso is None:
            riesgo = reglas.RIESGO_DE.get(motivo.codigo, Riesgo.BAJO)
            caso = Caso(
                codigo=codigo,
                objeto_tipo=tipo,
                objeto_id=objeto_id,
                reportado_id=d["dueno_id"],
                estado=EstadoCaso.POR_REVISAR,
                riesgo=riesgo,
                motivo_principal=reglas.MOTIVO_SANCION_DE[motivo.codigo],
                vence_en=ahora + _plazo(db, riesgo),
            )
            try:
                with db.begin_nested():
                    db.add(caso)  # adentro: `begin_nested` escribe lo pendiente ANTES del SAVEPOINT
                    db.flush()
            except IntegrityError:
                if intento == 0:
                    continue  # otro reporte creó el caso al mismo tiempo: se agrega a ese
                raise
        break
    contexto = d["contexto"]
    r = Reporte(
        codigo=codigo,
        caso_id=caso.id,
        reportante_id=usuario.id,
        objeto_tipo=tipo,
        objeto_id=objeto_id,
        motivo_codigo=motivo.codigo,
        detalle=detalle,
        evidencias=evidencias,
        contexto=contexto,
    )
    db.add(r)
    db.flush()
    nuevo_riesgo = _riesgo(db, caso)
    if _ORDEN_RIESGO[Riesgo(nuevo_riesgo)] < _ORDEN_RIESGO[Riesgo(caso.riesgo)]:
        caso.riesgo = nuevo_riesgo
        caso.vence_en = min(
            caso.vence_en,
            caso.creado_en + _plazo(db, nuevo_riesgo) if caso.creado_en else ahora + _plazo(db, nuevo_riesgo),
        )
        caso.motivo_principal = reglas.MOTIVO_SANCION_DE[motivo.codigo]
    auditoria.registrar(
        db,
        "reporte.creado" if caso.codigo == r.codigo else "reporte.agrupado",
        "reporte_caso",
        caso.codigo,
        usuario,
        {"reporte": r.codigo, "objeto_tipo": tipo, "motivo": motivo.codigo},
    )
    eventos.publicar(
        db,
        "reporte.creado",
        {
            "reporte_codigo": r.codigo,
            "caso_codigo": caso.codigo,
            "objeto_tipo": tipo,
            "objeto_id": objeto_id,
            "reportado_id": str(caso.reportado_id) if caso.reportado_id else None,
            "motivo": motivo.codigo,
            "riesgo": caso.riesgo,
        },
    )
    db.commit()
    salida = _respuesta(r, ya_reportado=False)
    # Casillas de C29: «Bloquear también» (lo hace el dueño de los bloqueos, `relaciones.bloquear`; el sustituto no
    # bloquea y devuelve False) y «Salir del grupo». El reporte ya quedó guardado: si el bloqueo falla, no se pierde.
    if datos.get("bloquear") and d["dueno_id"]:
        bloquear = getattr(servicio.relaciones(), "bloquear", None)
        if callable(bloquear):
            try:
                aplicado = bool(bloquear(db, usuario.id, d["dueno_id"]))
                db.commit()
            except ErrorClover:
                db.rollback()
                aplicado = False
            salida["bloqueo_aplicado"] = aplicado
    if datos.get("salir_del_grupo") and tipo == "grupo":
        try:
            grupos.salir(db, usuario, objeto_id)
            salida["salio_del_grupo"] = True
        except (NoEncontrado, ErrorClover):
            db.rollback()
    return salida


def _respuesta(r: Reporte, ya_reportado: bool) -> dict[str, Any]:
    return {
        "codigo": r.codigo,
        "ya_reportado": ya_reportado,
        "reportado_en": r.creado_en,
        "titulo": "Recibimos tu reporte",
        "mensaje": "Una persona del equipo de Clover lo revisa. Te contamos el resultado por notificación.",
        "emergencia": "Si alguien está en peligro, llama a la línea de emergencias 123."
        if r.motivo_codigo in reglas.MOTIVOS_EMERGENCIA
        else None,
        "bloqueo_aplicado": False,
        "salio_del_grupo": False,
    }


def estado(db: Session, usuario: Usuario, tipo: str, objeto_id: str) -> dict[str, Any]:
    r = db.scalar(
        select(Reporte)
        .where(Reporte.reportante_id == usuario.id, Reporte.objeto_tipo == tipo, Reporte.objeto_id == objeto_id)
        .order_by(Reporte.creado_en.desc())
        .limit(1)
    )
    return {
        "ya_reportado": r is not None,
        "codigo": r.codigo if r else None,
        "reportado_en": r.creado_en if r else None,
    }


# ---- Panel A14 -------------------------------------------------------------------------------------------------

_TEXTOS_SANCION: dict[str, str] = {}


def _texto_sancion(db: Session, codigo: str) -> str:
    if not _TEXTOS_SANCION:
        for m in motivos.listar(db, reglas.LISTA_SANCION):
            _TEXTOS_SANCION[m.codigo] = m.texto
    return _TEXTOS_SANCION.get(codigo, codigo)


def obtener_caso(db: Session, codigo: str, bloquear: bool = False) -> Caso:
    q = select(Caso).where(Caso.codigo == (codigo or "").strip().upper())
    if bloquear:
        q = q.with_for_update()
    c = db.scalar(q)
    if c is None:
        raise NoEncontrado("No encontramos ese reporte.", "REPORTE_NO_ENCONTRADO")
    return c


def _titulo_caso(db: Session, c: Caso, nombres: dict[uuid.UUID, personas.Persona]) -> str:
    if c.objeto_tipo in ("grupo", "canal"):
        try:
            conv = servicio.obtener(db, c.objeto_id)
            if conv.tipo == TipoConversacion.GRUPO:
                return conv.nombre or "Grupo"
        except NoEncontrado:
            pass
    p = nombres.get(c.reportado_id) if c.reportado_id else None
    return p.nombre if p else "—"


def cola(
    db: Session, pag: Paginacion, estado_caso: str = "por_revisar", tipo: str | None = None, riesgo: str | None = None
) -> dict[str, Any]:
    q = select(Caso)
    if estado_caso != "todos":
        if estado_caso not in {e.value for e in EstadoCaso}:
            raise ErrorClover("ESTADO_INVALIDO", "Elige una pestaña de la lista.", 422)
        q = q.where(Caso.estado == estado_caso)
    if tipo:
        q = q.where(Caso.objeto_tipo == tipo)
    if riesgo:
        q = q.where(Caso.riesgo == riesgo)
    orden_riesgo = func.array_position(["alto", "medio", "bajo"], Caso.riesgo)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    filas = list(db.scalars(q.order_by(orden_riesgo, Caso.vence_en).offset(pag.desde).limit(pag.por_pagina)))
    conteos = dict(
        db.execute(
            select(Reporte.caso_id, func.count())
            .where(Reporte.caso_id.in_([c.id for c in filas]))
            .group_by(Reporte.caso_id)
        ).all()
    )
    nombres = personas.personas(db, {c.reportado_id for c in filas} | {c.responsable_id for c in filas})
    items = []
    for c in filas:
        resp = nombres.get(c.responsable_id) if c.responsable_id else None
        items.append(
            {
                "codigo": c.codigo,
                "objeto_tipo": c.objeto_tipo,
                "objeto_id": c.objeto_id,
                "reportado": _titulo_caso(db, c, nombres),
                "reportado_id": str(c.reportado_id) if c.reportado_id else None,
                "motivo": {"codigo": c.motivo_principal, "texto": _texto_sancion(db, c.motivo_principal)},
                "reportes": int(conteos.get(c.id, 0)),
                "riesgo": c.riesgo,
                "vence_en": c.vence_en,
                "estado": c.estado,
                "responsable": {"id": str(c.responsable_id), "nombre": resp.nombre} if resp else None,
            }
        )
    abiertos = select(Caso).where(Caso.estado == EstadoCaso.POR_REVISAR).subquery()
    por_riesgo = dict(db.execute(select(abiertos.c.riesgo, func.count()).group_by(abiertos.c.riesgo)).all())
    por_tipo = dict(db.execute(select(abiertos.c.objeto_tipo, func.count()).group_by(abiertos.c.objeto_tipo)).all())
    fin_hoy = reloj.en_bogota(reloj.hoy_bogota() + timedelta(days=1), datetime.min.time())
    vencen_hoy = db.scalar(select(func.count()).select_from(abiertos).where(abiertos.c.vence_en < fin_hoy)) or 0
    recibidos = (
        db.scalar(
            select(func.count())
            .select_from(Reporte)
            .join(Caso, Caso.id == Reporte.caso_id)
            .where(Caso.estado == EstadoCaso.POR_REVISAR)
        )
        or 0
    )
    pagina = pag.armar(items, total).model_dump()
    pagina["resumen"] = {
        "por_revisar": sum(por_riesgo.values()),
        "reportes_recibidos": int(recibidos),
        "riesgo": {r: int(por_riesgo.get(r, 0)) for r in ("alto", "medio", "bajo")},
        "por_tipo": {t: int(v) for t, v in por_tipo.items()},
        "vencen_hoy": int(vencen_hoy),
    }
    return pagina


def _enmascarar_copia(copia: dict[str, Any]) -> dict[str, Any]:
    if not copia:
        return {}
    salida = dict(copia)
    if "mensajes" in copia:
        salida["mensajes"] = []
        for m in copia["mensajes"]:
            base = m.get("original") or m.get("texto") or ""
            salida["mensajes"].append(
                {
                    **{k: v for k, v in m.items() if k not in ("original", "fragmentos")},
                    "texto": filtro.enmascarar(base),
                    "dato_bloqueado": bool(m.get("fragmentos")),
                    "aviso_sistema": "Clover bloqueó un dato en este mensaje y la otra persona lo vio oculto."
                    if m.get("fragmentos")
                    else None,
                }
            )
    return salida


def _ficha_usuario(db: Session, uid: uuid.UUID | None) -> dict[str, Any] | None:
    if uid is None:
        return None
    u = db.get(Usuario, uid)
    if u is None:
        return None
    p = personas.persona(db, uid)
    boletos, rifas = db.execute(
        select(func.count(), func.count(func.distinct(Boleto.rifa_id))).where(
            Boleto.titular_id == uid, Boleto.estado != EstadoBoleto.ANULADO
        )
    ).one()
    ef = sanciones.efecto(db, uid)
    return {
        **(p.salida() if p else {}),
        "nombre_real": " ".join(x for x in (u.nombres, u.apellidos) if x) or None,
        "cuenta_desde": u.creado_en,
        "boletos": int(boletos or 0),
        "rifas_con_boletos": int(rifas or 0),
        "estado": sanciones.resumen(ef) if ef else {"tipo": "activo"},
    }


def historial_sanciones(db: Session, uid: uuid.UUID | None) -> list[dict[str, Any]]:
    if uid is None:
        return []
    filas = list(db.scalars(select(Sancion).where(Sancion.usuario_id == uid).order_by(Sancion.creada_en.desc())))
    nombres = personas.personas(db, {s.decidida_por for s in filas})
    from app.modulos.social_mensajes.modelos import Apelacion

    apelaciones = {
        a.sancion_id: a for a in db.scalars(select(Apelacion).where(Apelacion.sancion_id.in_([s.id for s in filas])))
    }
    return [
        {
            "codigo": s.codigo,
            "tipo": s.tipo,
            "dias": s.dias,
            "estado": sanciones.estado_efectivo(db, s),
            "desde": s.desde,
            "hasta": s.hasta,
            "motivo": {"codigo": s.motivo_codigo, "texto": _texto_sancion(db, s.motivo_codigo)},
            "decidio": _nombre_equipo(db, s.decidida_por, nombres),
            "apelacion": apelaciones[s.id].codigo if s.id in apelaciones else None,
        }
        for s in filas
    ]


def _nombre_equipo(
    db: Session, uid: uuid.UUID | None, cache: dict[uuid.UUID, personas.Persona] | None = None
) -> str | None:
    if uid is None:
        return None
    u = db.get(Usuario, uid)
    if u is None:
        return None
    return " ".join(x for x in (u.nombres, u.apellidos) if x) or u.codigo


def historial_bitacora(db: Session, entidad: str, entidad_id: str) -> list[dict[str, Any]]:
    filas = list(
        db.scalars(
            select(EventoAuditoria)
            .where(EventoAuditoria.entidad == entidad, EventoAuditoria.entidad_id == entidad_id)
            .order_by(EventoAuditoria.id.desc())
            .limit(50)
        )
    )
    return [
        {
            "cuando": e.ocurrido_en,
            "accion": e.accion,
            "quien": _nombre_equipo(db, e.actor_id) if e.actor_id else "Sistema",
            "datos": {
                k: v
                for k, v in (e.datos or {}).items()
                if k in ("reporte", "motivo", "tipo", "dias", "nota", "objeto_tipo")
            },
        }
        for e in filas
        if not e.accion.startswith("moderacion.")
    ]


def detalle(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    c = obtener_caso(db, codigo)
    reportes = list(db.scalars(select(Reporte).where(Reporte.caso_id == c.id).order_by(Reporte.creado_en)))
    gente = personas.personas(db, {r.reportante_id for r in reportes})
    reales = {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_([r.reportante_id for r in reportes])))}
    # Contexto: la copia del primer reporte que la tenga, con los mensajes reportados de todos resaltados.
    copia: dict[str, Any] = next((r.contexto for r in reportes if r.contexto), {})
    reportados_ids = {r.objeto_id for r in reportes if r.objeto_tipo == "mensaje"}
    if copia.get("mensajes"):
        copia = {
            **copia,
            "mensajes": [
                {**m, "reportado": m.get("reportado") or m["id"] in reportados_ids} for m in copia["mensajes"]
            ],
        }
    hace14 = reloj.ahora() - timedelta(days=14)
    acumulado: dict[str, Any] = {}
    if c.reportado_id:
        acumulado = {
            "reportes_14_dias": db.scalar(
                select(func.count())
                .select_from(Reporte)
                .join(Caso, Caso.id == Reporte.caso_id)
                .where(Caso.reportado_id == c.reportado_id, Reporte.creado_en >= hace14)
            ),
            "personas_distintas_14_dias": db.scalar(
                select(func.count(func.distinct(Reporte.reportante_id)))
                .select_from(Reporte)
                .join(Caso, Caso.id == Reporte.caso_id)
                .where(Caso.reportado_id == c.reportado_id, Reporte.creado_en >= hace14)
            ),
            "datos_bloqueados": db.scalar(
                select(func.count()).where(
                    Intento.usuario_id == c.reportado_id,
                    Intento.tipo.in_(["telefono", "correo", "enlace_pago", "dato_pago", "contacto", "canal_rechazado"]),
                )
            ),
            "datos_bloqueados_desde": db.scalar(
                select(func.min(Intento.creado_en)).where(Intento.usuario_id == c.reportado_id)
            ),
            "conversaciones_con_compradores": db.scalar(
                select(func.count())
                .select_from(Participante)
                .join(Conversacion, Conversacion.id == Participante.conversacion_id)
                .where(
                    Participante.usuario_id == c.reportado_id,
                    Conversacion.tipo.in_([TipoConversacion.DIRECTA, TipoConversacion.RIFADOR]),
                )
            ),
            "caso_en_reclamos": c.reclamo_pasado_en,
        }
    auditoria.registrar(
        db,
        "moderacion.reporte_consultado",
        "reporte_caso",
        c.codigo,
        actor,
        {"objeto_tipo": c.objeto_tipo, "mensajes_vistos": len(copia.get("mensajes", []))},
    )
    db.commit()
    resp = personas.persona(db, c.responsable_id) if c.responsable_id else None
    return {
        "codigo": c.codigo,
        "estado": c.estado,
        "riesgo": c.riesgo,
        "objeto_tipo": c.objeto_tipo,
        "objeto_id": c.objeto_id,
        "titulo": _titulo_caso(db, c, personas.personas(db, {c.reportado_id})),
        "recibido_en": c.creado_en,
        "vence_en": c.vence_en,
        "agrupa": [r.codigo for r in reportes],
        "responsable": {
            "id": str(c.responsable_id),
            "nombre": _nombre_equipo(db, c.responsable_id),
            "eres_tu": c.responsable_id == actor.id,
        }
        if resp or c.responsable_id
        else None,
        "reportado": _ficha_usuario(db, c.reportado_id),
        "contexto": _enmascarar_copia(copia),
        "quienes_reportaron": [
            {
                "codigo": r.codigo,
                "reportante": {
                    **(gente[r.reportante_id].salida() if r.reportante_id in gente else {}),
                    "nombre_real": " ".join(
                        x for x in (reales[r.reportante_id].nombres, reales[r.reportante_id].apellidos) if x
                    )
                    if r.reportante_id in reales
                    else None,
                },
                "reportado_en": r.creado_en,
                "motivo": {
                    "codigo": r.motivo_codigo,
                    "texto": reglas.TEXTO_MOTIVO.get(r.motivo_codigo, r.motivo_codigo),
                },
                "detalle": filtro.enmascarar(r.detalle) if r.detalle else None,
                "evidencias": [{"referencia": e, "url": f"/archivos/{e}/contenido"} for e in r.evidencias],
                "mensaje_adjunto": r.objeto_tipo == "mensaje",
                "agregados": [
                    {**a, "detalle": filtro.enmascarar(a["detalle"]) if a.get("detalle") else None} for a in r.agregados
                ],
            }
            for r in reportes
        ],
        "acumulado": acumulado,
        "historial_sanciones": historial_sanciones(db, c.reportado_id),
        "sugerencia": None,  # el asistente no tiene todavía una interfaz para A14
        "decision": c.decision,
        "historial": historial_bitacora(db, "reporte_caso", c.codigo),
    }


def conversacion_completa(
    db: Session, actor: Usuario, codigo: str, antes: int | None, limite: int = 50
) -> dict[str, Any]:
    """A14 «Ver la conversación completa»: solo la del objetivo del reporte, enmascarada y con bitácora."""
    c = obtener_caso(db, codigo)
    conv_id = None
    if c.objeto_tipo == "mensaje":
        m = _mensaje(db, c.objeto_id)
        conv_id = m.conversacion_id if m else None
    elif c.objeto_tipo in ("conversacion", "grupo", "canal"):
        try:
            conv_id = servicio.obtener(db, c.objeto_id).id
        except NoEncontrado:
            conv_id = None
    if conv_id is None:
        raise NoEncontrado("Este reporte no es sobre una conversación.", "SIN_CONVERSACION")
    conv = db.get(Conversacion, conv_id)
    assert conv is not None
    limite = max(1, min(limite, 100))
    q = select(Mensaje).where(Mensaje.conversacion_id == conv_id)
    if antes is not None:
        q = q.where(Mensaje.secuencia < antes)
    filas = list(reversed(list(db.scalars(q.order_by(Mensaje.secuencia.desc()).limit(limite + 1)))))
    hay_mas = len(filas) > limite
    filas = filas[-limite:]
    nombres = personas.personas(db, {m.autor_id for m in filas})
    reportados = {
        r
        for r in db.scalars(select(Reporte.objeto_id).where(Reporte.caso_id == c.id, Reporte.objeto_tipo == "mensaje"))
    }
    copia = {
        "conversacion": {"codigo": conv.codigo, "tipo": conv.tipo, "nombre": conv.nombre},
        "mensajes": [_foto_mensaje(m, nombres, reportados) for m in filas],
    }
    auditoria.registrar(
        db,
        "moderacion.conversacion_consultada",
        "reporte_caso",
        c.codigo,
        actor,
        {"conversacion": conv.codigo, "mensajes": len(filas)},
    )
    db.commit()
    return {**_enmascarar_copia(copia), "hay_mas": hay_mas, "cursor_antes": filas[0].secuencia if filas else None}


def tomar(db: Session, actor: Usuario, codigo: str, soltar: bool = False) -> dict[str, Any]:
    c = obtener_caso(db, codigo, bloquear=True)
    if c.estado != EstadoCaso.POR_REVISAR:
        raise Conflicto("REPORTE_RESUELTO", "Este reporte ya se resolvió.")
    if soltar:
        if c.responsable_id == actor.id:
            c.responsable_id = None
            c.tomado_en = None
            auditoria.registrar(db, "reporte.soltado", "reporte_caso", c.codigo, actor, {})
    else:
        c.responsable_id = actor.id
        c.tomado_en = reloj.ahora()
        auditoria.registrar(db, "reporte.tomado", "reporte_caso", c.codigo, actor, {})
    db.commit()
    return {"codigo": c.codigo, "responsable_id": str(c.responsable_id) if c.responsable_id else None}


def _avisar_reportantes(db: Session, c: Caso, texto: str) -> int:
    ids = set(db.scalars(select(Reporte.reportante_id).where(Reporte.caso_id == c.id)))
    for uid in ids:
        decisiones.avisar(db, uid, "Revisamos tu reporte", texto, "soporte", texto)
    return len(ids)


def _mensajes_del_caso(db: Session, c: Caso) -> list[Mensaje]:
    ids = set(db.scalars(select(Reporte.objeto_id).where(Reporte.caso_id == c.id, Reporte.objeto_tipo == "mensaje")))
    if c.objeto_tipo == "mensaje":
        ids.add(c.objeto_id)
    uuids = []
    for i in ids:
        try:
            uuids.append(uuid.UUID(i))
        except ValueError:
            continue
    return list(db.scalars(select(Mensaje).where(Mensaje.id.in_(uuids)))) if uuids else []


def sancionar(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    c = obtener_caso(db, codigo, bloquear=True)
    if c.estado != EstadoCaso.POR_REVISAR:
        raise Conflicto("REPORTE_RESUELTO", "Este reporte ya se resolvió.")
    if c.reportado_id is None:
        raise ErrorClover(
            "SIN_REPORTADO", "Este reporte no tiene a quién sancionar. Descártalo o pásalo a Reclamos y fraude.", 422
        )
    tipo = datos.get("tipo")
    if datos.get("cerrar_grupo") and c.objeto_tipo != "grupo":
        raise ErrorClover("NO_ES_GRUPO", "Solo se cierra un grupo desde un reporte de grupo.", 422)
    ocultos = 0
    if datos.get("ocultar_mensajes", True):
        for m in _mensajes_del_caso(db, c):
            if m.estado == EstadoMensaje.VISIBLE:
                m.estado = EstadoMensaje.OCULTO
                m.oculto_motivo = "moderacion"
                m.cambiado_en = reloj.ahora()
                ocultos += 1
    grupo_cerrado = None
    if datos.get("cerrar_grupo"):
        conv = servicio.obtener(db, c.objeto_id, bloquear=True)
        if conv.estado != EstadoConversacion.CERRADA:
            MAQUINA_CONVERSACION.validar(conv.estado, EstadoConversacion.CERRADA)
            conv.estado = EstadoConversacion.CERRADA
            servicio.insertar_mensaje(
                db, conv, None, "sistema", "Moderación cerró este grupo por incumplir las reglas de Clover."
            )
            eventos.publicar(
                db, "grupo.cerrado", {"conversacion_id": str(conv.id), "motivo": datos.get("motivo_codigo")}
            )
            grupo_cerrado = conv.codigo
    decision = {
        "accion": "sancionar",
        "tipo": tipo,
        "dias": datos.get("dias"),
        "motivo": datos.get("motivo_codigo"),
        "nota_interna": (datos.get("nota_interna") or "").strip() or None,
        "mensajes_ocultos": ocultos,
        "grupo_cerrado": grupo_cerrado,
        "avisar_reportantes": bool(datos.get("avisar_reportantes", True)),
    }
    if c.reportado_id == actor.id:
        raise ErrorClover("DECISION_PROPIA", "Este reporte es sobre ti: lo decide otra persona del equipo.", 409)
    # El caso se cierra ANTES de crear la sanción: en la expulsión, `aprobaciones.pedir` confirma la transacción y
    # suelta el candado; así otra persona que espere el candado ya lo encuentra resuelto (no hay doble sanción).
    decisiones.caso_cerrado(db, c, actor, EstadoCaso.SANCIONADO, decision, None)
    db.flush()
    s = decisiones.aplicar(
        db,
        actor,
        c.reportado_id,
        tipo,
        datos.get("dias"),
        datos.get("motivo_codigo"),
        datos.get("detalle_usuario"),
        datos.get("nota_interna"),
        c,
    )
    c.sancion_id = s.id
    c.decision = {**decision, "sancion": s.codigo}
    if decision["avisar_reportantes"]:
        _avisar_reportantes(db, c, "Revisamos tu reporte y tomamos medidas. Gracias por ayudarnos a cuidar Clover.")
    auditoria.registrar(
        db,
        "reporte.sancionado",
        "reporte_caso",
        c.codigo,
        actor,
        {"sancion": s.codigo, "tipo": tipo, "dias": datos.get("dias")},
    )
    eventos.publicar(
        db,
        "reporte.resuelto",
        {
            "caso_codigo": c.codigo,
            "objeto_tipo": c.objeto_tipo,
            "objeto_id": c.objeto_id,
            "decision": "sancionado",
            "sancion": s.codigo,
        },
    )
    db.commit()
    timbre.tocar()
    return {
        "codigo": c.codigo,
        "estado": c.estado,
        "sancion": {
            "codigo": s.codigo,
            "tipo": s.tipo,
            "estado": s.estado,
            "hasta": s.hasta,
            "falta_segunda_aprobacion": s.tipo == TipoSancion.EXPULSION,
        },
        "mensajes_ocultos": ocultos,
        "grupo_cerrado": grupo_cerrado,
    }


def descartar(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, motivo_detalle: str | None
) -> dict[str, Any]:
    c = obtener_caso(db, codigo, bloquear=True)
    if c.estado != EstadoCaso.POR_REVISAR:
        raise Conflicto("REPORTE_RESUELTO", "Este reporte ya se resolvió.")
    if c.reportado_id == actor.id:
        raise ErrorClover("DECISION_PROPIA", "Este reporte es sobre ti: lo decide otra persona del equipo.", 409)
    motivo = motivos.validar(db, reglas.LISTA_DESCARTE, motivo_codigo, motivo_detalle)
    decisiones.caso_cerrado(
        db,
        c,
        actor,
        EstadoCaso.DESCARTADO,
        {"accion": "descartar", "motivo": motivo.codigo, "detalle": (motivo_detalle or "").strip()},
        None,
    )
    avisados = _avisar_reportantes(db, c, "Revisamos tu reporte y no encontramos una falta a las reglas.")
    auditoria.registrar(db, "reporte.descartado", "reporte_caso", c.codigo, actor, {"motivo": motivo.codigo})
    eventos.publicar(
        db,
        "reporte.resuelto",
        {"caso_codigo": c.codigo, "objeto_tipo": c.objeto_tipo, "objeto_id": c.objeto_id, "decision": "descartado"},
    )
    db.commit()
    return {"codigo": c.codigo, "estado": c.estado, "reportantes_avisados": avisados}


def pasar_a_reclamos(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    c = obtener_caso(db, codigo, bloquear=True)
    if c.reclamo_pasado_en is not None:
        raise Conflicto("YA_EN_RECLAMOS", "Este reporte ya se pasó a Reclamos y fraude.")
    c.reclamo_pasado_en = reloj.ahora()
    auditoria.registrar(db, "reporte.pasado_a_reclamos", "reporte_caso", c.codigo, actor, {})
    eventos.publicar(
        db,
        "reporte.pasado_a_reclamos",
        {
            "caso_codigo": c.codigo,
            "objeto_tipo": c.objeto_tipo,
            "objeto_id": c.objeto_id,
            "reportado_id": str(c.reportado_id) if c.reportado_id else None,
            "motivo": c.motivo_principal,
            "actor_id": str(actor.id),
        },
    )
    db.commit()
    return {"codigo": c.codigo, "pasado_a_reclamos_en": c.reclamo_pasado_en}


_ = or_  # reservado para filtros combinados de la cola
