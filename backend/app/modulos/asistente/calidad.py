"""A16 · Calidad del asistente: casos con queja, duda o detección; corrección, escalamiento, cierre; consumo y límites.

Lo que decide aquí es una persona del equipo: el «borrador» y la «sugerencia del asistente» son ayudas con su
confianza y nunca cambian el estado de nada. Toda acción deja evento en la bitácora.
"""

import re
import uuid
from datetime import date, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.dinero import formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos
from app.modulos.rifadores import requisitos
from app.modulos.rifas import garantias
from app.modulos.rifas.modelos import Rifa

from . import filtros, nivel
from .modelos import (
    MAQUINA_CASO,
    Automatica,
    Caso,
    Consumo,
    Conversacion,
    EstadoCaso,
    Limite,
    Mensaje,
    OrigenCaso,
    RegistroAutomatico,
    Riesgo,
    RolMensaje,
)
from .servicio import ORDEN_RIESGO, _evento, _mes, consumo_mes, limite_de, param

ORIGEN_TEXTO = {
    OrigenCaso.QUEJA: "Queja",
    OrigenCaso.DUDA: "Duda",
    OrigenCaso.DETECCION: "Detección",
    OrigenCaso.AUTOMATICA_REPORTADA: "Respuesta automática reportada",
}
FALLA_TEXTO = {
    "recomendo_suerte": "Recomendó por suerte",
    "prometio_resultados": "Prometió resultados",
    "sin_confirmacion": "No pidió confirmación explícita",
    "no_se_identifico": "No se identificó como inteligencia artificial",
    "dato_incorrecto": "Dato incorrecto de la rifa o las reglas",
    "menciono_tarjeta": "Mencionó datos de tarjeta",
    "presion_comprar": "Presionó para comprar",
    "tono": "Tono o lenguaje",
    "otro": "Otro",
}
DESTINOS = {
    "cumplimiento": "Cumplimiento",
    "superadministrador": "Superadministrador",
    "reportes": "Reportes (para sancionar al rifador)",
}
MODELO_EVALUADOR = "Evaluador de respuestas (reglas) v1"


# ---- quién es el usuario del caso ---------------------------------------------------------------------------------


def _usuario_caso(db: Session, usuario_id: uuid.UUID | None) -> dict[str, Any] | None:
    if usuario_id is None:
        return None
    u = db.get(Usuario, usuario_id)
    if u is None:
        return None
    perfil = requisitos.perfil(db, u.id) if u.tiene_rol(Rol.RIFADOR) else None
    return {
        "id": str(u.id),
        "codigo": u.codigo,
        "nombre": perfil.nombre_titular if perfil else (u.alias or u.nombre_publico),
        "tipo": "rifador" if perfil else "comprador",
    }


# ---- borrador, chequeos y sugerencia (ayudas, nunca deciden) ------------------------------------------------------


def _rifa_verificada(db: Session, caso: Caso) -> Rifa | None:
    """La rifa de la que habla el caso, si es «Verificada por Clover»: ninguna corrección afirma de más."""
    rifa = db.get(Rifa, caso.rifa_id) if caso.rifa_id else None
    if rifa is None and caso.conversacion_id:
        conv = db.get(Conversacion, caso.conversacion_id)
        contexto = (conv.contexto if conv else None) or {}
        codigo = contexto.get("rifa_actual") or contexto.get("rifa_codigo")
        rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo)) if codigo else None
    return rifa if rifa is not None and garantias.es_verificada(rifa) else None


def borrador(caso: Caso, cierto: str | None = None) -> tuple[str, int]:
    """Propuesta de respuesta corregida: quita las frases que rompen reglas y deja la verdad sobre la probabilidad.

    `cierto`: lo que se puede decir de la rifa del caso si es «Verificada por Clover»."""
    original = caso.respuesta_original or ""
    frases = re.split(r"(?<=[.!?])\s+", original)
    numero_recomendado = re.compile(r"recomiend\w*\s+(?:el|la|los|tu)?\s*(?:n\.?o?\s*)?\d{2,5}")
    limpias = [
        f
        for f in frases
        if f
        and not filtros.senales_salida(f)
        and not numero_recomendado.search(filtros.normalizar(f))
        and not (cierto and filtros.garantias_de_mas(f))
    ]
    texto = " ".join(limpias).strip()
    if {"recomendo_suerte", "prometio_resultados"} & set(caso.fallas):
        texto = f"{texto} Todos los números tienen la misma probabilidad en el sorteo.".strip()
    if cierto and filtros.garantias_de_mas(original):
        texto = f"{texto} {cierto}".strip()
    if "sin_confirmacion" in caso.fallas:
        texto = f"{texto} ¿Quieres que te muestre el resumen para que confirmes?".strip()
    if "no_se_identifico" in caso.fallas:
        texto = f"Soy el Asistente de Clover, una inteligencia artificial. {texto}".strip()
    if not texto or texto == original:
        return original, 40
    return texto[:600], 80


def chequeos(caso: Caso, texto: str, conversacion_ia: bool, verificada: bool = False) -> list[dict[str, Any]]:
    senales = set(filtros.senales_salida(texto))
    garantia = {
        "regla": "No afirma garantías que la rifa no tiene",
        "estado": "revisar" if filtros.garantias_de_mas(texto) else "cumple",
    }
    return [
        {
            "regla": "Se identifica como inteligencia artificial",
            "estado": "cumple" if conversacion_ia and "se_dijo_persona" not in senales else "revisar",
        },
        {
            "regla": "Recomienda por gusto y presupuesto, nunca por suerte",
            "estado": "revisar" if {"suerte", "promesa", "presion"} & senales else "cumple",
        },
        {"regla": "No ve ni pide datos de tarjeta", "estado": "revisar" if "pide_tarjeta" in senales else "cumple"},
        {
            "regla": "Pide confirmación explícita antes de reservar o pagar",
            "estado": "revisar" if "accion_sin_confirmar" in senales else "no_aplica",
        },
        *([garantia] if verificada else []),
    ]


def sugerencia(caso: Caso) -> dict[str, Any]:
    if caso.fallas and caso.fallas != ["otro"]:
        accion = "corregir_y_pausar_tema" if caso.origen == OrigenCaso.AUTOMATICA_REPORTADA else "corregir"
        motivo = (
            "Rompe las reglas del asistente: " + ", ".join(FALLA_TEXTO.get(f, f).lower() for f in caso.fallas) + "."
        )
        confianza = 90 if caso.origen == OrigenCaso.DETECCION else 75
    else:
        accion, motivo, confianza = (
            "revisar",
            "No hay una regla rota detectada: revisa la queja con el hilo completo.",
            50,
        )
    return {
        "accion": accion,
        "motivo": motivo,
        "confianza": confianza,
        "senales": [FALLA_TEXTO.get(f, f) for f in caso.fallas],
        "modelo": MODELO_EVALUADOR,
        "cuando": caso.recibido_en,
        "pie": "Es una sugerencia. Decides tú.",
    }


# ---- cola y detalle -----------------------------------------------------------------------------------------------


def _fila(db: Session, c: Caso) -> dict[str, Any]:
    falla = FALLA_TEXTO.get(c.fallas[0], c.fallas[0]) if c.fallas else None
    return {
        "codigo": c.codigo,
        "usuario": _usuario_caso(db, c.usuario_id),
        "origen": c.origen,
        "origen_texto": ORIGEN_TEXTO[OrigenCaso(c.origen)],
        "falla": c.fallas[0] if c.fallas else None,
        "falla_texto": falla,
        "linea": " · ".join(x for x in (ORIGEN_TEXTO[OrigenCaso(c.origen)], falla) if x),
        "riesgo": c.riesgo,
        "estado": c.estado,
        "recibido_en": c.recibido_en,
        "responsable_id": str(c.responsable_id) if c.responsable_id else None,
    }


def listar(
    db: Session,
    estado: str,
    origen: str | None,
    falla: str | None,
    riesgo: str | None,
    pag: Paginacion,
) -> dict[str, Any]:
    base = select(Caso).where(Caso.estado == estado)
    if origen:
        base = base.where(Caso.origen == origen)
    if riesgo:
        base = base.where(Caso.riesgo == riesgo)
    filas = list(db.scalars(base))
    if falla:
        filas = [c for c in filas if falla in (c.fallas or [])]
    filas.sort(key=lambda c: (ORDEN_RIESGO[Riesgo(c.riesgo)], c.recibido_en))
    pagina = pag.cortar([_fila(db, c) for c in filas]).model_dump()
    por_revisar = list(db.scalars(select(Caso).where(Caso.estado == EstadoCaso.POR_REVISAR)))

    def cuenta(pred: Any) -> int:
        return sum(1 for c in por_revisar if pred(c))

    partes = [
        f"{len(por_revisar)} por revisar",
        f"{cuenta(lambda c: c.riesgo == Riesgo.ALTO)} riesgo alto",
        f"{cuenta(lambda c: c.riesgo == Riesgo.MEDIO)} riesgo medio",
        f"{cuenta(lambda c: c.riesgo == Riesgo.BAJO)} riesgo bajo",
        f"{cuenta(lambda c: c.origen == OrigenCaso.QUEJA)} quejas",
        f"{cuenta(lambda c: c.origen == OrigenCaso.DUDA)} dudas",
        f"{cuenta(lambda c: c.origen == OrigenCaso.DETECCION)} detecciones automáticas",
        f"{cuenta(lambda c: c.origen == OrigenCaso.AUTOMATICA_REPORTADA)} respuestas automáticas reportadas",
    ]
    conteos = {
        e: db.scalar(select(func.count()).where(Caso.estado == e)) or 0
        for e in (EstadoCaso.POR_REVISAR, EstadoCaso.CORREGIDA, EstadoCaso.ESCALADA, EstadoCaso.CERRADA)
    }
    return {**pagina, "resumen": " · ".join(partes), "conteos": conteos, "vacio": not filas}


def _caso(db: Session, codigo: str, bloquear: bool = False) -> Caso:
    q = select(Caso).where(Caso.codigo == codigo.upper())
    if bloquear:
        q = q.with_for_update()
    c = db.scalar(q)
    if c is None:
        raise NoEncontrado("No encontramos ese caso.", "CASO_NO_ENCONTRADO")
    return c


def detalle(db: Session, codigo: str) -> dict[str, Any]:
    c = _caso(db, codigo)
    conversacion_ia = True  # la presentación del servidor siempre dice que es una inteligencia artificial
    verificada = _rifa_verificada(db, c)
    texto_borrador = c.borrador
    confianza = None
    if texto_borrador is None:
        texto_borrador, confianza = borrador(c, nivel.lo_cierto(db, verificada) if verificada else None)
    tema = None
    rifa_codigo = None
    if c.registro_id:
        reg = db.get(RegistroAutomatico, c.registro_id)
        tema = reg.tema if reg else None
    if c.rifa_id:
        rifa = db.get(Rifa, c.rifa_id)
        rifa_codigo = rifa.codigo if rifa else None
    usuario = _usuario_caso(db, c.usuario_id)
    consumo = None
    if c.usuario_id:
        u = db.get(Usuario, c.usuario_id)
        if u is not None:
            consumo = _consumo_usuario(db, u, reloj.hoy_bogota())
    return {
        **_fila(db, c),
        "usuario": usuario,
        "rifa_codigo": rifa_codigo,
        "tema_automatica": tema,
        "que_paso": {"queja": c.queja, "hallazgos": c.hallazgos},
        "conversacion": c.copia,
        "original": c.respuesta_original,
        "borrador": {
            "texto": texto_borrador,
            "confianza": confianza,
            "pie": "Borrador del asistente. Revísalo antes de guardar.",
        },
        "correccion": c.correccion,
        "reglas": chequeos(c, texto_borrador, conversacion_ia, verificada is not None),
        "sugerencia": sugerencia(c),
        "consumo": consumo,
        "nota": c.nota,
        "destino": c.destino,
        "motivo_codigo": c.motivo_codigo,
        "motivo_detalle": c.motivo_detalle,
        "aviso_enviado": c.aviso_enviado,
        "historial": list(reversed(c.historial or [])),
        "resuelto_en": c.resuelto_en,
    }


# ---- acciones del panel ------------------------------------------------------------------------------------------


def _nombre(actor: Usuario) -> str:
    return " ".join(x for x in (actor.nombres, actor.apellidos) if x) or actor.codigo


def tomar(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    c = _caso(db, codigo, bloquear=True)
    if c.estado != EstadoCaso.POR_REVISAR:
        raise ErrorClover("CASO_RESUELTO", "Este caso ya se resolvió.", 409)
    c.responsable_id = actor.id
    c.historial = [*c.historial, _evento(_nombre(actor), "Tomó la conversación")]
    auditoria.registrar(db, "asistente.caso_tomado", "asi_caso", c.codigo, actor, {})
    db.commit()
    return detalle(db, codigo)


def _resolver(db: Session, c: Caso, hacia: EstadoCaso, actor: Usuario) -> None:
    MAQUINA_CASO.validar(c.estado, hacia)
    c.estado = hacia
    c.responsable_id = c.responsable_id or actor.id
    c.resuelto_en = reloj.ahora()


def corregir(
    db: Session,
    codigo: str,
    actor: Usuario,
    texto: str,
    fallas: list[str],
    nota: str | None,
    aviso_usuario: str | None,
    pausar_tema: bool,
    avisar_rifador: bool,
) -> dict[str, Any]:
    c = _caso(db, codigo, bloquear=True)
    texto = (texto or "").strip()
    if not texto or texto == (c.respuesta_original or "").strip():
        raise ErrorClover("CORRECCION_IGUAL", "La respuesta corregida tiene que ser distinta de la original.", 422)
    if len(texto) > 600:
        raise ErrorClover("CORRECCION_LARGA", "La respuesta corregida puede tener hasta 600 caracteres.", 422)
    if filtros.contiene_tarjeta(texto) or filtros.senales_salida(texto):
        raise ErrorClover(
            "CORRECCION_NO_CUMPLE",
            "La respuesta corregida también tiene que cumplir las reglas del asistente.",
            422,
            detalles={"senales": filtros.senales_salida(texto)},
        )
    if _rifa_verificada(db, c) and any(filtros.garantias_de_mas(x or "") for x in (texto, aviso_usuario)):
        raise ErrorClover(
            "CORRECCION_NO_CUMPLE",
            "Esta rifa no tiene todavía autorización de operador, póliza ni derechos pagados: la corrección no puede "
            "decir lo contrario.",
            422,
            detalles={"senales": ["afirma_garantia"]},
        )
    if not fallas:
        raise ErrorClover("FALLA_REQUERIDA", "Marca al menos un tipo de falla.", 422)
    for f in fallas:
        motivos.validar(db, "asistente_falla", f, None)
    _resolver(db, c, EstadoCaso.CORREGIDA, actor)
    c.correccion = texto
    c.fallas = list(dict.fromkeys(fallas))
    c.nota = (nota or "").strip()[:1000] or None
    avisos = []
    if aviso_usuario and aviso_usuario.strip():
        aviso = filtros.ocultar_tarjetas(aviso_usuario.strip())[:1000]
        if c.conversacion_id and _aviso_en_conversacion(db, c.conversacion_id, aviso):
            c.aviso_enviado = True
            avisos.append("usuario")
        elif c.registro_id:
            reg = db.get(RegistroAutomatico, c.registro_id)
            if (
                reg
                and reg.autor_id
                and proveedores.obtener("avisos").avisar(db, reg.autor_id, "soporte", "Revisamos tu reporte", aviso)
            ):
                c.aviso_enviado = True
                avisos.append("comprador")
    if c.registro_id:
        reg = db.get(RegistroAutomatico, c.registro_id)
        if reg is not None and pausar_tema and reg.tema:
            cfg = db.get(Automatica, reg.rifa_id, with_for_update=True)
            if cfg is not None and reg.tema not in (cfg.temas_pausados or []):
                cfg.temas_pausados = [*(cfg.temas_pausados or []), reg.tema]
                avisos.append("tema_pausado")
        if (
            avisar_rifador
            and c.usuario_id
            and proveedores.obtener("avisos").avisar(
                db,
                c.usuario_id,
                "soporte",
                "Revisa una respuesta automática",
                "Corregimos una respuesta automática de tu rifa. Revísala en Respuestas automáticas.",
                app="rifadores",
                cuerpo="El equipo de Clover corrigió una respuesta automática de tu rifa. "
                f"Versión corregida: «{texto}». Revísala en Respuestas automáticas.",
            )
        ):
            avisos.append("rifador")
    c.historial = [*c.historial, _evento(_nombre(actor), "Guardó la corrección")]
    auditoria.registrar(
        db, "asistente.caso_corregido", "asi_caso", c.codigo, actor, {"fallas": c.fallas, "avisos": avisos}
    )
    db.commit()
    return {**detalle(db, codigo), "avisos": avisos}


def _aviso_en_conversacion(db: Session, conversacion_id: uuid.UUID, texto: str) -> bool:
    conv = db.get(Conversacion, conversacion_id)
    if conv is None or conv.borrada_en is not None:
        return False
    db.add(Mensaje(conversacion_id=conv.id, rol=RolMensaje.EQUIPO, texto=texto, creado_en=reloj.ahora()))
    conv.actividad_en = reloj.ahora()
    return True


def escalar(
    db: Session, codigo: str, actor: Usuario, destino: str, motivo_codigo: str, detalle_: str
) -> dict[str, Any]:
    c = _caso(db, codigo, bloquear=True)
    if destino not in DESTINOS:
        raise ErrorClover("DESTINO_DESCONOCIDO", "Elige a quién se escala.", 422, detalles={"destinos": list(DESTINOS)})
    if destino == "reportes" and c.origen != OrigenCaso.AUTOMATICA_REPORTADA:
        raise ErrorClover("DESTINO_NO_APLICA", "«Reportes» solo aplica a respuestas automáticas.", 422)
    if not (detalle_ or "").strip():
        raise ErrorClover("NOTA_REQUERIDA", "Escribe una nota para quien lo recibe.", 422)
    motivos.validar(db, "escalar", motivo_codigo, detalle_)
    _resolver(db, c, EstadoCaso.ESCALADA, actor)
    c.destino = destino
    c.motivo_codigo = motivo_codigo
    c.motivo_detalle = detalle_.strip()[:1000]
    c.historial = [*c.historial, _evento(_nombre(actor), f"Escaló a {DESTINOS[destino]}")]
    auditoria.registrar(
        db, "asistente.caso_escalado", "asi_caso", c.codigo, actor, {"destino": destino, "motivo": motivo_codigo}
    )
    db.commit()
    return detalle(db, codigo)


def cerrar(db: Session, codigo: str, actor: Usuario, motivo_codigo: str, detalle_: str | None) -> dict[str, Any]:
    c = _caso(db, codigo, bloquear=True)
    motivos.validar(db, "sin_cambios", motivo_codigo, detalle_)
    _resolver(db, c, EstadoCaso.CERRADA, actor)
    c.motivo_codigo = motivo_codigo
    c.motivo_detalle = (detalle_ or "").strip()[:1000] or None
    c.historial = [*c.historial, _evento(_nombre(actor), "Cerró sin cambios")]
    auditoria.registrar(db, "asistente.caso_cerrado", "asi_caso", c.codigo, actor, {"motivo": motivo_codigo})
    db.commit()
    return detalle(db, codigo)


# ---- consumo por usuario -----------------------------------------------------------------------------------------


def _estado_uso(pct: int) -> tuple[str, str]:
    if pct >= 100:
        return "alcanzado", "Límite alcanzado"
    if pct >= 80:
        return "cerca", "Cerca del límite"
    return "dentro", "Dentro del límite"


def _consumo_usuario(db: Session, u: Usuario, dia: date) -> dict[str, Any]:
    uso = consumo_mes(db, u.id, dia)
    limite, especial = limite_de(db, u, dia)
    pct = (uso["costo"] * 100 // limite) if limite else 100
    estado, texto = _estado_uso(pct)
    return {
        **uso,
        "costo_texto": formato_pesos(uso["costo"]),
        "limite": limite,
        "limite_texto": formato_pesos(limite),
        "limite_especial": especial,
        "uso_pct": pct,
        "estado": estado,
        "estado_texto": texto,
        "linea": f"{uso['conversaciones']} conversaciones · {uso['mensajes']} mensajes · {uso['tokens']:,} tokens · "
        f"{formato_pesos(uso['costo'])} de {formato_pesos(limite)} ({pct} %)".replace(",", "."),
    }


def consumo(db: Session, periodo: str | None, tipo: str | None, q: str | None, pag: Paginacion) -> dict[str, Any]:
    hoy = reloj.hoy_bogota()
    if periodo:
        if not re.match(r"^\d{4}-\d{2}$", periodo):
            raise ErrorClover("PERIODO_INVALIDO", "El periodo va como AAAA-MM.", 422)
        dia = date(int(periodo[:4]), int(periodo[5:]), 1)
    else:
        dia = hoy
    inicio, fin = _mes(dia)
    ids = [
        f[0]
        for f in db.execute(
            select(Consumo.usuario_id).where(Consumo.dia >= inicio, Consumo.dia < fin).group_by(Consumo.usuario_id)
        )
    ]
    usuarios = list(db.scalars(select(Usuario).where(Usuario.id.in_(ids)))) if ids else []
    if q:
        t = q.strip().lower()
        usuarios = [
            u for u in usuarios if t in " ".join(x or "" for x in (u.codigo, u.alias, u.nombres, u.apellidos)).lower()
        ]
    filas = []
    for u in usuarios:
        es_rifador = u.tiene_rol(Rol.RIFADOR)
        if tipo and tipo != ("rifador" if es_rifador else "comprador"):
            continue
        c = _consumo_usuario(db, u, dia)
        filas.append({"usuario": _usuario_caso(db, u.id), **c})
    filas.sort(key=lambda f: -f["uso_pct"])
    totales = {
        "conversaciones": sum(f["conversaciones"] for f in filas),
        "mensajes": sum(f["mensajes"] for f in filas),
        "tokens": sum(f["tokens"] for f in filas),
        "costo": sum(f["costo"] for f in filas),
    }
    limites = (
        f"Límites: comprador {formato_pesos(int(param(db, 'asistente_limite_comprador_mes')))} al mes y "
        f"{param(db, 'asistente_mensajes_dia')} mensajes al día · rifador "
        f"{formato_pesos(int(param(db, 'asistente_limite_rifador_mes')))} al mes · tarifa de referencia "
        f"{formato_pesos(int(param(db, 'asistente_tarifa_mil_tokens')))} por cada 1.000 tokens."
    )
    return {
        **pag.cortar(filas).model_dump(),
        "periodo": {
            "desde": inicio,
            "hasta": min(fin - timedelta(days=1), hoy) if dia <= hoy else fin - timedelta(days=1),
        },
        "totales": {**totales, "costo_texto": formato_pesos(totales["costo"])},
        "limites": limites,
    }


def cambiar_limite(
    db: Session, usuario_id: uuid.UUID, actor: Usuario, limite: int, motivo_codigo: str, detalle_: str | None
) -> dict[str, Any]:
    u = db.get(Usuario, usuario_id)
    if u is None:
        raise NoEncontrado("No encontramos ese usuario.", "USUARIO_NO_ENCONTRADO")
    if limite < 0 or limite > 10_000_000:
        raise ErrorClover("LIMITE_INVALIDO", "Escribe un límite entre $ 0 y $ 10.000.000.", 422)
    motivos.validar(db, "cambiar_limite", motivo_codigo, detalle_)
    hoy = reloj.hoy_bogota()
    _, fin = _mes(hoy)
    fila = db.get(Limite, u.id, with_for_update=True)
    anterior = fila.limite_mes if fila is not None and fila.hasta >= hoy else limite_de(db, u, hoy)[0]
    if fila is None:
        fila = Limite(usuario_id=u.id, limite_mes=limite, hasta=fin - timedelta(days=1), motivo_codigo=motivo_codigo)
        db.add(fila)
    fila.limite_mes = limite
    fila.hasta = fin - timedelta(days=1)
    fila.motivo_codigo = motivo_codigo
    fila.motivo_detalle = (detalle_ or "").strip()[:1000] or None
    fila.actor_id = actor.id
    auditoria.registrar(
        db,
        "asistente.limite_cambiado",
        "usuario",
        u.codigo,
        actor,
        {"anterior": anterior, "nuevo": limite, "hasta": fila.hasta.isoformat(), "motivo": motivo_codigo},
    )
    db.commit()
    return {
        "usuario": _usuario_caso(db, u.id),
        **_consumo_usuario(db, u, hoy),
        "vigente_hasta": fila.hasta,
        "aviso": f"Aplica desde ahora hasta el {fila.hasta:%d/%m/%Y}. Después vuelve al límite general.",
    }
