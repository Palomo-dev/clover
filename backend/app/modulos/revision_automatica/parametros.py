"""Interruptor y mínimos de cada área. Se cambian en Configuración con dos personas; apagar es inmediato."""

import hashlib
import json
from typing import Any

from sqlalchemy.orm import Session

from app.modulos.catalogo import servicio as catalogo
from app.modulos.revision_automatica.modelos import Area, Modo

VERSION = "2026.12"  # cambia cuando cambian las reglas del código; los mínimos entran en la huella
_REF = "Diagrama aprobado del servidor (24/12/2026), «Revisión automática»; se cambia en el panel con dos personas."


def clave_modo(area: str) -> str:
    return f"rev_{area}_modo"


def _p(clave: str, valor: Any, unidad: str, descripcion: str) -> dict[str, Any]:
    return {
        "clave": clave,
        "valor": valor,
        "unidad": unidad,
        "fuente": "supuesto",
        "referencia": _REF,
        "descripcion": descripcion,
    }


_NOMBRES = {
    Area.IDENTIDAD: "la identidad de los rifadores",
    Area.PAPELES: "los papeles de cada premio",
    Area.VIDEOS: "los videos",
    Area.RIFAS: "las rifas (siempre las aprueba una persona)",
    Area.FOTOS: "las fotos de grupos y novedades",
}
PARAMETROS: list[dict[str, Any]] = [
    _p(
        clave_modo(a),
        str(Modo.ENCENDIDA),
        "modo",
        f"Revisión automática de {n}: apagada, observacion (revisa en silencio) o encendida.",
    )
    for a, n in _NOMBRES.items()
] + [
    _p("rev_identidad_rostro_pb", 8000, "pb", "Mínimo para dar por hecho que la cara es la del documento."),
    _p("rev_identidad_vida_pb", 8500, "pb", "Mínimo de la prueba de vida."),
    _p("rev_identidad_documento_pb", 8500, "pb", "Mínimo de autenticidad del documento de identidad."),
    _p("rev_identidad_edad_minima", 18, "años", "Con menos edad se frena."),
    _p(
        "rev_identidad_empresas_persona",
        True,
        "sí/no",
        "Una empresa que va a rifar por primera vez siempre la ve una persona.",
    ),
    _p(
        "rev_marcas_conocidas",
        [
            "Yamaha",
            "Honda",
            "Suzuki",
            "AKT",
            "Auteco",
            "Bajaj",
            "Renault",
            "Mazda",
            "Toyota",
            "Chevrolet",
            "Apple",
            "Samsung",
            "Xiaomi",
            "Sony",
            "Éxito",
            "Alkosto",
            "Falabella",
            "Bancolombia",
            "Davivienda",
            "Nequi",
            "Coljuegos",
            "Baloto",
        ],
        "marcas",
        "Un nombre parecido a uno de estos siempre lo ve una persona.",
    ),
    _p("rev_papeles_legible_pb", 8500, "pb", "Mínimo para dar por leído un papel."),
    _p("rev_papeles_autentico_pb", 8500, "pb", "Mínimo de autenticidad de un papel."),
    _p("rev_rifas_premios_persona", 50_000_000, "COP", "Con premios por más de esto, siempre la ve una persona."),
    _p("rev_videos_premio_pb", 9000, "pb", "Mínimo para dar por hecho que el premio del video es el de la rifa."),
    _p("rev_videos_voz_pb", 8500, "pb", "Mínimo para dar por entendido lo que dice."),
    _p("rev_videos_promesas_pb", 9500, "pb", "Mínimo para dar por hecho que no promete ganar ni finge escasez."),
    _p("rev_videos_adultos_pb", 9800, "pb", "Mínimo para dar por hecho que solo salen adultos."),
    _p(
        "rev_videos_violencia_pb",
        9900,
        "pb",
        "Mínimo de «sin violencia, sexo ni odio». Con menos la ve una persona; con 50 % o menos se frena.",
    ),
    _p("rev_videos_reportes", 2, "reportes", "Con estos reportes o más, el video lo ve una persona."),
    _p("rev_fotos_adultos_pb", 9800, "pb", "Mínimo para dar por hecho que en la foto solo salen adultos."),
    _p(
        "rev_fotos_violencia_pb",
        9900,
        "pb",
        "Mínimo de «sin violencia, sexo ni odio». Con menos la ve una persona; con 50 % o menos se frena.",
    ),
    _p("rev_muestra_pb", 500, "pb", "De lo que pasa solo, qué parte vuelve a mirar una persona, al azar."),
    _p("rev_muestra_hora", "06:00", "hora", "Desde esta hora se elige la muestra del día anterior."),
    _p("rev_muestra_errores", 3, "errores", "Con estos errores confirmados en un día, el área se apaga sola."),
    _p("rev_reintento_minutos", 1, "minutos", "Si el análisis no responde, cada cuánto se vuelve a intentar."),
]
_DEFECTO = {p["clave"]: p["valor"] for p in PARAMETROS}


def leer(db: Session, clave: str) -> Any:
    return catalogo.parametro(db, clave, _DEFECTO[clave])


def modo(db: Session, area: str) -> Modo:
    """Un valor que el código no conoce cuenta como apagada: ante la duda, lo ve una persona."""
    try:
        return Modo(leer(db, clave_modo(area)))
    except ValueError:
        return Modo.APAGADA


def minimos(db: Session, area: str) -> dict[str, Any]:
    propios = [c for c in _DEFECTO if c.startswith(f"rev_{area}_") and c != clave_modo(area)]
    if area == Area.IDENTIDAD:
        propios.append("rev_marcas_conocidas")
    return {c: leer(db, c) for c in propios}


def version(valores: dict[str, Any]) -> str:
    """«2026.12-3f9a1c20»: las reglas del código más la huella de los mínimos con que se revisó."""
    crudo = json.dumps(valores, sort_keys=True, ensure_ascii=False).encode()
    return f"{VERSION}-{hashlib.sha256(crudo).hexdigest()[:8]}"
