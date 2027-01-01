"""A qué pantalla lleva cada aviso.

`enlace("boleto", boleto=…)` → `{"pantalla": "boleto", "ruta": "/boletos/…", "datos": {"boleto": "…"}}`. Las webs usan
`ruta` tal como llega; las apps del celular deciden su pantalla con `pantalla` y `datos`.
"""

from typing import Any
from urllib.parse import quote

RUTAS: dict[str, str] = {
    # Quien compra
    "boletos": "/boletos",
    "boleto": "/boletos/{boleto}",
    "resultado": "/boletos/{boleto}/resultado",
    "premio": "/boletos/{boleto}/premio",
    "premio_entrega": "/boletos/{boleto}/premio/entrega",
    "rifa": "/rifas/{rifa}",
    "rifa_sorteo": "/rifas/{rifa}/sorteo",
    "en_vivo": "/rifas/{rifa}/en-vivo",
    "rifa_preguntas": "/rifas/{rifa}/preguntas",
    "regalo": "/perfil/regalos/{regalo}",
    "regalo_datos": "/perfil/regalos/{regalo}/datos",
    "compra_pago": "/compra/{reserva}/pago",
    "compra_fallida": "/compra/{reserva}/fallido",
    "conversacion": "/mensajes/{conversacion}",
    "mensajes": "/mensajes",
    "solicitudes": "/mensajes",
    "invitaciones": "/mensajes",
    "grupo_solicitudes": "/mensajes/{conversacion}",
    "persona": "/compradores/{alias}",
    "rifador": "/rifadores/{rifador}",
    "mi_perfil": "/perfil",
    "cuenta": "/perfil/cuenta",
    "reclamo": "/perfil/cuenta/reclamos/{reclamo}",
    "control": "/perfil/control",
    "documento": "/perfil/registro",
    # Quien rifa
    "mi_rifa": "/rifas/{rifa}",
    "mi_rifa_revision": "/rifas/{rifa}/revision",
    "mi_rifa_sorteo": "/rifas/{rifa}/sorteo",
    "mi_en_vivo": "/rifas/{rifa}/en-vivo",
    "mi_rifa_entrega": "/rifas/{rifa}/entrega",
    "mi_rifa_liquidacion": "/rifas/{rifa}/liquidacion",
    "mi_rifa_sello": "/rifas/{rifa}/sello",
    "mi_regalo": "/rifas/{rifa}/regalos/{regalo}",
    "mis_rifas": "/rifas",
    "mis_preguntas": "/preguntas",
    "mi_conversacion": "/mensajes/{conversacion}",
    "mis_videos": "/videos",
    "mi_identidad": "/identidad/estado",
    "mi_banco": "/cuenta/banco",
    "mis_documentos": "/historial?seccion=documentos",
}


# Lo que en las webs de quien rifa vive en otra ruta (los avisos de cuenta y soporte salen en las dos apps).
RUTAS_RIFADORES: dict[str, str] = {"cuenta": "/perfil", "reclamo": "/perfil"}


def enlace(pantalla: str, **datos: Any) -> dict[str, Any]:
    limpios = {k: str(v) for k, v in datos.items() if v is not None}
    ruta = RUTAS[pantalla].format(**{k: quote(v, safe="") for k, v in limpios.items()})
    return {"pantalla": pantalla, "ruta": ruta, "datos": limpios}


def para_app(guardado: dict[str, Any] | None, app: str) -> dict[str, Any] | None:
    if not guardado:
        return guardado
    fuera = {k: v for k, v in guardado.items() if k != "juntos"}  # `juntos` es la cuenta interna de los agrupados
    if app == "rifadores" and fuera["pantalla"] in RUTAS_RIFADORES:
        fuera["ruta"] = RUTAS_RIFADORES[fuera["pantalla"]]
    if app == "rifadores" and fuera["pantalla"] == "conversacion":
        fuera["pantalla"] = "mi_conversacion"
    return fuera
