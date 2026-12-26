"""Parámetros y motivos que `soporte_control` declara en su registro (se siembran solos al migrar y en las pruebas).

Los plazos y los umbrales de las reglas de fraude son supuestos de producto: viven en `parametros` con fuente
«supuesto» y se leen con `catalogo.servicio.parametro(db, clave)`, nunca como constantes.
"""

from typing import Any

from sqlalchemy.orm import Session

from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo import ventas

REF = "Supuesto de soporte_control (docs: backend/app/modulos/soporte_control/PLAN.md). Validar con legal y operación."

P_PLAZO_RECLAMO = "sop_plazo_respuesta_reclamo_dias_habiles"
P_PLAZO_INTERNO = "sop_plazo_interno_caso_dias_habiles"
P_PLAZO_ALERTA = "sop_plazo_alerta_dias_habiles"
P_REGLA_RESERVAS = "sop_regla_reservas_vencidas"
P_REGLA_PAGOS = "sop_regla_pagos_rechazados"
P_REGLA_COMPRA = "sop_regla_compra_masiva"
P_EXPORTACION_MESES = "sop_exportacion_meses_maximo"

PARAMETROS: list[dict[str, Any]] = [
    {
        "clave": P_PLAZO_RECLAMO,
        "valor": 15,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": "Referencia del régimen de peticiones, quejas y reclamos (diseño C16, nota 19). " + REF,
        "descripcion": "Plazo para responder un reclamo o caso de soporte; es la fecha que ve el usuario.",
    },
    {
        "clave": P_PLAZO_INTERNO,
        "valor": 2,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": REF,
        "descripcion": "Plazo interno del equipo para atender un caso en la cola de A9 («Vence»).",
    },
    {
        "clave": P_PLAZO_ALERTA,
        "valor": 2,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": REF,
        "descripcion": "Plazo del equipo para decidir una alerta de fraude o un bloqueo en un chat.",
    },
    {
        "clave": P_REGLA_RESERVAS,
        "valor": {"ventana_horas": 24, "medio": 5, "alto": 10},
        "unidad": "reservas",
        "fuente": "supuesto",
        "referencia": REF,
        "descripcion": "Alerta si una cuenta deja vencer muchas reservas en la ventana (nivel medio y alto).",
    },
    {
        "clave": P_REGLA_PAGOS,
        "valor": {"ventana_horas": 24, "medio": 3, "alto": 5},
        "unidad": "pagos",
        "fuente": "supuesto",
        "referencia": REF,
        "descripcion": "Alerta si los últimos pagos de una cuenta salen rechazados seguidos (nivel medio y alto).",
    },
    {
        "clave": P_REGLA_COMPRA,
        "valor": {"ventana_minutos": 10, "boletos": 100, "compras": 2},
        "unidad": "boletos",
        "fuente": "supuesto",
        "referencia": REF,
        "descripcion": "Alerta de compra masiva: varias compras de una persona (`compras` o más) que suman más de "
        "`boletos` en la ventana. Una sola compra no la abre.",
    },
    {
        "clave": P_EXPORTACION_MESES,
        "valor": 12,
        "unidad": "meses",
        "fuente": "supuesto",
        "referencia": "Diseño A10 y A12: «Máximo 12 meses por exportación». " + REF,
        "descripcion": "Rango máximo de fechas de una exportación de fiscalización o de la bitácora.",
    },
    {
        "clave": ventas.CLAVE,
        "valor": False,
        "unidad": "sí/no",
        "fuente": "supuesto",
        "referencia": "Decisión de producto, 25/12/2026: poder parar las compras ante una falla o una orden.",
        "descripcion": "Si las ventas están suspendidas: nadie reserva ni empieza un pago. Se cambia desde «Suspender "
        "ventas», no como los demás.",
    },
]

# Suspender es urgente: una persona, ya mismo. Reanudar lo aprueba otra.
PERMISOS = {
    "operaciones": ["ventas.suspender"],
    "finanzas": ["ventas.suspender"],
    "cumplimiento": ["ventas.suspender", "ventas.reanudar"],
    "superadministrador": ["ventas.suspender", "ventas.reanudar"],
    "administrador": ["ventas.suspender", "ventas.reanudar"],
}

# Listas propias (prefijo sop_). La opción «otro» de las seis listas del núcleo de A9 y A11 de abajo la agregó la
# integradora en el núcleo (`catalogo/motivos_base.LISTAS_A9_A11_CON_OTRO`, 01/12/2026, pedido 8 de INTEGRAR.md);
# un módulo no toca listas del núcleo (tests/test_modulos_marco.py). «abrir_caso» la tiene desde la migración 0008.
_OTRO = {"codigo": "otro", "texto": "Otro motivo", "minimo_detalle": 20, "detalle_opcional": False, "orden": 99}

LISTAS_NUCLEO_SIN_OTRO = [
    "bloquear_cuenta",
    "cerrar_sin_accion",
    "configuracion",
    "descartar_alerta",
    "levantar_bloqueo_chat",
    "levantar_bloqueo_cuenta",
]


def _m(lista: str, codigo: str, texto: str, orden: int, minimo: int = 10) -> dict[str, Any]:
    return {
        "lista": lista,
        "codigo": codigo,
        "texto": texto,
        "minimo_detalle": minimo,
        "detalle_opcional": False,
        "orden": orden,
    }


MOTIVOS: list[dict[str, Any]] = [
    # Escalar un caso o una alerta a otra área (A9 «Escalar a Finanzas», «Escalar a Cumplimiento»).
    _m("sop_escalar_caso", "requiere_finanzas", "Necesita una decisión de Finanzas (dinero o devolución)", 1),
    _m("sop_escalar_caso", "requiere_cumplimiento", "Necesita revisión de Cumplimiento", 2),
    _m("sop_escalar_caso", "posible_fraude", "Posible fraude: necesita más revisión", 3),
    _m("sop_escalar_caso", "riesgo_legal", "Riesgo legal o de la autoridad", 4),
    {**_OTRO, "lista": "sop_escalar_caso"},
    # Rechazar un cambio de configuración pendiente (A11 «Rechazar cambio»).
    _m("sop_rechazo_configuracion", "sin_soporte", "Falta el soporte del cambio", 1),
    _m("sop_rechazo_configuracion", "contradice_norma", "Contradice una norma o una instrucción de la autoridad", 2),
    _m("sop_rechazo_configuracion", "valor_equivocado", "El valor o la fecha no son los correctos", 3),
    _m("sop_rechazo_configuracion", "no_es_momento", "No es el momento: afecta rifas en curso", 4),
    {**_OTRO, "lista": "sop_rechazo_configuracion"},
    _m("suspender_ventas", "orden_autoridad", "Orden de la autoridad", 1),
    _m("suspender_ventas", "falla_operador", "Falla del sistema del operador", 2),
    _m("suspender_ventas", "falla_pasarela", "Falla de la pasarela de pagos", 3),
    _m("suspender_ventas", "incidente_seguridad", "Incidente de seguridad", 4),
    {**_OTRO, "lista": "suspender_ventas"},
    _m("reanudar_ventas", "falla_resuelta", "La falla se resolvió", 1),
    _m("reanudar_ventas", "autorizacion_autoridad", "La autoridad lo permitió", 2),
    _m("reanudar_ventas", "incidente_cerrado", "El incidente se cerró", 3),
    {**_OTRO, "lista": "reanudar_ventas"},
]


def valor(db: Session, clave: str) -> Any:
    """Valor vigente de un parámetro del módulo (si falta en la base, el de la declaración)."""
    defecto = next(p["valor"] for p in PARAMETROS if p["clave"] == clave)
    return catalogo.parametro(db, clave, defecto)
