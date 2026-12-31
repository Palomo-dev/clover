"""Preguntas de la rifa (C20) y respuestas del rifador (R26), con ocultamiento por el rifador o por moderación.

- Las preguntas y respuestas son públicas. Una oculta sale como fila «Ocultamos esta pregunta…», sin texto ni alias.
- Se pregunta solo con la rifa en venta; con ventas cerradas se siguen leyendo.
- Textos limpios y sin teléfonos, correos ni enlaces. Límite por persona y hora (parámetro).
- Quien fue bloqueado por el rifador no puede preguntar en sus rifas (sin decirle por qué).

Contrato para otros módulos (no hace commit): `contar_preguntas`, `pendientes_rifador`, `responder_automatico`.
"""

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido import comun, relaciones, tarjetas
from app.modulos.social_contenido.modelos import OrigenOcultamiento, PerfilSocial, Pregunta

TEXTO_OCULTA = "Ocultamos esta pregunta porque incumplía las reglas."
MENSAJES_CONTACTO_PREGUNTA = {
    "telefono": "Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.",
    "enlace": "Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.",
}
MENSAJES_CONTACTO_RESPUESTA = {
    "telefono": "Quita el número de teléfono. Las respuestas públicas no pueden tener datos de contacto.",
    "enlace": "Quita el enlace. Las respuestas públicas no pueden tener enlaces.",
}
REGLAS = {
    "titulo": "Antes de preguntar",
    "lineas": [
        "Pregunta sobre el premio, la entrega o el sorteo.",
        "Tu pregunta y la respuesta las ve todo el mundo.",
        "No escribas teléfonos, correos ni enlaces de pago: los ocultamos.",
        "Nada de insultos ni ventas. Las preguntas que incumplan se ocultan.",
    ],
}


def _rifa(db: Session, codigo: str) -> Rifa:
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo.strip().upper()))
    publicas = (
        EstadoRifa.EN_VENTA,
        EstadoRifa.VENTAS_CERRADAS,
        EstadoRifa.GANADOR_NO_VENDIDO,
        EstadoRifa.SORTEADA,
        EstadoRifa.PREMIO_ENTREGADO,
        EstadoRifa.LIQUIDADA,
    )
    if rifa is None or rifa.estado not in publicas:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def _pregunta(db: Session, codigo: str, bloquear: bool = False) -> Pregunta:
    q = select(Pregunta).where(Pregunta.codigo == codigo.strip().upper())
    if bloquear:
        q = q.with_for_update()
    p = db.scalar(q)
    if p is None:
        raise NoEncontrado("No encontramos esa pregunta.", "PREGUNTA_NO_ENCONTRADA")
    return p


def _alias(db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, str]:
    if not ids:
        return {}
    filas = db.execute(select(PerfilSocial.usuario_id, PerfilSocial.alias).where(PerfilSocial.usuario_id.in_(ids)))
    return {uid: alias for uid, alias in filas}


def _fotos(db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, str | None]:
    return {uid: f["foto_url"] for uid, f in proveedores.obtener("relaciones").fichas(db, ids).items()}


def _salida(
    p: Pregunta,
    alias: dict[uuid.UUID, str],
    rifador: dict[str, Any],
    fotos: dict[uuid.UUID, str | None],
    para_rifador: bool = False,
) -> dict:
    if p.oculta and not para_rifador:
        return {"codigo": p.codigo, "oculta": True, "texto_oculta": TEXTO_OCULTA, "creada_en": None}
    salida: dict[str, Any] = {
        "codigo": p.codigo,
        "oculta": p.oculta,
        "alias": alias.get(p.autor_id, "comprador"),
        "autor_codigo": None,
        "autor_foto_url": fotos.get(p.autor_id),  # solo si la muestra
        "texto": p.texto,
        "creada_en": comun.en_bogota(p.creada_en),
        "fecha_texto": comun.fecha(p.creada_en),
        "respuesta": None,
        "sin_respuesta_texto": None if p.respuesta else "Sin respuesta todavía",
    }
    if p.respuesta:
        salida["respuesta"] = {
            "texto": p.respuesta,
            "rifador": rifador.get("nombre"),
            "foto_url": rifador.get("foto_url"),
            "verificado": rifador.get("verificado", False),
            "etiqueta": "Respuesta automática" if p.respuesta_automatica else "Rifador",
            "automatica": p.respuesta_automatica,
            "pie": "La escribió el sistema con los datos de la rifa." if p.respuesta_automatica else None,
            "respondida_en": comun.en_bogota(p.respondida_en),
            "fecha_texto": comun.fecha(p.respondida_en),
            "editada": p.respuesta_editada_en is not None,
        }
    if para_rifador:
        salida["oculta_motivo"] = p.oculta_motivo
        salida["oculta_origen"] = p.oculta_origen
        salida["puedes_mostrarla"] = p.oculta and p.oculta_origen == OrigenOcultamiento.RIFADOR
    return salida


# ---- C20 · Público --------------------------------------------------------------------------------------------


def listar(db: Session, visor: Usuario | None, rifa_codigo: str, filtro: str, corte: comun.Corte) -> dict[str, Any]:
    rifa = _rifa(db, rifa_codigo)
    if filtro not in ("recientes", "respondidas", "sin_responder"):
        raise ErrorClover("FILTRO_INVALIDO", "Elige «recientes», «respondidas» o «sin_responder».", 422)
    base = select(Pregunta).where(Pregunta.rifa_id == rifa.id)
    totales = dict(
        db.execute(
            select(
                func.count().label("todas"),
                func.count().filter(Pregunta.respuesta.is_not(None), Pregunta.oculta.is_(False)).label("respondidas"),
                func.count().filter(Pregunta.respuesta.is_(None), Pregunta.oculta.is_(False)).label("sin_responder"),
            ).where(Pregunta.rifa_id == rifa.id)
        )
        .one()
        ._mapping
    )
    q = base
    if filtro == "respondidas":
        q = q.where(Pregunta.respuesta.is_not(None), Pregunta.oculta.is_(False))
    elif filtro == "sin_responder":
        q = q.where(Pregunta.respuesta.is_(None), Pregunta.oculta.is_(False))
    cur = comun.cursor_de(corte, f"preguntas_{filtro}")
    if cur:
        q = q.where(
            or_(Pregunta.creada_en < cur["t"], and_(Pregunta.creada_en == cur["t"], Pregunta.codigo < cur["c"]))
        )
    filas = list(db.scalars(q.order_by(Pregunta.creada_en.desc(), Pregunta.codigo.desc()).limit(corte.limite + 1)))
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    alias = _alias(db, {p.autor_id for p in filas})
    fotos = _fotos(db, {p.autor_id for p in filas})
    rifador = tarjetas.rifadores(db, {rifa.rifador_id}).get(rifa.rifador_id, {})
    abiertas = rifa.estado == EstadoRifa.EN_VENTA
    ultimo = filas[-1] if filas else None
    vacio = None
    if not filas and not cur:
        if filtro == "sin_responder" and totales["todas"]:
            vacio = {"titulo": "Todas las preguntas tienen respuesta.", "texto": None}
        elif filtro == "respondidas" and totales["todas"]:
            vacio = {"titulo": "Todavía no hay preguntas respondidas.", "texto": None}
        else:
            vacio = {
                "titulo": "Todavía no hay preguntas",
                "texto": "Pregunta lo que necesites saber del premio, la entrega o el sorteo. El rifador responde "
                "aquí, a la vista de todos.",
            }
    resumen = tarjetas.rifas(db, [rifa])[rifa.id]
    total = int(totales["todas"])
    return comun.pagina(
        [_salida(p, alias, rifador, fotos) for p in filas],
        hay_mas,
        {"tipo": f"preguntas_{filtro}", "t": ultimo.creada_en, "c": ultimo.codigo} if ultimo else None,
        rifa={
            k: resumen[k]
            for k in (
                "codigo",
                "nombre_premio",
                "precio_boleto_texto",
                "cantidad_boletos_texto",
                "fecha_sorteo_texto",
                "estado",
            )
        },
        conteos={k: int(v) for k, v in totales.items()},
        total_texto=f"{total} pregunta" if total == 1 else f"{total} preguntas",
        reglas=REGLAS,
        abiertas=abiertas,
        cerradas_texto=None if abiertas else "Las preguntas se cerraron con las ventas.",
        ayuda_alias=f"Se publica con tu alias, {relaciones.perfil_de(db, visor.id, crear=False).alias}."
        if visor and relaciones.perfil_de(db, visor.id, crear=False)
        else "Se publica con tu alias.",
        vacio=vacio,
    )


def preguntar(db: Session, autor: Usuario, rifa_codigo: str, texto: Any) -> dict[str, Any]:
    acceso.exigir_sin_suspension(db, autor)  # A15: suspendido no escribe ni publica (integradora)
    rifa = _rifa(db, rifa_codigo)
    if rifa.estado != EstadoRifa.EN_VENTA:
        raise Conflicto("PREGUNTAS_CERRADAS", "Las preguntas se cerraron con las ventas.")
    if autor.id == rifa.rifador_id:
        raise ErrorClover("NO_A_TI_MISMO", "No puedes preguntar en tu propia rifa.", 422)
    if relaciones.esta_bloqueado(db, autor.id, rifa.rifador_id):
        raise ErrorClover("NO_PUEDES_PREGUNTAR", "No puedes publicar preguntas en esta rifa.", 403)
    limpio = comun.limpiar_texto(texto, "texto", 10, 280, MENSAJES_CONTACTO_PREGUNTA, codigo="PREGUNTA_INVALIDA")
    ahora = comun.ahora()
    maximo = int(comun.parametro(db, "soc_preguntas_por_hora"))
    recientes = (
        db.scalar(
            select(func.count())
            .select_from(Pregunta)
            .where(Pregunta.autor_id == autor.id, Pregunta.creada_en >= ahora - timedelta(hours=1))
        )
        or 0
    )
    if recientes >= maximo:
        raise ErrorClover("DEMASIADAS_PREGUNTAS", "Hiciste muchas preguntas en poco tiempo. Intenta más tarde.", 429)
    perfil = relaciones.perfil_de(db, autor.id)
    assert perfil is not None
    p = Pregunta(rifa_id=rifa.id, autor_id=autor.id, texto=limpio, creada_en=ahora)
    db.add(p)
    db.flush()
    db.refresh(p)
    eventos.publicar(
        db,
        "pregunta.creada",
        {
            "pregunta_codigo": p.codigo,
            "rifa_codigo": rifa.codigo,
            "rifa_id": str(rifa.id),
            "rifador_id": str(rifa.rifador_id),
            "autor_id": str(autor.id),
        },
    )
    db.commit()
    rifador = tarjetas.rifadores(db, {rifa.rifador_id}).get(rifa.rifador_id, {})
    return {
        **_salida(p, {autor.id: perfil.alias}, rifador, _fotos(db, {autor.id})),
        "mensaje": "Publicamos tu pregunta. Te avisamos cuando el rifador responda.",
    }


# ---- R26 · Rifador -----------------------------------------------------------------------------------------


def listar_rifador(
    db: Session, rifador: Usuario, estado: str, rifa_codigo: str | None, corte: comun.Corte
) -> dict[str, Any]:
    if estado not in ("pendientes", "respondidas", "ocultas"):
        raise ErrorClover("FILTRO_INVALIDO", "Elige «pendientes», «respondidas» u «ocultas».", 422)
    base_rifas = select(Rifa.id).where(Rifa.rifador_id == rifador.id)
    rifa = None
    if rifa_codigo:
        rifa = db.scalar(select(Rifa).where(Rifa.codigo == rifa_codigo.strip().upper(), Rifa.rifador_id == rifador.id))
        if rifa is None:
            raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
        base_rifas = select(Rifa.id).where(Rifa.id == rifa.id)
    condicion = {
        "pendientes": and_(Pregunta.oculta.is_(False), Pregunta.respuesta.is_(None)),
        "respondidas": and_(Pregunta.oculta.is_(False), Pregunta.respuesta.is_not(None)),
        "ocultas": Pregunta.oculta.is_(True),
    }
    conteos = db.execute(
        select(*(func.count().filter(c).label(k) for k, c in condicion.items())).where(Pregunta.rifa_id.in_(base_rifas))
    ).one()
    q = select(Pregunta).where(Pregunta.rifa_id.in_(base_rifas), condicion[estado])
    cur = comun.cursor_de(corte, f"r26_{estado}")
    if cur:
        q = q.where(
            or_(Pregunta.creada_en < cur["t"], and_(Pregunta.creada_en == cur["t"], Pregunta.codigo < cur["c"]))
        )
    filas = list(db.scalars(q.order_by(Pregunta.creada_en.desc(), Pregunta.codigo.desc()).limit(corte.limite + 1)))
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    alias = _alias(db, {p.autor_id for p in filas})
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_({p.rifa_id for p in filas})))}
    rifador_info = tarjetas.rifadores(db, {rifador.id}).get(rifador.id, {})
    fotos = _fotos(db, {p.autor_id for p in filas})
    items = [
        {
            **_salida(p, alias, rifador_info, fotos, para_rifador=True),
            "rifa_codigo": rifas[p.rifa_id].codigo,
            "rifa_nombre": rifas[p.rifa_id].nombre_premio,
        }
        for p in filas
    ]
    ultimo = filas[-1] if filas else None
    return comun.pagina(
        items,
        hay_mas,
        {"tipo": f"r26_{estado}", "t": ultimo.creada_en, "c": ultimo.codigo} if ultimo else None,
        conteos={k: int(n) for k, n in conteos._mapping.items()},
        aviso="Las preguntas y tus respuestas son públicas: las ve cualquiera en la ficha de la rifa.",
        vacio=None
        if filas or cur or estado != "pendientes"
        else {"titulo": "No tienes preguntas pendientes", "texto": "Las preguntas nuevas de tus rifas aparecen aquí."},
    )


def _propia(db: Session, rifador: Usuario, codigo: str, bloquear: bool = True) -> tuple[Pregunta, Rifa]:
    p = _pregunta(db, codigo, bloquear)
    rifa = db.get(Rifa, p.rifa_id)
    if rifa is None or rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa pregunta.", "PREGUNTA_NO_ENCONTRADA")
    return p, rifa


def responder(db: Session, rifador: Usuario, codigo: str, texto: Any) -> dict[str, Any]:
    acceso.exigir_sin_suspension(db, rifador)  # A15: suspendido no escribe ni publica (integradora)
    p, rifa = _propia(db, rifador, codigo)
    if p.oculta:
        raise Conflicto("PREGUNTA_OCULTA", "Esta pregunta está oculta: no se puede responder.")
    limpio = comun.limpiar_texto(texto, "texto", 1, 500, MENSAJES_CONTACTO_RESPUESTA, codigo="RESPUESTA_INVALIDA")
    ahora = comun.ahora()
    editada = p.respuesta is not None
    p.respuesta = limpio
    p.respondida_por = rifador.id
    p.respuesta_automatica = False
    if editada:
        p.respuesta_editada_en = ahora
    else:
        p.respondida_en = ahora
    observaciones = comun.frases(limpio, comun.PROMESAS)
    auditoria.registrar(
        db, "pregunta.respondida", "pregunta", p.codigo, rifador, {"rifa": rifa.codigo, "editada": editada}
    )
    eventos.publicar(
        db,
        "pregunta.respondida",
        {
            "pregunta_codigo": p.codigo,
            "rifa_codigo": rifa.codigo,
            "autor_id": str(p.autor_id),
            "automatica": False,
            "editada": editada,
        },
    )
    db.commit()
    alias = _alias(db, {p.autor_id})
    return {
        **_salida(
            p,
            alias,
            tarjetas.rifadores(db, {rifador.id}).get(rifador.id, {}),
            _fotos(db, {p.autor_id}),
            para_rifador=True,
        ),
        "mensaje": "Editamos tu respuesta." if editada else "Publicamos tu respuesta.",
        "observacion": (
            f"«{observaciones[0]}» es una promesa. Te sugiero explicar cómo se elige al ganador."
            if observaciones
            else None
        ),
    }


def ocultar_por_rifador(db: Session, rifador: Usuario, codigo: str, motivo: str | None) -> dict[str, Any]:
    p, rifa = _propia(db, rifador, codigo)
    return _ocultar(db, p, rifa, rifador, OrigenOcultamiento.RIFADOR, (motivo or "").strip()[:500] or None)


def mostrar_por_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    """«Deshacer»: solo lo que ocultó el mismo rifador. Lo que ocultó el equipo de Clover lo decide el equipo."""
    p, _rifa_propia = _propia(db, rifador, codigo)
    if p.oculta and p.oculta_origen != OrigenOcultamiento.RIFADOR:
        raise Conflicto("OCULTA_POR_CLOVER", "Esta pregunta la ocultó el equipo de Clover.")
    return _mostrar(db, p, rifador)


def ocultar_por_moderacion(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    p = _pregunta(db, codigo, bloquear=True)
    m = catalogo_motivos.validar(db, "ocultar_pregunta", datos.get("motivo_codigo"), datos.get("motivo_detalle"))
    rifa = db.get(Rifa, p.rifa_id)
    assert rifa is not None
    detalle = (datos.get("motivo_detalle") or "").strip()
    return _ocultar(db, p, rifa, actor, OrigenOcultamiento.MODERACION, f"{m.texto}. {detalle}".strip(". ") or m.texto)


def _ocultar(
    db: Session, p: Pregunta, rifa: Rifa, actor: Usuario | None, origen: OrigenOcultamiento, motivo: str | None
) -> dict[str, Any]:
    if p.oculta:
        return {"codigo": p.codigo, "oculta": True, "mensaje": "La pregunta ya estaba oculta."}
    p.oculta = True
    p.oculta_origen = origen
    p.oculta_motivo = motivo
    p.oculta_por = actor.id if actor else None
    p.oculta_en = comun.ahora()
    auditoria.registrar(
        db, "pregunta.ocultada", "pregunta", p.codigo, actor, {"rifa": rifa.codigo, "origen": origen, "motivo": motivo}
    )
    eventos.publicar(
        db, "pregunta.ocultada", {"pregunta_codigo": p.codigo, "rifa_codigo": rifa.codigo, "origen": origen}
    )
    db.commit()
    return {"codigo": p.codigo, "oculta": True, "mensaje": "Ocultamos la pregunta. Queda registrado."}


def mostrar_por_moderacion(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    return _mostrar(db, _pregunta(db, codigo, bloquear=True), actor)


def _mostrar(db: Session, p: Pregunta, actor: Usuario) -> dict[str, Any]:
    if not p.oculta:
        return {"codigo": p.codigo, "oculta": False, "mensaje": "La pregunta ya estaba visible."}
    origen = p.oculta_origen
    p.oculta = False
    p.oculta_origen = p.oculta_motivo = None
    p.oculta_por = None
    p.oculta_en = None
    auditoria.registrar(db, "pregunta.mostrada", "pregunta", p.codigo, actor, {"la_oculto": origen})
    db.commit()
    return {"codigo": p.codigo, "oculta": False, "mensaje": "La pregunta vuelve a verse."}


# ---- Contrato para otros módulos (sin commit) --------------------------------------------------------------


def contar_preguntas(db: Session, rifa_id: uuid.UUID) -> int:
    """Preguntas visibles de una rifa (para la ficha C2)."""
    return (
        db.scalar(
            select(func.count()).select_from(Pregunta).where(Pregunta.rifa_id == rifa_id, Pregunta.oculta.is_(False))
        )
        or 0
    )


def pendientes_rifador(db: Session, rifador_id: uuid.UUID) -> int:
    """Preguntas sin responder de las rifas del rifador (R6, R22)."""
    return (
        db.scalar(
            select(func.count())
            .select_from(Pregunta)
            .join(Rifa, Rifa.id == Pregunta.rifa_id)
            .where(Rifa.rifador_id == rifador_id, Pregunta.respuesta.is_(None), Pregunta.oculta.is_(False))
        )
        or 0
    )


def responder_automatico(db: Session, pregunta_codigo: str, texto: str) -> dict[str, Any]:
    """Para el asistente (R28): publica una respuesta marcada «Respuesta automática». No hace commit.

    No reemplaza una respuesta del rifador. Valida el texto igual que una respuesta humana.
    """
    p = _pregunta(db, pregunta_codigo, bloquear=True)
    if p.oculta or (p.respuesta is not None and not p.respuesta_automatica):
        raise Conflicto("PREGUNTA_NO_DISPONIBLE", "Esta pregunta ya tiene respuesta del rifador o está oculta.")
    p.respuesta = comun.limpiar_texto(texto, "texto", 1, 500, MENSAJES_CONTACTO_RESPUESTA, codigo="RESPUESTA_INVALIDA")
    p.respuesta_automatica = True
    p.respondida_por = None
    p.respondida_en = comun.ahora()
    rifa = db.get(Rifa, p.rifa_id)
    eventos.publicar(
        db,
        "pregunta.respondida",
        {
            "pregunta_codigo": p.codigo,
            "rifa_codigo": rifa.codigo if rifa else None,
            "autor_id": str(p.autor_id),
            "automatica": True,
            "editada": False,
        },
    )
    return {"codigo": p.codigo, "automatica": True}


class PreguntasClover:
    """Proveedor `preguntas` (app/core/proveedores.py): lo usan la ficha C2, R6/R22 y el asistente."""

    def contar(self, db: Session, rifa_id: uuid.UUID) -> int:
        return contar_preguntas(db, rifa_id)

    def pendientes_rifador(self, db: Session, rifador_id: uuid.UUID) -> int | None:
        return pendientes_rifador(db, rifador_id)

    def responder_automatico(self, db: Session, pregunta_codigo: str, texto: str) -> dict[str, Any]:
        return responder_automatico(db, pregunta_codigo, texto)

    def texto_para_responder(self, db: Session, rifador: Usuario, pregunta_codigo: str) -> tuple[str, uuid.UUID]:
        p, rifa = _propia(db, rifador, pregunta_codigo, bloquear=False)
        return p.texto, rifa.id
