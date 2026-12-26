"""El idioma de cada petición y las traducciones del servidor.

    de_peticion(request) -> "es" | "en" | "pt"          # preferencia guardada → Accept-Language → español
    idioma_pedido                                       # dependencia de FastAPI: lo mismo, y pone las cabeceras
    mensaje(texto, idioma, codigo=None) -> (texto, idioma en que quedó)
    nombre(texto, idioma) -> str                        # categorías, días, festivos y países

El idioma no es el país: alguien puede usar la app en inglés y comprar en Colombia. El español es el idioma del código
y el que vale: lo que no tenga traducción sale en español, nunca rompe. Los `codigo` y las claves no se traducen.
"""

import re
from functools import cache
from typing import Any

from starlette.requests import Request

from app.core.traducciones.errores import ARMADOS, ERRORES, FRAGMENTOS, POR_CODIGO, PREFIJOS
from app.core.traducciones.nombres import NOMBRES

ESPANOL = "es"
IDIOMAS: dict[str, str] = {"es": "Español", "en": "English", "pt": "Português"}
_COLUMNA = {"en": 0, "pt": 1}
_DETALLES_CON_TEXTO = ("titulo", "cuerpo", "boton", "texto", "mensaje")
_MENSAJES = ERRORES | ARMADOS
_NUMEROS = re.compile(r"(?:el )?\d+(?:(?:, | y )(?:el )?\d+)*(?: más)?")
_MONTO = re.compile(r"(\$ ?\d+(?:\.\d{3})*)(?!\.?\d| ?COP)")


def negociar(accept_language: str | None) -> str:
    """El primero de los nuestros según el peso `q` de la cabecera. «en-US,en;q=0.9» → «en»."""
    opciones: list[tuple[float, int, str]] = []
    for orden, parte in enumerate((accept_language or "")[:400].split(",")):
        etiqueta, _, resto = parte.strip().partition(";")
        base = etiqueta.strip().lower().split("-")[0]
        try:
            peso = float(resto.strip().removeprefix("q=")) if resto.strip() else 1.0
        except ValueError:
            continue
        if base in IDIOMAS and 0 < peso <= 1:
            opciones.append((-peso, orden, base))
    return min(opciones)[2] if opciones else ESPANOL


def preferir(request: Request, idioma: str | None) -> None:
    """La sesión de la petición tiene un idioma guardado: manda sobre la cabecera."""
    if idioma in IDIOMAS:
        request.state.idioma = idioma


def de_peticion(request: Request) -> str:
    return getattr(request.state, "idioma", None) or negociar(request.headers.get("accept-language"))


def cabeceras(idioma: str) -> dict[str, str]:
    return {"Content-Language": idioma, "Vary": "Accept-Language"}


@cache
def _plantillas() -> list[tuple[re.Pattern[str], tuple[str, str]]]:
    # Primero la que más texto fijo tiene: es la más precisa.
    con_datos = [(k, v) for k, v in _MENSAJES.items() if "{}" in k]
    con_datos.sort(key=lambda kv: -len(kv[0].replace("{}", "")))
    return [(re.compile("(.+?)".join(re.escape(p) for p in k.split("{}")), re.S), v) for k, v in con_datos]


def _dato(valor: str, columna: int) -> str:
    limpio = valor.strip()
    if limpio in FRAGMENTOS:
        return valor.replace(limpio, FRAGMENTOS[limpio][columna])
    if limpio in NOMBRES:
        return valor.replace(limpio, NOMBRES[limpio][columna])
    if _NUMEROS.fullmatch(limpio):  # «el 0427, el 0428 y el 0431», «0427, 0428 y 88 más»
        y, mas = ((" and ", " more"), (" e ", " mais"))[columna]
        return valor.replace("el ", "").replace(" y ", y).replace(" más", mas)
    for prefijo, *otros in PREFIJOS:
        if limpio.startswith(prefijo):
            return valor.replace(prefijo, otros[columna], 1)
    return valor


def _con_moneda(texto: str) -> str:
    """Fuera del español, «$» solo se confunde con dólares: el monto dice su moneda."""
    return _MONTO.sub(r"\1 COP", texto)


def mensaje(texto: str, idioma: str, codigo: str | None = None) -> tuple[str, str]:
    columna = _COLUMNA.get(idioma)
    if columna is None:
        return texto, ESPANOL
    if texto in _MENSAJES:
        return _con_moneda(_MENSAJES[texto][columna]), idioma
    for patron, traducido in _plantillas():
        if hallado := patron.fullmatch(texto):
            datos = [_dato(g, columna) for g in hallado.groups()]
            return _con_moneda(traducido[columna].format(*datos)), idioma
    if codigo in POR_CODIGO:
        return POR_CODIGO[codigo][columna], idioma
    return texto, ESPANOL


def detalles(datos: dict[str, Any], idioma: str) -> dict[str, Any]:
    """Los textos que van en `detalles` (título, cuerpo, botón…); lo demás queda igual."""
    if idioma == ESPANOL:
        return datos
    return {
        k: mensaje(v, idioma)[0] if k in _DETALLES_CON_TEXTO and isinstance(v, str) else v for k, v in datos.items()
    }


def nombre(texto: str, idioma: str) -> str:
    """El nombre de una entrada de catálogo. Dos festivos el mismo día van unidos con « · »."""
    columna = _COLUMNA.get(idioma)
    if columna is None:
        return texto
    return " · ".join(NOMBRES[p][columna] if p in NOMBRES else p for p in texto.split(" · "))


@cache
def _originales() -> dict[str, str]:
    return {t.lower(): es for es, traducidos in NOMBRES.items() for t in traducidos}


def nombre_en_espanol(texto: str) -> str:
    """El nombre en español de uno que llegó traducido («Motorcycles» → «Motos»). Si no lo conoce, el mismo texto."""
    return texto if texto in NOMBRES else _originales().get(texto.strip().lower(), texto)
