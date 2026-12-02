"""Listas de motivos nuevas del módulo (se siembran con el catálogo; ver `Modulo.motivos`)."""

from typing import Any


def _lista(lista: str, filas: list[tuple[str, str]], minimo: int) -> list[dict[str, Any]]:
    return [
        {
            "lista": lista,
            "codigo": c,
            "texto": t,
            "minimo_detalle": minimo,
            "detalle_opcional": False,
            "orden": i,
            "activo": True,
        }
        for i, (c, t) in enumerate(filas)
    ]


# A13 · «Rechazar» y «¿Aprobar aunque un chequeo no cumple?» usan listas que YA son del núcleo
# (`rechazo_video` y `aprobar_con_falla`, sembradas desde catalogo/motivos_base.py): no se redefinen aquí.
LISTA_RECHAZO = "rechazo_video"
LISTA_APROBAR_CON_FALLA = "aprobar_con_falla"
RETIRO_VIDEO = [
    ("reportes_compradores", "Reportes de los compradores"),
    ("incumple_reglas", "Incumple las reglas de contenido"),
    ("rifa_suspendida", "La rifa o el rifador está en revisión"),
    ("otro", "Otro"),
]
OCULTAR_PREGUNTA = [
    ("ofensiva", "Insultos u ofensas"),
    ("no_relacionada", "No tiene que ver con la rifa"),
    ("contacto_pago", "Datos de contacto o de pago"),
    ("venta_spam", "Ventas o mensajes repetidos"),
    ("otro", "Otro"),
]

MOTIVOS: list[dict[str, Any]] = [
    *_lista("retiro_video", RETIRO_VIDEO, 20),
    *_lista("ocultar_pregunta", OCULTAR_PREGUNTA, 10),
]
