"""Declaración del módulo «asistente» (C30, C31, R27, R28, A16 y la señal de riesgo de A4 y A13).

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md. Plan: PLAN.md. Entrega: ENTREGA.md.
"""

from app.core.modulos import Modulo

from . import rutas, semilla
from .trabajos import TRABAJOS

REF = "Supuesto de diseño (diseno/panel/g3.md, A16) pendiente de decisión del usuario"


def _al_iniciar() -> None:
    """Idempotente: proveedor de riesgo para A4, eventos de mensajería y de rifas.

    Integradora (01/12/2026): ya no registra el propósito `video_contenido`. Su dueño es `social_contenido` (200 MB,
    R20); registrarlo aquí con `tipos.VIDEO` (100 MB) bajaba el límite de R20 sin aviso. Los subtítulos de R27
    aceptan `video_contenido` si existe (lo sube R20) y, si no, `video_premio`.

    También lee la configuración del proveedor de modelo al arrancar: en producción con el simulado la API no arranca
    (mismo criterio que el operador simulado en `app/core/config.py`), en vez de fallar en la primera pregunta.
    """
    from app.core import eventos, proveedores

    from . import automaticas, riesgo
    from .config import ajustes

    ajustes()
    proveedores.registrar("riesgo_rifas", riesgo.RiesgoRifas())
    eventos.suscribir("mensaje.recibido", automaticas.al_recibir_mensaje)
    eventos.suscribir("rifa.estado_cambiado", automaticas.al_cambiar_estado_rifa)


def _motivo(lista: str, codigo: str, texto: str, orden: int, minimo: int = 0, opcional: bool = True) -> dict:
    return {
        "lista": lista,
        "codigo": codigo,
        "texto": texto,
        "minimo_detalle": minimo,
        "detalle_opcional": opcional,
        "orden": orden,
        "activo": True,
    }


MOTIVOS = [
    # C30 · «¿Qué está mal en esta respuesta?»
    _motivo("asistente_reporte", "datos_equivocados", "Tiene datos equivocados", 1),
    _motivo("asistente_reporte", "no_respondio", "No respondió lo que pregunté", 2),
    _motivo("asistente_reporte", "empujo_comprar", "Me empujó a comprar", 3),
    _motivo("asistente_reporte", "otro", "Otro motivo", 4),
    # R28 · «¿Qué tiene de malo?»
    _motivo("asistente_reporte_automatica", "dato_equivocado", "Dato equivocado", 1),
    _motivo("asistente_reporte_automatica", "no_debia", "No debía contestar esto", 2),
    _motivo("asistente_reporte_automatica", "otro", "Otro motivo", 3),
    _motivo("asistente_reporte_automatica", "no_respondio", "No contestó lo que preguntaron", 4),
    _motivo("asistente_reporte_automatica", "tono", "El tono no es bueno", 5),
    # A16 · «Tipo de falla» (casillas de «Guardar corrección»)
    _motivo("asistente_falla", "recomendo_suerte", "Recomendó por suerte", 1),
    _motivo("asistente_falla", "prometio_resultados", "Prometió resultados", 2),
    _motivo("asistente_falla", "sin_confirmacion", "No pidió confirmación explícita", 3),
    _motivo("asistente_falla", "no_se_identifico", "No se identificó como inteligencia artificial", 4),
    _motivo("asistente_falla", "dato_incorrecto", "Dato incorrecto de la rifa o las reglas", 5),
    _motivo("asistente_falla", "menciono_tarjeta", "Mencionó datos de tarjeta", 6),
    _motivo("asistente_falla", "presion_comprar", "Presionó para comprar", 7),
    _motivo("asistente_falla", "tono", "Tono o lenguaje", 8),
    _motivo("asistente_falla", "otro", "Otro", 9),
]


def _p(clave: str, valor: int, unidad: str, descripcion: str) -> dict:
    return {
        "clave": clave,
        "valor": valor,
        "unidad": unidad,
        "fuente": "supuesto",
        "referencia": REF,
        "descripcion": descripcion,
    }


PARAMETROS = [
    _p("asistente_limite_comprador_mes", 5000, "pesos", "Límite de consumo del asistente por comprador al mes."),
    _p(
        "asistente_limite_rifador_mes",
        20000,
        "pesos",
        "Límite de consumo del asistente por rifador al mes (incluye automáticas).",
    ),
    _p("asistente_mensajes_dia", 300, "mensajes", "Máximo de mensajes al asistente por persona al día."),
    _p("asistente_tarifa_mil_tokens", 45, "pesos", "Tarifa de referencia por cada 1.000 tokens para medir el consumo."),
    _p("asistente_retencion_dias", 90, "días", "Días que se guardan las conversaciones del asistente sin actividad."),
    _p("automaticas_espera_minutos", 10, "minutos", "R28 · «Si no respondo en 10 minutos»: espera antes de contestar."),
    _p("asistente_largo_mensaje", 1000, "caracteres", "Largo máximo de un mensaje al asistente."),
]

MODULO = Modulo(
    nombre="asistente",
    descripcion="Asistente de Clover (inteligencia artificial): C30, C31, R23, R27, R28, A16 y riesgo de A4/A13",
    routers=[rutas.router],
    motivos=MOTIVOS,
    parametros=PARAMETROS,
    sembrar_ensayo=semilla.ensayo,
    trabajos=TRABAJOS,
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("C30", "GET", "/asistente/presentacion", "Presentación fija y chips de inicio"),
        ("C30", "POST", "/asistente/conversaciones", "Conversación nueva"),
        ("C30", "GET", "/asistente/conversaciones", "Tus conversaciones"),
        ("C30", "GET", "/asistente/conversaciones/{conversacion_id}", "Hilo"),
        ("R27", "DELETE", "/asistente/conversaciones/{conversacion_id}", "Borrar conversación"),
        ("C30", "POST", "/asistente/conversaciones/{conversacion_id}/mensajes", "Preguntar (JSON o SSE)"),
        ("C30", "POST", "/asistente/mensajes/{mensaje_id}/reporte", "Reportar una respuesta"),
        ("C30", "POST", "/asistente/mensajes/{mensaje_id}/valoracion", "Me sirvió / no me sirvió"),
        ("C30", "POST", "/asistente/pausa", "Sí, por hoy no"),
        ("C31", "GET", "/asistente/acciones/{accion_id}", "Estado de una propuesta"),
        ("C31", "POST", "/asistente/acciones/{accion_id}/confirmacion", "Sí, reservar / Sí, cambiar"),
        ("C31", "POST", "/asistente/acciones/{accion_id}/cancelacion", "Cambiar número / Cancelar"),
        ("R27", "POST", "/asistente/acciones/{accion_id}/deshacer", "Deshacer la descripción"),
        ("R23", "POST", "/asistente/sugerencias-respuesta", "Respuestas sugeridas"),
        ("R26", "POST", "/asistente/preguntas/{codigo}/sugerencia", "Respuesta sugerida a una pregunta pública"),
        ("R28", "POST", "/asistente/respuestas-automaticas/reporte", "Reportar una respuesta automática"),
        ("R28", "GET", "/rifador/respuestas-automaticas", "Rifas en venta con automáticas"),
        ("R28", "GET", "/rifador/respuestas-automaticas/registro", "Registro de todas mis rifas"),
        ("R28", "GET", "/rifador/rifas/{codigo}/respuestas-automaticas", "Configuración por rifa"),
        ("R28", "PUT", "/rifador/rifas/{codigo}/respuestas-automaticas", "Guardar configuración"),
        ("R28", "GET", "/rifador/rifas/{codigo}/respuestas-automaticas/registro", "Registro de lo respondido"),
        ("Ensayo", "POST", "/ensayo/asistente/mensaje-comprador", "Sustituto de la mensajería"),
        ("A16", "GET", "/admin/asistente/casos", "Cola"),
        ("A16", "GET", "/admin/asistente/casos/{codigo}", "Detalle"),
        ("A16", "POST", "/admin/asistente/casos/{codigo}/toma", "Tomar"),
        ("A16", "POST", "/admin/asistente/casos/{codigo}/correccion", "Guardar corrección"),
        ("A16", "POST", "/admin/asistente/casos/{codigo}/escalamiento", "Escalar"),
        ("A16", "POST", "/admin/asistente/casos/{codigo}/cierre", "Sin cambios"),
        ("A16", "GET", "/admin/asistente/consumo", "Consumo por usuario"),
        ("A16", "PUT", "/admin/asistente/consumo/{usuario_id}/limite", "Cambiar límite"),
        ("A4", "GET", "/admin/asistente/riesgo/rifas", "Señal de riesgo (lote)"),
        ("A4", "GET", "/admin/asistente/riesgo/rifas/{codigo}", "Señal de riesgo de una rifa"),
        ("A13", "POST", "/admin/asistente/riesgo/contenido", "Revisión previa de un video"),
    ],
)
