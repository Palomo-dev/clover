"""Catálogo propio del módulo: motivos de C29, parámetros (supuestos), riesgo de un reporte y textos fijos.

Las listas de motivos del panel para A14 y A15 ya existen en el núcleo (`sancion`, `descarte`,
`confirmar_sancion`, `levantar_sancion`, `rechazar_expulsion`) y se reutilizan tal cual: son las mismas del panel.
"""

from typing import Any

from sqlalchemy.orm import Session

from app.modulos.catalogo import servicio as catalogo

# ---- Motivos de C29 / R23 (los elige quien reporta; el detalle es opcional) ----------------------------------
LISTA_REPORTE = "reporte_usuario"

# codigo, texto, a qué motivo de sanción del panel se parece (para la cola de A14), riesgo base, tipos donde aplica
_MOTIVOS_REPORTE: list[tuple[str, str, str, str, tuple[str, ...] | None]] = [
    ("pago_por_fuera", "Pide pagar o hablar por fuera de Clover", "estafa", "alto", None),
    ("estafa", "Parece una estafa o una rifa falsa", "estafa", "alto", None),
    ("enganoso", "Información engañosa del premio o del sorteo", "enganoso", "medio", None),
    ("acoso", "Insultos, acoso o amenazas", "acoso", "alto", None),
    ("sexual_violento", "Contenido sexual o violento", "otro", "medio", None),
    ("menores", "Se dirige a menores de edad", "menores", "alto", None),
    ("suplantacion", "Se hace pasar por otra persona o empresa", "suplantacion", "alto", None),
    ("datos_contacto", "Comparte datos de contacto", "datos_contacto", "medio", None),
    ("spam", "Publicidad o mensajes repetidos", "spam", "bajo", None),
    ("video_no_coincide", "El video no coincide con la rifa", "enganoso", "medio", ("video",)),
    ("compras_por_fuera", "Organiza compras por fuera de Clover", "estafa", "alto", ("grupo",)),
    ("otro", "Otro motivo", "otro", "bajo", None),
]

MOTIVOS: list[dict[str, Any]] = [
    {
        "lista": LISTA_REPORTE,
        "codigo": codigo,
        "texto": texto,
        "minimo_detalle": 0,
        "detalle_opcional": True,
        "orden": i,
    }
    for i, (codigo, texto, _s, _r, _t) in enumerate(_MOTIVOS_REPORTE)
]
MOTIVO_SANCION_DE = {c: s for c, _t, s, _r, _ti in _MOTIVOS_REPORTE}
RIESGO_DE = {c: r for c, _t, _s, r, _ti in _MOTIVOS_REPORTE}
TEXTO_MOTIVO = {c: t for c, t, _s, _r, _ti in _MOTIVOS_REPORTE}


def motivos_para(tipo: str | None) -> list[dict[str, str]]:
    return [
        {"codigo": c, "texto": t}
        for c, t, _s, _r, tipos in _MOTIVOS_REPORTE
        if tipos is None or (tipo is not None and tipo in tipos)
    ]


# Motivos que piden la línea de emergencias en C29.
MOTIVOS_EMERGENCIA = {"acoso", "menores"}

# Listas del núcleo que usa el panel.
LISTA_SANCION = "sancion"
LISTA_DESCARTE = "descarte"
LISTA_CONFIRMAR = "confirmar_sancion"
LISTA_LEVANTAR = "levantar_sancion"
LISTA_RECHAZAR_EXPULSION = "rechazar_expulsion"
LISTA_RECHAZAR_FOTO = "rechazar_foto"

MOTIVOS += [
    {
        "lista": LISTA_RECHAZAR_FOTO,
        "codigo": codigo,
        "texto": texto,
        "minimo_detalle": 10,
        "detalle_opcional": codigo != "otro",
        "orden": orden,
        "activo": True,
    }
    for orden, (codigo, texto) in enumerate(
        (
            ("menores", "Se ve una persona menor de edad"),
            ("contacto", "Muestra un teléfono, un correo, un enlace o un dato de pago"),
            ("sensible", "Tiene violencia, contenido sexual u odio"),
            ("promesa", "Promete ganar o mete afán"),
            ("ajena", "Usa la imagen o la marca de alguien más"),
            ("otro", "No cumple las reglas de la comunidad"),
        )
    )
]

# ---- Parámetros (todos «supuesto»: decisiones de producto, no de ley) ----------------------------------------
_REF = "Supuesto de producto (social_mensajes, PLAN.md §7)"

PARAMETROS: list[dict[str, Any]] = [
    {
        "clave": "mensajes_por_minuto",
        "valor": 20,
        "unidad": "mensajes",
        "descripcion": "Mensajes por minuto por persona",
    },
    {"clave": "mensajes_por_dia", "valor": 1000, "unidad": "mensajes", "descripcion": "Mensajes por día por persona"},
    {"clave": "mensaje_largo_maximo", "valor": 2000, "unidad": "caracteres", "descripcion": "Largo de un mensaje"},
    {
        "clave": "novedad_largo_maximo",
        "valor": 500,
        "unidad": "caracteres",
        "descripcion": "Largo de una novedad (R24)",
    },
    {"clave": "mensaje_adjuntos_maximo", "valor": 4, "unidad": "fotos", "descripcion": "Fotos por mensaje"},
    {
        "clave": "grupos_creados_maximo",
        "valor": 5,
        "unidad": "grupos",
        "descripcion": "Grupos que crea una persona (R25)",
    },
    {"clave": "grupo_miembros_maximo", "valor": 5000, "unidad": "miembros", "descripcion": "Miembros de un grupo"},
    {"clave": "invitaciones_por_dia", "valor": 100, "unidad": "invitaciones", "descripcion": "Invitaciones por día"},
    {
        "clave": "solicitudes_mensaje_por_dia",
        "valor": 10,
        "unidad": "solicitudes",
        "descripcion": "Personas nuevas a las que alguien les manda una solicitud de mensaje en un día",
    },
    {
        "clave": "solicitud_mensajes_maximo",
        "valor": 1,
        "unidad": "mensajes",
        "descripcion": "Mensajes que caben en una solicitud mientras no la acepten",
    },
    {
        "clave": "solicitudes_grupo_por_dia",
        "valor": 20,
        "unidad": "solicitudes",
        "descripcion": "Grupos a los que una persona pide entrar en un día",
    },
    {
        "clave": "grupo_espera_dias",
        "valor": 30,
        "unidad": "días",
        "descripcion": "Días para volver a pedir entrar a un grupo que no aceptó",
    },
    {
        "clave": "grupo_enlace_dias",
        "valor": 7,
        "unidad": "días",
        "descripcion": "Días que sirve el enlace de invitación de un grupo, si quien lo crea no elige otros",
    },
    {"clave": "reportes_por_dia", "valor": 20, "unidad": "reportes", "descripcion": "Reportes por día por persona"},
    {
        "clave": "reporte_evidencias_maximo",
        "valor": 3,
        "unidad": "capturas",
        "descripcion": "Capturas por reporte (C29)",
    },
    {
        "clave": "reporte_contexto_mensajes",
        "valor": 10,
        "unidad": "mensajes",
        "descripcion": "Mensajes anteriores que se copian con un reporte",
    },
    {"clave": "reporte_horas_riesgo_alto", "valor": 24, "unidad": "horas", "descripcion": "Plazo de A14, riesgo alto"},
    {
        "clave": "reporte_horas_riesgo_medio",
        "valor": 48,
        "unidad": "horas",
        "descripcion": "Plazo de A14, riesgo medio",
    },
    {"clave": "reporte_horas_riesgo_bajo", "valor": 72, "unidad": "horas", "descripcion": "Plazo de A14, riesgo bajo"},
    {
        "clave": "reportantes_para_riesgo_alto",
        "valor": 3,
        "unidad": "personas",
        "descripcion": "Personas distintas que suben un caso a riesgo alto",
    },
    {
        "clave": "suspension_dias_opciones",
        "valor": [7, 30, 90],
        "unidad": "días",
        "descripcion": "Duraciones de una suspensión (A14)",
    },
    {
        "clave": "expulsion_preventiva_horas",
        "valor": 72,
        "unidad": "horas",
        "descripcion": "Tope de la suspensión preventiva mientras falta la segunda aprobación de una expulsión",
    },
    {
        "clave": "novedades_por_dia",
        "valor": 10,
        "unidad": "novedades",
        "descripcion": "Novedades que un rifador publica por día en el canal de una rifa",
    },
    {
        "clave": "apelacion_dias_para_apelar",
        "valor": 15,
        "unidad": "días",
        "descripcion": "Plazo para apelar una sanción",
    },
    {
        "clave": "apelacion_horas_respuesta",
        "valor": 72,
        "unidad": "horas",
        "descripcion": "Plazo para responder una apelación (A15)",
    },
    {
        "clave": "advertencia_dias_historial",
        "valor": 180,
        "unidad": "días",
        "descripcion": "Una advertencia cuenta como antecedente",
    },
]
for _p in PARAMETROS:
    _p.setdefault("fuente", "supuesto")
    _p.setdefault("referencia", _REF)


def parametro(db: Session, clave: str) -> Any:
    defecto = next(p["valor"] for p in PARAMETROS if p["clave"] == clave)
    return catalogo.parametro(db, clave, defecto)


# ---- Textos fijos (rifa/COMUN.md y comp/f3.md) -----------------------------------------------------------------
AVISO_SEGURIDAD = (
    "Por tu seguridad, aquí no se comparten teléfonos ni enlaces de pago. Los boletos se compran solo en Clover."
)
REGLAS_GRUPO = "Reglas del grupo: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago."
AVISO_CANAL = "Canal de solo lectura."
AVISO_SOLICITUD_ENVIADA = "Le llegó como solicitud. Podrás seguir escribiendo cuando la acepte."
AVISO_SOLICITUD_RECIBIDA = "No sabe que lo leíste hasta que aceptes."

AVISOS_FILTRO: dict[str, str] = {
    "telefono": (
        "Ocultamos un número de teléfono. En Clover los pagos y los datos de contacto no se comparten por chat."
    ),
    "correo": "Ocultamos un correo. En Clover los pagos y los datos de contacto no se comparten por chat.",
    "enlace_pago": "Ocultamos un enlace de pago. Los boletos solo se pagan dentro de Clover.",
    "dato_pago": "Ocultamos un dato de pago. Los boletos solo se pagan dentro de Clover.",
    "contacto": (
        "Ocultamos un enlace de contacto. Las conversaciones se quedan en Clover para que todo quede protegido."
    ),
}
AVISOS_REMITENTE: dict[str, str] = {
    "telefono": "No enviamos el teléfono. En Clover no se comparten datos de contacto ni de pago por el chat.",
    "correo": "No enviamos el correo. En Clover no se comparten datos de contacto ni de pago por el chat.",
    "enlace_pago": "No enviamos el enlace de pago. Los boletos solo se pagan dentro de Clover.",
    "dato_pago": "No enviamos el dato de pago. Los boletos solo se pagan dentro de Clover.",
    "contacto": "No enviamos el enlace de contacto. Las conversaciones se quedan en Clover.",
}
AVISOS_REVISION: dict[str, str] = {
    "telefono": "Parece un número de teléfono. Lo ocultaremos al enviar.",
    "correo": "Parece un correo. Lo ocultaremos al enviar.",
    "enlace_pago": (
        "Tu mensaje tiene un enlace de pago. Si lo envías, lo ocultamos. Los boletos solo se pagan dentro de Clover."
    ),
    "dato_pago": (
        "Tu mensaje tiene un dato de pago. Si lo envías, lo ocultamos. Los boletos solo se pagan dentro de Clover."
    ),
    "contacto": "Tu mensaje tiene un enlace de contacto. Si lo envías, lo ocultamos.",
}
ETIQUETA_AUTOMATICA = "Respuesta automática · Inteligencia artificial"
TEXTO_OCULTO_MODERACION = "Mensaje oculto por moderación."
