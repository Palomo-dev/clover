"""Módulos de extensión ya integrados (los carga siempre la API del 8000 y la suite completa).

SOLO lo edita la integradora, al integrar un módulo. Mientras un módulo se construye, su sesión lo activa con la
variable de entorno `CLOVER_MODULOS=<nombre>` (ver docs/backend-modulos.md).
"""

INTEGRADOS: list[str] = [
    "dinero_entrega",
    "piloto",
    "soporte_control",
    "social_contenido",
    "social_mensajes",
    "asistente",
    "documentos",
    "transparencia",
    "avisos",
    "respaldo",
    "breb",
    "regalos",
    "revision_automatica",
    "juego_responsable",
    "identidad",
    "en_vivo",
]
