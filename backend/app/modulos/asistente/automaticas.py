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

from app.core import proveedores as interfaces
from app.core import reloj
from app.core.dinero import formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import numeros as numeros_rifa
from app.modulos.catalogo import motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifadores import requisitos
from app.modulos.rifas import ciclo
from app.modulos.rifas import servicio as rifas
from app.modulos.rifas.modelos import EstadoRifa, Rifa

from . import filtros, textos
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
TEMAS_POR_DEFECTO = ["fecha", "precio", "ganador", "autorizacion"]
# Ventana del resumen de R28 («Últimos 7 días»): diseño de la pantalla, no una regla legal.
VENTANA_RESUMEN_DIAS = 7
NUNCA: dict[str, str] = {
    "pago_por_fuera": "Pagos por fuera de Clover",
    "promesa": "Promesas de ganar o «trucos» para ganar",
    "datos_personales": "Datos personales tuyos o de otros compradores",
    "queja": "Quejas, reclamos y devoluciones",
}
MOTIVO_PASADA = {
    **{k: f"No la contestó: es {v[0].lower()}{v[1:]}." for k, v in NUNCA.items()},
    "pago_por_fuera": "No la contestó: es un pago por fuera de Clover. Te la pasamos.",
    "tema_apagado": "No la contestó: ese tema no está activado. Te la pasamos.",
    "sin_dato": "No la contestó: no tiene ese dato de la rifa. Te la pasamos.",
    "no_entendio": "No la contestó: no la entendió. Te la pasamos.",
}

_NUNCA_PATRONES: list[tuple[str, str]] = [
    (
        "pago_por_fuera",
        r"transferencia|consign|nequi|daviplata|te pago|pago directo|por fuera|\blink\b|enlace|"
        r"cuenta (?:bancaria|de ahorros)|efectivo|me guardas el numero",
    ),
    (
        "promesa",
        r"truco|suerte|numero ganador|cual numero|que numero me recomiend|mas probabilidad|asegur\w* (?:que )?gan",
    ),
    ("datos_personales", r"telefono|celular|whatsapp|direccion|cedula|quien (?:compro|tiene)|nombre de"),
    ("queja", r"queja|reclamo|devoluci|reembolso|estafa|denuncia|no me llego|me robaron"),
]
_TEMA_PATRONES: list[tuple[str, str]] = [
    ("ganador", r"como (?:eligen|se elige|escogen|se escoge|gana|funciona el sorteo)|quien gana|ganador"),
    (
        "fecha",
        r"(?:cuando|que dia|a que hora|fecha|hora).{0,30}(?:sorteo|juega|rifa)"
        r"|(?:sorteo|juega).{0,20}(?:cuando|hora|dia)",
    ),
    ("precio", r"cuanto (?:vale|cuesta)|precio|valor del boleto|quedan|disponibles|hay boletos"),
    ("autorizacion", r"autoriza|legal|poliza|permiso|resolucion|es real|es seguro"),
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


# ---- plantillas con datos reales --------------------------------------------------------------------------------


def respuesta_de_tema(db: Session, rifa: Rifa, tema: str) -> str | None:
    """Texto de la respuesta, armado SOLO con datos de la rifa. None si falta el dato (entonces se pasa)."""
    lot = catalogo.loteria(db, rifa.loteria_codigo).nombre if rifa.loteria_codigo else None
    fecha = rifas.bogota(rifa.fecha_sorteo) if rifa.fecha_sorteo else None
    if tema == "fecha":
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
        return rifas.texto_como_se_elige(params, rifa.cantidad_boletos, lot, rifas.fecha_txt(fecha) if fecha else None)
    if tema == "autorizacion":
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
            for k, v in TEMAS.items()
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
        _cancelar_pendientes(db, rifa.id, None)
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
    salida = []
    for r in filas:
        cfg = db.get(Automatica, r.id)
        salida.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "sorteo": rifas.fecha_txt(rifas.bogota(r.fecha_sorteo)) if r.fecha_sorteo else None,
                "activa": bool(cfg and cfg.activa),
            }
        )
    return salida


# ---- registro de lo respondido -----------------------------------------------------------------------------------


def registro_salida(r: RegistroAutomatico) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "cuando": r.creada_en,
        "alias": r.alias,
        "pregunta": r.pregunta,
        "respuesta": r.respuesta if r.estado == EstadoRegistro.RESPONDIDA else None,
        "etiqueta": textos.ETIQUETA_AUTOMATICA if r.estado == EstadoRegistro.RESPONDIDA else None,
        "tema": r.tema,
        "tema_nombre": TEMAS.get(r.tema or ""),
        "estado": r.estado,
        "estado_texto": {
            EstadoRegistro.RESPONDIDA: "Respondida",
            EstadoRegistro.PASADA: "Pasada a ti",
            EstadoRegistro.PENDIENTE: "Esperando tu respuesta",
            EstadoRegistro.CANCELADA: "Contestaste tú",
        }[EstadoRegistro(r.estado)],
        "motivo": MOTIVO_PASADA.get(r.motivo or "") if r.estado == EstadoRegistro.PASADA else None,
        "conversacion_id": r.conversacion_ref,
    }


def registro(db: Session, rifador: Usuario, codigo: str, pag: Any) -> dict[str, Any]:
    rifa = rifas.rifa_del_rifador(db, codigo, rifador)
    base = select(RegistroAutomatico).where(RegistroAutomatico.rifa_id == rifa.id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    filas = db.scalars(base.order_by(RegistroAutomatico.creada_en.desc()).offset(pag.desde).limit(pag.por_pagina))
    resumen = _resumen_registro(db, [rifa.id])
    pagina = pag.armar([registro_salida(r) for r in filas], total).model_dump()
    return {
        **pagina,
        "resumen": _texto_resumen(resumen),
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
        elif filtros.senales_salida(respuesta) or filtros.revisar_contenido(respuesta):  # defensa extra
            respuesta, motivo = None, "sin_dato"
    if motivo:
        respuesta = textos.pasada_a(_nombre_rifador(db, rifa))
    reg = RegistroAutomatico(
        rifa_id=rifa.id,
        conversacion_ref=conversacion_ref[:64],
        mensaje_ref=(mensaje_ref or "")[:64] or None,
        autor_id=autor.id if autor else None,
        alias=(autor.alias or autor.nombre_publico) if autor else "Comprador",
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


def enviar(db: Session, reg: RegistroAutomatico, rifa: Rifa) -> None:
    """Publica la respuesta por la mensajería. Si la mensajería no existe aún (503), el registro queda igual."""
    reg.estado = EstadoRegistro.PASADA if reg.motivo else EstadoRegistro.RESPONDIDA
    reg.responder_en = None
    try:
        reg.enviado_ref = interfaces.obtener("mensajeria").enviar_automatico(
            db, reg.conversacion_ref, reg.respuesta or "", rifa.rifador_id, textos.ETIQUETA_AUTOMATICA
        )
    except ErrorClover:
        reg.enviado_ref = None


def _cancelar_pendientes(db: Session, rifa_id: uuid.UUID, conversacion_ref: str | None) -> int:
    q = select(RegistroAutomatico).where(
        RegistroAutomatico.rifa_id == rifa_id, RegistroAutomatico.estado == EstadoRegistro.PENDIENTE
    )
    if conversacion_ref is not None:
        q = q.where(RegistroAutomatico.conversacion_ref == conversacion_ref)
    n = 0
    for r in db.scalars(q.with_for_update()):
        r.estado = EstadoRegistro.CANCELADA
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
            reg.estado = EstadoRegistro.CANCELADA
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
    if autor_id == str(rifa.rifador_id):
        _cancelar_pendientes(db, rifa.id, conversacion)  # contestó el rifador: el asistente no responde
        return
    mensajes = interfaces.obtener("mensajeria").contexto(db, conversacion, 5)
    texto = next((m.get("texto") for m in mensajes if str(m.get("id")) == str(datos.get("mensaje_id"))), None)
    if not texto:
        return
    autor = db.get(Usuario, uuid.UUID(autor_id)) if autor_id else None
    registrar_pregunta(db, rifa, conversacion, str(datos.get("mensaje_id") or ""), autor, texto)


def al_cambiar_estado_rifa(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `rifa.estado_cambiado`: si la rifa deja de estar en venta, no queda nada pendiente."""
    if datos.get("hacia") == EstadoRifa.EN_VENTA or not datos.get("rifa_id"):
        return
    _cancelar_pendientes(db, uuid.UUID(str(datos["rifa_id"])), None)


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
    return {"registrada": True, "registro": registro_salida(reg), "respuesta_para_el_comprador": reg.respuesta}


# ---- reportar una respuesta automática (→ A16) -------------------------------------------------------------------


def reportar(
    db: Session, usuario: Usuario, registro_id: uuid.UUID, motivo_codigo: str, detalle: str | None
) -> dict[str, Any]:
    reg = db.get(RegistroAutomatico, registro_id)
    rifa = db.get(Rifa, reg.rifa_id) if reg else None
    if reg is None or rifa is None or usuario.id not in (rifa.rifador_id, reg.autor_id):
        raise NoEncontrado("No encontramos esa respuesta.", "RESPUESTA_NO_ENCONTRADA")
    if reg.estado != EstadoRegistro.RESPONDIDA:
        raise ErrorClover("SOLO_RESPONDIDAS", "Solo se reportan respuestas que el asistente envió.", 422)
    motivo = motivos.validar(db, "asistente_reporte_automatica", motivo_codigo, detalle)
    falla = {"dato_equivocado": "dato_incorrecto", "no_debia": "otro"}.get(motivo.codigo, "otro")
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
    return {"caso": caso.codigo, "mensaje": "Gracias. El equipo de Clover la revisa."}


# ---- R23 · respuestas sugeridas -----------------------------------------------------------------------------------

_SEGURIDAD = [
    "No es nuestro. Los boletos solo se pagan dentro de Clover, en la ficha de la rifa.",
    "Si alguien te escribe por fuera de Clover para cobrarte, repórtalo desde el menú del chat.",
    "Puedes ver la autorización y la póliza en la ficha de la rifa.",
]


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
    if nunca == "pago_por_fuera":
        propuestas = list(_SEGURIDAD)
    else:
        if tema:
            base = respuesta_de_tema(db, rifa, tema)
            if base:
                propuestas.append(base)
        if nunca == "promesa":
            propuestas.append(
                "Todos los números tienen la misma probabilidad. Elige el que quieras en la ficha de la rifa."
            )
        if nunca == "queja":
            propuestas.append(
                "Lamento lo que pasó. Cuéntame qué ocurrió y lo revisamos; también puedes escribir a soporte de Clover."
            )
        for extra in (
            respuesta_de_tema(db, rifa, "fecha"),
            _SEGURIDAD[2],
            "Gracias por escribir. ¿Te ayudo con algo más de la rifa?",
        ):
            if extra and extra not in propuestas:
                propuestas.append(extra)
    limpias = [p for p in propuestas if not filtros.senales_salida(p) and not filtros.revisar_contenido(p)][:3]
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
