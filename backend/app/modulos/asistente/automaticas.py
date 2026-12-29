"""R28 · Respuestas automáticas por rifa y R23 · respuestas sugeridas al rifador.

Por qué no pueden salirse de los datos de la rifa: aquí el «modelo» solo CLASIFICA la pregunta en un tema (en
ensayo, por palabras; con el proveedor real se puede cambiar por una clasificación del modelo). El texto lo arma el
servidor con una plantilla y los datos de la rifa leídos en ese momento. Lo que no es un tema activado, o es de la
lista «nunca contesta», se le pasa al rifador.

Enganche con `social_mensajes` (docs/backend-modulos.md §7):
- Escucha `mensaje.recibido` (`mensaje_id, conversacion_id, tipo_conversacion, autor_id, rifa_codigo, es_automatico`).
- Lee el texto con `mensajeria.contexto` y publica con `mensajeria.enviar_automatico` (etiqueta «Respuesta automática ·
  Inteligencia artificial», en nombre del rifador). Con el sustituto (módulo ausente) no hay texto que leer y enviar
  responde 503: el registro queda igual, con `enviado_ref` vacío.
- Mientras no exista, `POST /ensayo/asistente/mensaje-comprador` simula el mensaje de un comprador.
"""

import re
import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core import proveedores as interfaces
from app.core.dinero import en_su_moneda, formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import numeros as numeros_rifa
from app.modulos.catalogo import motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifadores import requisitos
from app.modulos.rifas import azar, ciclo, garantias
from app.modulos.rifas import servicio as rifas
from app.modulos.rifas.modelos import EstadoRifa, Rifa

from . import filtros, nivel, textos
from .modelos import Automatica, Caso, EstadoCaso, EstadoRegistro, ModoAutomatica, OrigenCaso, RegistroAutomatico
from .proveedores import estimar_tokens
from .servicio import _evento, riesgo_de, sumar_consumo

TEMAS: dict[str, str] = {
    "fecha": "Fecha y lotería del sorteo",
    "precio": "Precio y boletos disponibles",
    "ganador": "Cómo se elige al ganador",
    "autorizacion": "Autorización y póliza",
    "entrega": "Entrega del premio",
}
# El mismo tema en una rifa «Verificada por Clover»: su nombre no promete lo que la rifa no tiene.
TEMAS_VERIFICADA = {**TEMAS, "autorizacion": "Garantías de la rifa"}
TEMAS_POR_DEFECTO = ["fecha", "precio", "ganador", "autorizacion"]
# Ventana del resumen de R28 («Últimos 7 días»): diseño de la pantalla, no una regla legal.
VENTANA_RESUMEN_DIAS = 7
NUNCA: dict[str, str] = {
    "pago_por_fuera": "Pagos por fuera de Clover",
    "promesa": "Promesas de ganar o «trucos» para ganar",
    "datos_personales": "Datos personales tuyos o de otros compradores",
    "queja": "Quejas, reclamos y devoluciones",
    "cuando_autorizacion": "Cuándo tendrá autorización la rifa",
}
MOTIVO_PASADA = {
    **{k: f"No la contestó: es {v[0].lower()}{v[1:]}." for k, v in NUNCA.items()},
    "pago_por_fuera": "No la contestó: es un pago por fuera de Clover. Te la pasamos.",
    "cuando_autorizacion": "No la contestó: nadie puede prometer cuándo tendrá autorización una rifa. Te la pasamos.",
    "tema_apagado": "No la contestó: ese tema no está activado. Te la pasamos.",
    "sin_dato": "No la contestó: no tiene ese dato de la rifa. Te la pasamos.",
    "no_entendio": "No la contestó: no la entendió. Te la pasamos.",
}

_AUTORIZACION = r"autoriz|permiso|resolucion|coljuegos|legal"
_NUNCA_PATRONES: list[tuple[str, str]] = [
    # Lo que ya ocultó la mensajería: un enlace a otra red no es un pago.
    ("datos_personales", r"(?:enlace de contacto|telefono|correo) oculto"),
    (
        "pago_por_fuera",
        r"transferencia|consign|nequi|daviplata|te pago|pago directo|por fuera|pago oculto|"
        r"\bpag\w*[^.?!\n]{0,40}\b(?:link|enlace)|\b(?:link|enlace)[^.?!\n]{0,40}\bpag|"
        r"cuenta (?:bancaria|de ahorros)|efectivo|me guardas el numero",
    ),
    (
        "promesa",
        r"truco|suerte|numero ganador|cual numero|que numero me recomiend|mas probabilidad|asegur\w* (?:que )?gan",
    ),
    ("datos_personales", r"telefono|celular|whatsapp|direccion|cedula|quien (?:compro|tiene)|nombre de"),
    (
        "queja",
        r"queja|reclamo|devoluci|reembolso|devuelv|devolver|devolvieron|estafa|denuncia|no me llego|me robaron",
    ),
    # Cuándo la autorizan, si ya casi, si va a ser legal: contestarlo sería prometer algo que decide la autoridad.
    # En la misma frase: «¿Cuándo es el sorteo? ¿Tiene autorización?» sí se contesta.
    (
        "cuando_autorizacion",
        r"(?:cuando|que dia|para que fecha|ya casi|cuanto (?:falta|se demora|tarda))"
        rf"[^.?!\n]{{0,60}}(?:{_AUTORIZACION})"
        rf"|(?:{_AUTORIZACION})[^.?!\n]{{0,40}}(?:cuando|ya casi|se demora|en tramite)"
        rf"|\b(?:van? a|vayan? a|iran? a|piensan?|esperan?)\b[^.?!\n]{{0,30}}(?:{_AUTORIZACION})"
        r"|(?:autorizaran|sera legal|sera autorizad|tendran? (?:la |una )?(?:autorizacion|permiso))",
    ),
]
_TEMA_PATRONES: list[tuple[str, str]] = [
    ("ganador", r"como (?:eligen|se elige|escogen|se escoge|gana|funciona el sorteo)|quien gana|ganador"),
    (
        "fecha",
        r"(?:cuando|que dia|a que hora|fecha|hora).{0,30}(?:sorteo|juega|rifa)"
        r"|(?:sorteo|juega).{0,20}(?:cuando|hora|dia)",
    ),
    ("precio", r"cuanto (?:vale|cuesta)|precio|valor del boleto|quedan|disponibles|hay boletos"),
    ("autorizacion", r"autoriz|legal|poliza|permiso|resolucion|es real|es segur|coljuegos|quien (?:\w+ )?aprob"),
    ("entrega", r"entrega|envio|enviar|domicilio|recoger|soat|matricul|donde (?:se )?(?:entrega|recoge)"),
]


def clasificar(texto: str) -> tuple[str | None, str | None]:
    """(tema, motivo de «nunca contesta»). Lo de «nunca» gana siempre."""
    t = filtros.normalizar(texto)
    for clave, patron in _NUNCA_PATRONES:
        if re.search(patron, t):
            return None, clave
    for clave, patron in _TEMA_PATRONES:
        if re.search(patron, t):
            return clave, None
    return None, None


def temas_de(rifa: Rifa) -> dict[str, str]:
    return TEMAS_VERIFICADA if garantias.es_verificada(rifa) else TEMAS


# ---- plantillas con datos reales --------------------------------------------------------------------------------


@en_su_moneda
def respuesta_de_tema(db: Session, rifa: Rifa, tema: str) -> str | None:
    """Texto de la respuesta, armado SOLO con datos de la rifa. None si falta el dato (entonces se pasa)."""
    lot = catalogo.loteria(db, rifa.loteria_codigo).nombre if rifa.loteria_codigo else None
    fecha = rifas.bogota(rifa.fecha_sorteo) if rifa.fecha_sorteo else None
    if tema == "fecha":
        if fecha and azar.es_gna(rifa):
            return f"El sorteo es el {rifas.fecha_txt(fecha)} a las {rifas.hora_txt(fecha)}, con número aleatorio."
        if not (fecha and lot):
            return None
        return f"El sorteo es el {rifas.fecha_txt(fecha)} a las {rifas.hora_txt(fecha)}, con la {lot}."
    if tema == "precio":
        if not (rifa.precio_boleto and rifa.cantidad_boletos):
            return None
        c = numeros_rifa.conteos(db, rifa.id, rifa.cantidad_boletos, vencer=False)
        return (
            f"Cada boleto cuesta {formato_pesos(rifa.precio_boleto)}. Quedan {rifas.miles(c.disponibles)} de "
            f"{rifas.miles(rifa.cantidad_boletos)}."
        )
    if tema == "ganador":
        params = rifas.params_rifa(db, rifa)
        if azar.es_gna(rifa):
            return azar.como_se_elige(params, rifa.cantidad_boletos, rifas.fecha_txt(fecha) if fecha else None)
        return rifas.texto_como_se_elige(params, rifa.cantidad_boletos, lot, rifas.fecha_txt(fecha) if fecha else None)
    if tema == "autorizacion":
        if garantias.es_verificada(rifa):
            return nivel.lo_cierto(db, rifa)
        if not rifa.numero_autorizacion:
            return None
        poliza = ""
        if rifa.poliza_numero and rifa.poliza_valor_asegurado:
            poliza = f" y tiene póliza N.º {rifa.poliza_numero} por {formato_pesos(rifa.poliza_valor_asegurado)}"
        return f"La rifa está autorizada con la {rifa.numero_autorizacion}{poliza}."
    if tema == "entrega":
        perfil = requisitos.perfil(db, rifa.rifador_id)
        if not (perfil and perfil.ciudad):
            return None
        return f"El premio se entrega en {perfil.ciudad}. Coordinamos la fecha con quien gane."
    return None


def _nombre_rifador(db: Session, rifa: Rifa) -> str:
    perfil = requisitos.perfil(db, rifa.rifador_id)
    return perfil.nombre_titular if perfil else "el rifador"


# ---- configuración (R28) -----------------------------------------------------------------------------------------


def _config(db: Session, rifa: Rifa, bloquear: bool = False) -> Automatica:
    cfg = db.get(Automatica, rifa.id, with_for_update=bloquear)
    if cfg is None:
        cfg = Automatica(rifa_id=rifa.id, activa=False, modo=ModoAutomatica.ESPERA, temas=list(TEMAS_POR_DEFECTO))
        cfg.temas_pausados = []
    return cfg


def _resumen_registro(db: Session, rifa_ids: list[uuid.UUID]) -> dict[str, int]:
    desde = reloj.ahora() - timedelta(days=VENTANA_RESUMEN_DIAS)
    filas = (
        dict(
            db.execute(
                select(RegistroAutomatico.estado, func.count())
                .where(RegistroAutomatico.rifa_id.in_(rifa_ids), RegistroAutomatico.creada_en >= desde)
                .group_by(RegistroAutomatico.estado)
            ).all()
        )
        if rifa_ids
        else {}
    )
    return {"respondidas": filas.get(EstadoRegistro.RESPONDIDA, 0), "pasadas": filas.get(EstadoRegistro.PASADA, 0)}


def _texto_resumen(r: dict[str, int]) -> str:
    return f"Últimos {VENTANA_RESUMEN_DIAS} días: {r['respondidas']} respondidas · {r['pasadas']} pasadas a ti"


def configuracion(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    rifa = rifas.rifa_del_rifador(db, codigo, rifador)
    cfg = _config(db, rifa)
    en_venta = rifa.estado == EstadoRifa.EN_VENTA
    resumen = _resumen_registro(db, [rifa.id])
    from .servicio import consumo_mes, limite_de

    limite, _ = limite_de(db, rifador)
    en_pausa_limite = consumo_mes(db, rifador.id)["costo"] >= limite
    return {
        "rifa": {
            "codigo": rifa.codigo,
            "nombre": rifa.nombre_premio,
            "estado": rifa.estado,
            "nivel_garantias": rifa.nivel_garantias,
            "sorteo": rifas.fecha_txt(rifas.bogota(rifa.fecha_sorteo)) if rifa.fecha_sorteo else None,
        },
        "disponible": en_venta,
        "aviso_disponible": None if en_venta else "Solo funciona en rifas en venta.",
        "activa": cfg.activa and en_venta,
        "modo": cfg.modo,
        "espera_minutos": int(catalogo.parametro(db, "automaticas_espera_minutos")),
        "temas": [
            {
                "codigo": k,
                "nombre": v,
                "activo": k in (cfg.temas or []),
                "pausado": k in (cfg.temas_pausados or []),
                "ejemplo": respuesta_de_tema(db, rifa, k) if rifa.estado != EstadoRifa.BORRADOR else None,
            }
            for k, v in temas_de(rifa).items()
        ],
        "nunca_contesta": list(NUNCA.values()),
        "nunca_pie": (
            "Si le preguntan algo de esto o algo que no sabe, no contesta: le dice al comprador "
            f"«{textos.pasada_a(_nombre_rifador(db, rifa))}» y te avisa."
        ),
        "etiqueta": textos.ETIQUETA_AUTOMATICA,
        "registro": {
            "ultimos_7_dias": resumen,
            "texto": _texto_resumen(resumen),
        },
        "pausa_por_limite": en_pausa_limite,
        "activada_en": cfg.activada_en,
    }


def guardar(db: Session, rifador: Usuario, codigo: str, activa: bool, modo: str, temas: list[str]) -> dict[str, Any]:
    rifa = rifas.rifa_del_rifador(db, codigo, rifador, bloquear=True)
    desconocidos = [t for t in temas if t not in TEMAS]
    if desconocidos:
        raise ErrorClover("TEMA_DESCONOCIDO", "Elige temas de la lista.", 422, detalles={"temas": list(TEMAS)})
    if modo not in (ModoAutomatica.ESPERA, ModoAutomatica.AL_INSTANTE):
        raise ErrorClover("MODO_DESCONOCIDO", "Elige cuándo contesta: «espera» o «al_instante».", 422)
    if activa and rifa.estado != EstadoRifa.EN_VENTA:
        raise ErrorClover("RIFA_NO_EN_VENTA", "Las respuestas automáticas funcionan con rifas en venta.", 409)
    if activa and not temas:
        raise ErrorClover("SIN_TEMAS", "Elige al menos un tema o apaga las respuestas automáticas.", 422)
    cfg = _config(db, rifa, bloquear=True)
    primera = activa and cfg.activada_en is None
    cfg.activa = activa
    cfg.modo = modo
    cfg.temas = list(dict.fromkeys(temas))
    # Si el rifador vuelve a guardar un tema pausado por el equipo, lo da por revisado.
    cfg.temas_pausados = [t for t in (cfg.temas_pausados or []) if t not in temas]
    if primera:
        cfg.activada_en = reloj.ahora()
    cfg.actualizada_por = rifador.id
    cfg.actualizada_en = reloj.ahora()
    db.merge(cfg)
    if not activa:
        _cancelar_pendientes(db, rifa.id, None, APAGADA)
    auditoria.registrar(
        db,
        "asistente.automaticas_guardadas",
        "rifa",
        rifa.codigo,
        rifador,
        {"activa": activa, "modo": modo, "temas": temas},
    )
    db.commit()
    return {
        **configuracion(db, rifador, codigo),
        "primera_activacion": primera,
        "aviso": "Guardamos tus respuestas automáticas.",
    }


def rifas_del_rifador(db: Session, rifador: Usuario) -> list[dict[str, Any]]:
    filas = list(
        db.scalars(
            select(Rifa).where(Rifa.rifador_id == rifador.id, Rifa.estado == EstadoRifa.EN_VENTA).order_by(Rifa.codigo)
        )
    )
    activas = set(
        db.scalars(select(Automatica.rifa_id).where(Automatica.rifa_id.in_([r.id for r in filas]), Automatica.activa))
    )
    salida = []
    for r in filas:
        salida.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "sorteo": rifas.fecha_txt(rifas.bogota(r.fecha_sorteo)) if r.fecha_sorteo else None,
                "activa": r.id in activas,
            }
        )
    return salida


# ---- registro de lo respondido -----------------------------------------------------------------------------------


NO_ENVIADA = "no_enviada"  # se bloquearon, cerraron la conversación o hay una sanción
APAGADA = "apagada"  # apagó las automáticas o la rifa dejó de estar en venta


def _alias(db: Session, ids: set[uuid.UUID | None]) -> dict[uuid.UUID, str]:
    """Como se ve cada persona en el chat: su alias. Nunca su nombre, ni recortado."""
    reales = {i for i in ids if i is not None}
    if not reales:
        return {}
    fichas = interfaces.obtener("relaciones").fichas(db, reales)
    return {
        u.id: (fichas.get(u.id) or {}).get("alias") or u.alias or f"comprador.{(u.codigo or '')[-4:]}"
        for u in db.scalars(select(Usuario).where(Usuario.id.in_(reales)))
    }


def _reportes(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
    """El último caso de cada respuesta reportada."""
    if not ids:
        return {}
    casos = db.scalars(select(Caso).where(Caso.registro_id.in_(ids)).order_by(Caso.recibido_en))
    return {
        c.registro_id: {
            "codigo": c.codigo,
            "estado": c.estado,
            "texto": "Reportada · la revisa el equipo de Clover"
            if c.estado in (EstadoCaso.POR_REVISAR, EstadoCaso.ESCALADA)
            else "Reportada · el equipo de Clover ya la revisó",
        }
        for c in casos
        if c.registro_id is not None
    }


def _texto_cancelada(motivo: str | None) -> str:
    return {NO_ENVIADA: "No se envió", APAGADA: "No se envió: estaban apagadas"}.get(motivo or "", "Contestaste tú")


def registro_salida(
    r: RegistroAutomatico,
    rifa: Rifa,
    alias: dict[uuid.UUID, str],
    reporte: dict[str, Any] | None = None,
    codigos: dict[str, str] | None = None,
) -> dict[str, Any]:
    conversacion = None if r.conversacion_ref.startswith("ensayo-") else r.conversacion_ref
    return {
        "id": str(r.id),
        "cuando": r.creada_en,
        "alias": alias.get(r.autor_id, "comprador") if r.autor_id else "comprador",
        "rifa": {"codigo": rifa.codigo, "titulo": rifa.nombre_premio},
        "pregunta": r.pregunta,
        "respuesta": r.respuesta if r.estado == EstadoRegistro.RESPONDIDA else None,
        "etiqueta": textos.ETIQUETA_AUTOMATICA if r.estado == EstadoRegistro.RESPONDIDA else None,
        "tema": r.tema,
        "tema_nombre": temas_de(rifa).get(r.tema or ""),
        "estado": r.estado,
        "estado_texto": {
            EstadoRegistro.RESPONDIDA: "Respondida",
            EstadoRegistro.PASADA: "Pasada a ti",
            EstadoRegistro.PENDIENTE: "Esperando tu respuesta",
            EstadoRegistro.CANCELADA: _texto_cancelada(r.motivo),
        }[EstadoRegistro(r.estado)],
        "motivo": MOTIVO_PASADA.get(r.motivo or "") if r.estado == EstadoRegistro.PASADA else None,
        # Para «Ver la conversación» y «Responder yo»: el id sirve en /conversaciones/{ident}.
        "conversacion_id": conversacion,
        "conversacion_codigo": (codigos or {}).get(conversacion or ""),
        "mensaje_id": r.mensaje_ref,
        "respuesta_mensaje_id": r.enviado_ref,
        "se_puede_reportar": r.estado == EstadoRegistro.RESPONDIDA and reporte is None,
        "reporte": reporte,
    }


def registro(db: Session, rifador: Usuario, codigo: str | None, pag: Any, estado: str | None = None) -> dict[str, Any]:
    """El registro de una rifa o, sin `codigo`, el de todas las del rifador."""
    if codigo:
        rifa = rifas.rifa_del_rifador(db, codigo, rifador)
        propias = {rifa.id: rifa}
    else:
        propias = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.rifador_id == rifador.id))}
    base = select(RegistroAutomatico).where(RegistroAutomatico.rifa_id.in_(list(propias)))
    if estado:
        base = base.where(RegistroAutomatico.estado == estado)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    orden = base.order_by(RegistroAutomatico.creada_en.desc(), RegistroAutomatico.id)
    filas = list(db.scalars(orden.offset(pag.desde).limit(pag.por_pagina)))
    resumen = _resumen_registro(db, list(propias))
    alias = _alias(db, {r.autor_id for r in filas})
    reportes = _reportes(db, [r.id for r in filas])
    codigos = interfaces.obtener("mensajeria").codigos(db, [r.conversacion_ref for r in filas])
    items = [registro_salida(r, propias[r.rifa_id], alias, reportes.get(r.id), codigos) for r in filas]
    pagina = pag.armar(items, total).model_dump()
    return {
        **pagina,
        "resumen": _texto_resumen(resumen),
        "ultimos_7_dias": resumen,
        "vacio": total == 0,
        "mensaje_vacio": "Aún no hay respuestas automáticas. Cuando el asistente conteste algo, lo verás aquí "
        "con la hora."
        if total == 0
        else None,
    }


# ---- el camino de una pregunta -----------------------------------------------------------------------------------


def registrar_pregunta(
    db: Session,
    rifa: Rifa,
    conversacion_ref: str,
    mensaje_ref: str | None,
    autor: Usuario | None,
    texto: str,
) -> RegistroAutomatico | None:
    """Decide si contestar, pasar o esperar. No hace commit. None si las automáticas no aplican a esta rifa."""
    cfg = db.get(Automatica, rifa.id)
    if cfg is None or not cfg.activa or rifa.estado != EstadoRifa.EN_VENTA:
        return None
    from .servicio import consumo_mes, limite_de

    rifador = db.get(Usuario, rifa.rifador_id)
    if rifador is not None and consumo_mes(db, rifador.id)["costo"] >= limite_de(db, rifador)[0]:
        return None  # pausadas por límite (A16 lo muestra)
    pregunta = filtros.ocultar_tarjetas(texto.strip())[:600]
    tema, nunca = clasificar(pregunta)
    respuesta, motivo = None, None
    if nunca:
        motivo = nunca
    elif tema is None:
        motivo = "no_entendio"
    elif tema not in (cfg.temas or []) or tema in (cfg.temas_pausados or []):
        motivo = "tema_apagado"
    else:
        respuesta = respuesta_de_tema(db, rifa, tema)
        if respuesta is None:
            motivo = "sin_dato"
        elif _no_puede_salir(rifa, respuesta):  # defensa extra
            respuesta, motivo = None, "sin_dato"
    if motivo:
        respuesta = textos.pasada_a(_nombre_rifador(db, rifa))
    reg = RegistroAutomatico(
        rifa_id=rifa.id,
        conversacion_ref=conversacion_ref[:64],
        mensaje_ref=(mensaje_ref or "")[:64] or None,
        autor_id=autor.id if autor else None,
        alias=_alias(db, {autor.id})[autor.id][:60] if autor else "comprador",
        pregunta=pregunta,
        respuesta=respuesta,
        tema=tema,
        estado=EstadoRegistro.PENDIENTE,
        motivo=motivo,
        creada_en=reloj.ahora(),
    )
    if cfg.modo == ModoAutomatica.ESPERA:
        reg.responder_en = reloj.ahora() + timedelta(minutes=int(catalogo.parametro(db, "automaticas_espera_minutos")))
    db.add(reg)
    db.flush()
    if rifador is not None:
        sumar_consumo(db, rifador.id, estimar_tokens(pregunta) + 200, estimar_tokens(respuesta or ""), mensajes=1)
    if cfg.modo == ModoAutomatica.AL_INSTANTE:
        enviar(db, reg, rifa)
    return reg


def _no_puede_salir(rifa: Rifa, texto: str) -> bool:
    """Reglas del asistente y de contenido; en una rifa «verificada», también que no afirme garantías que no tiene."""
    return bool(filtros.senales_salida(texto) or filtros.revisar_contenido(texto, garantias.es_verificada(rifa)))


def enviar(db: Session, reg: RegistroAutomatico, rifa: Rifa) -> None:
    """Publica la respuesta por la mensajería. Si la mensajería no existe aún (503), el registro queda igual; si no
    deja enviarla (se bloquearon, la conversación se cerró, hay una sanción), queda «No se envió»."""
    reg.estado = EstadoRegistro.PASADA if reg.motivo else EstadoRegistro.RESPONDIDA
    reg.responder_en = None
    try:
        reg.enviado_ref = interfaces.obtener("mensajeria").enviar_automatico(
            db, reg.conversacion_ref, reg.respuesta or "", rifa.rifador_id, textos.ETIQUETA_AUTOMATICA
        )
    except ErrorClover as e:
        reg.enviado_ref = None
        if e.estado_http != 503:
            reg.estado, reg.motivo = EstadoRegistro.CANCELADA, NO_ENVIADA
            return
    if reg.estado == EstadoRegistro.PASADA:
        eventos.publicar(
            db,
            "automatica.pasada",
            {
                "registro_id": str(reg.id),
                "rifa_codigo": rifa.codigo,
                "rifador_id": str(rifa.rifador_id),
                "conversacion_id": reg.conversacion_ref,
                "motivo": reg.motivo,
            },
        )


def _cancelar_pendientes(
    db: Session, rifa_id: uuid.UUID, conversacion_ref: str | None, motivo: str | None = None
) -> int:
    q = select(RegistroAutomatico).where(
        RegistroAutomatico.rifa_id == rifa_id, RegistroAutomatico.estado == EstadoRegistro.PENDIENTE
    )
    if conversacion_ref is not None:
        q = q.where(RegistroAutomatico.conversacion_ref == conversacion_ref)
    n = 0
    for r in db.scalars(q.with_for_update()):
        r.estado = EstadoRegistro.CANCELADA
        r.motivo = motivo
        r.responder_en = None
        n += 1
    return n


def trabajo_pendientes(db: Session) -> int:
    """Trabajo en segundo plano: contesta lo que esperaba «10 minutos» sin respuesta del rifador. Hace commit."""
    filas = list(
        db.scalars(
            select(RegistroAutomatico)
            .where(
                RegistroAutomatico.estado == EstadoRegistro.PENDIENTE, RegistroAutomatico.responder_en <= reloj.ahora()
            )
            .with_for_update(skip_locked=True)
            .limit(200)
        )
    )
    for reg in filas:
        rifa = db.get(Rifa, reg.rifa_id)
        cfg = db.get(Automatica, reg.rifa_id)
        if rifa is None or cfg is None or not cfg.activa or rifa.estado != EstadoRifa.EN_VENTA:
            reg.estado, reg.motivo, reg.responder_en = EstadoRegistro.CANCELADA, APAGADA, None
            continue
        enviar(db, reg, rifa)
    db.commit()
    return len(filas)


# ---- enganches con eventos ---------------------------------------------------------------------------------------


def al_recibir_mensaje(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `mensaje.recibido` (social_mensajes). Corre en la transacción de quien publica; sin commit."""
    if datos.get("es_automatico") or not datos.get("rifa_codigo") or not datos.get("conversacion_id"):
        return
    try:
        rifa = ciclo.obtener(db, str(datos["rifa_codigo"]))
    except NoEncontrado:
        return
    conversacion = str(datos["conversacion_id"])
    autor_id = str(datos.get("autor_id") or "")
    if eventos.es_reintento() and _llego_tarde(db, rifa, conversacion, str(datos.get("mensaje_id") or "")):
        return
    if autor_id == str(rifa.rifador_id):
        _cancelar_pendientes(db, rifa.id, conversacion)  # contestó el rifador: el asistente no responde
        return
    mensajes = interfaces.obtener("mensajeria").contexto(db, conversacion, 5)
    texto = next((m.get("texto") for m in mensajes if str(m.get("id")) == str(datos.get("mensaje_id"))), None)
    if not texto:
        return
    autor = db.get(Usuario, uuid.UUID(autor_id)) if autor_id else None
    registrar_pregunta(db, rifa, conversacion, str(datos.get("mensaje_id") or ""), autor, texto)


def _llego_tarde(db: Session, rifa: Rifa, conversacion: str, mensaje_id: str) -> bool:
    """Al repetir el aviso de un mensaje: ya se atendió, o la conversación siguió y contestarlo ahora confundiría."""
    ya = select(RegistroAutomatico.id).where(
        RegistroAutomatico.rifa_id == rifa.id,
        RegistroAutomatico.conversacion_ref == conversacion,
        RegistroAutomatico.mensaje_ref == mensaje_id,
    )
    if db.scalar(ya.limit(1)) is not None:
        return True
    ultimo = interfaces.obtener("mensajeria").contexto(db, conversacion, 1)
    return not ultimo or str(ultimo[-1].get("id")) != mensaje_id


def al_cambiar_estado_rifa(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `rifa.estado_cambiado`: si la rifa deja de estar en venta, no queda nada pendiente."""
    if datos.get("hacia") == EstadoRifa.EN_VENTA or not datos.get("rifa_id"):
        return
    rifa = db.get(Rifa, uuid.UUID(str(datos["rifa_id"])))
    if rifa is None or eventos.ya_paso(rifa.estado, datos.get("hacia")):
        return
    _cancelar_pendientes(db, uuid.UUID(str(datos["rifa_id"])), None, APAGADA)


def simular_mensaje_comprador(db: Session, comprador: Usuario, codigo: str, texto: str) -> dict[str, Any]:
    """Ensayo: sustituto de la mensajería. Registra la pregunta como si un comprador escribiera en el chat."""
    if filtros.contiene_tarjeta(texto):
        raise ErrorClover("DATOS_DE_TARJETA", textos.NO_TARJETA, 422)
    rifa = ciclo.obtener(db, codigo)
    if rifa.rifador_id == comprador.id:
        raise ErrorClover("RIFADOR_NO_COMPRA", "Escribe como comprador, no desde la cuenta del rifador.", 403)
    conversacion = f"ensayo-{comprador.id.hex[:12]}-{rifa.codigo}"
    reg = registrar_pregunta(db, rifa, conversacion, None, comprador, texto)
    db.commit()
    if reg is None:
        return {"registrada": False, "motivo": "Las respuestas automáticas no están activas en esta rifa."}
    codigos = interfaces.obtener("mensajeria").codigos(db, [reg.conversacion_ref])
    salida = registro_salida(reg, rifa, _alias(db, {reg.autor_id}), codigos=codigos)
    return {"registrada": True, "registro": salida, "respuesta_para_el_comprador": reg.respuesta}


# ---- reportar una respuesta automática (→ A16) -------------------------------------------------------------------


def reportar(
    db: Session,
    usuario: Usuario,
    registro_id: uuid.UUID | None,
    motivo_codigo: str,
    detalle: str | None,
    mensaje_id: str | None = None,
) -> dict[str, Any]:
    if registro_id is None and not mensaje_id:
        raise ErrorClover("RESPUESTA_REQUERIDA", "Dinos cuál respuesta quieres reportar.", 422)
    reg = (
        db.get(RegistroAutomatico, registro_id)
        if registro_id
        else db.scalar(select(RegistroAutomatico).where(RegistroAutomatico.enviado_ref == mensaje_id))
    )
    rifa = db.get(Rifa, reg.rifa_id) if reg else None
    if reg is None or rifa is None or usuario.id not in (rifa.rifador_id, reg.autor_id):
        raise NoEncontrado("No encontramos esa respuesta.", "RESPUESTA_NO_ENCONTRADA")
    if reg.estado != EstadoRegistro.RESPONDIDA:
        raise ErrorClover("SOLO_RESPONDIDAS", "Solo se reportan respuestas que el asistente envió.", 422)
    motivo = motivos.validar(db, "asistente_reporte_automatica", motivo_codigo, detalle)
    falla = {"dato_equivocado": "dato_incorrecto", "tono": "tono"}.get(motivo.codigo, "otro")
    caso = db.scalar(select(Caso).where(Caso.registro_id == reg.id, Caso.estado == EstadoCaso.POR_REVISAR))
    queja = {
        "motivo": motivo.codigo,
        "texto": motivo.texto,
        "detalle": filtros.ocultar_tarjetas((detalle or "").strip())[:600] or None,
        "quien": "rifador" if usuario.id == rifa.rifador_id else "comprador",
        "cuando": reloj.ahora().isoformat(),
    }
    if caso is None:
        caso = Caso(
            origen=OrigenCaso.AUTOMATICA_REPORTADA,
            riesgo=riesgo_de([falla]),
            fallas=[falla],
            usuario_id=rifa.rifador_id,
            registro_id=reg.id,
            rifa_id=rifa.id,
            copia=[
                {"rol": "comprador", "alias": reg.alias, "texto": reg.pregunta, "creado_en": reg.creada_en.isoformat()},
                {
                    "rol": "automatica",
                    "texto": reg.respuesta,
                    "etiqueta": textos.ETIQUETA_AUTOMATICA,
                    "en_revision": True,
                    "creado_en": reg.creada_en.isoformat(),
                },
            ],
            respuesta_original=reg.respuesta or "",
            recibido_en=reloj.ahora(),
        )
        db.add(caso)
    caso.queja = queja
    caso.historial = [
        *(caso.historial or []),
        _evento(queja["quien"].capitalize(), f"Reportó la respuesta automática: {motivo.texto}."),
    ]
    db.flush()
    db.commit()
    return {
        "caso": caso.codigo,
        "reporte": _reportes(db, [reg.id])[reg.id],
        "mensaje": "Gracias. El equipo de Clover la revisa.",
    }


# ---- R23 · respuestas sugeridas -----------------------------------------------------------------------------------

_SEGURIDAD = [
    "No es nuestro. Los boletos solo se pagan dentro de Clover, en la ficha de la rifa.",
    "Si alguien te escribe por fuera de Clover para cobrarte, repórtalo desde el menú del chat.",
    "Puedes ver la autorización y la póliza en la ficha de la rifa.",
]
_FICHA_VERIFICADA = "En la ficha de la rifa ves sus garantías y las que todavía no tiene."
_MISMA_PROBABILIDAD = "Todos los números tienen la misma probabilidad. Elige el que quieras en la ficha de la rifa."


def sugerencia_pregunta(db: Session, rifador: Usuario, pregunta_codigo: str) -> dict[str, Any]:
    """R26 · Una propuesta para contestar una pregunta pública, con los datos de la rifa. Nunca se publica sola.

    Si no la entiende, le falta el dato o es algo que solo sabe quien rifa, no propone nada: mejor nada que un texto
    de relleno que cualquiera va a leer en la ficha."""
    texto, rifa_id = interfaces.obtener("preguntas").texto_para_responder(db, rifador, pregunta_codigo)
    rifa = db.get(Rifa, rifa_id)
    if rifa is None:
        raise NoEncontrado("No encontramos esa pregunta.", "PREGUNTA_NO_ENCONTRADA")
    from .servicio import verificar_limites

    verificar_limites(db, rifador)
    pregunta = filtros.ocultar_tarjetas(texto)
    tema, nunca = clasificar(pregunta)
    if nunca == "pago_por_fuera":
        propuesta: str | None = _SEGURIDAD[0]
    elif nunca == "promesa":
        propuesta = _MISMA_PROBABILIDAD
    else:
        propuesta = respuesta_de_tema(db, rifa, tema) if tema else None
    if propuesta and _no_puede_salir(rifa, propuesta):
        propuesta = None
    sumar_consumo(db, rifador.id, estimar_tokens(pregunta) + 200, estimar_tokens(propuesta or ""))
    db.commit()
    return {
        "etiqueta": textos.ETIQUETA_SUGERIDA,
        "aviso": "Texto sugerido por el asistente. Revísalo y edítalo antes de publicar.",
        "sugerencia": propuesta,
        "tema": tema,
    }


def sugerencias(
    db: Session,
    rifador: Usuario,
    codigo: str,
    conversacion_id: str | None,
    mensajes: list[dict[str, str]] | None,
) -> dict[str, Any]:
    """Tres textos que el rifador puede copiar al compositor. Nunca se envían solos."""
    rifa = rifas.rifa_del_rifador(db, codigo, rifador)
    from .servicio import verificar_limites

    verificar_limites(db, rifador)
    hilo: list[dict[str, str]] = []
    fuente = "cuerpo"
    if conversacion_id and not interfaces.es_sustituto("mensajeria"):
        for m in interfaces.obtener("mensajeria").contexto(db, conversacion_id, 10):
            autor = "rifador" if str(m.get("autor_id")) == str(rifador.id) else "comprador"
            hilo.append({"autor": autor, "texto": str(m.get("texto") or "")})
        fuente = "mensajeria"
    else:
        hilo = [{"autor": m.get("autor", "comprador"), "texto": str(m.get("texto") or "")} for m in (mensajes or [])][
            -10:
        ]
    ultima = next((m["texto"] for m in reversed(hilo) if m["autor"] == "comprador"), "")
    ultima = filtros.ocultar_tarjetas(ultima)
    tema, nunca = clasificar(ultima)
    propuestas: list[str] = []
    en_ficha = _FICHA_VERIFICADA if garantias.es_verificada(rifa) else _SEGURIDAD[2]
    if nunca == "pago_por_fuera":
        propuestas = [*_SEGURIDAD[:2], en_ficha]
    else:
        if tema:
            base = respuesta_de_tema(db, rifa, tema)
            if base:
                propuestas.append(base)
        if nunca == "promesa":
            propuestas.append(_MISMA_PROBABILIDAD)
        if nunca == "queja":
            propuestas.append(
                "Lamento lo que pasó. Cuéntame qué ocurrió y lo revisamos; también puedes escribir a soporte de Clover."
            )
        for extra in (
            respuesta_de_tema(db, rifa, "fecha"),
            en_ficha,
            "Gracias por escribir. ¿Te ayudo con algo más de la rifa?",
        ):
            if extra and extra not in propuestas:
                propuestas.append(extra)
    limpias = [p for p in propuestas if not _no_puede_salir(rifa, p)][:3]
    sumar_consumo(
        db, rifador.id, estimar_tokens(" ".join(m["texto"] for m in hilo)) + 200, estimar_tokens(" ".join(limpias))
    )
    db.commit()
    return {
        "etiqueta": textos.ETIQUETA_SUGERIDA,
        "aviso": "Texto sugerido por el asistente. Revísalo y edítalo antes de enviar.",
        "sugerencias": [{"texto": p} for p in limpias],
        "fuente": fuente,
        "tema": tema,
    }
