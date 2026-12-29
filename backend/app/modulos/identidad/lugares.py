"""Fechas y lugares como los imprime la cédula: «14-FEB-1985 BOGOTA D.C», «CARTAGENA (BOLÍVAR)»."""

import difflib
import re
from dataclasses import dataclass
from datetime import date
from functools import lru_cache

from app.modulos.identidad.texto import llano
from app.modulos.jugadores import municipios

MESES = {
    "ENE": 1, "FEB": 2, "MAR": 3, "ABR": 4, "MAY": 5, "JUN": 6,
    "JUL": 7, "AGO": 8, "SEP": 9, "OCT": 10, "NOV": 11, "DIC": 12,
}  # fmt: skip
_FECHA = re.compile(
    r"(?<!\d)([0-3OQDIL]?[0-9OQDIL])[\s.\-–/]*([A-Z0-9]{3})[A-Z]{0,7}[\s.\-–/]*([12][0-9OQDIL]{3})(?!\d)"
)
_CIFRAS = str.maketrans("OQDIL", "00011")
_LETRAS = str.maketrans("0158", "OISB")
# Como los llama la cédula y como los llama el DANE.
_DEPARTAMENTOS = {
    "VALLE": "VALLEDELCAUCA",
    "NORTESANTANDER": "NORTEDESANTANDER",
    "NTESANTANDER": "NORTEDESANTANDER",
    "GUAJIRA": "LAGUAJIRA",
    "SANANDRES": "ARCHIPIELAGODESANANDRESPROVIDENCIAYSANTACATALINA",
    "CUNDINAMARCADC": "CUNDINAMARCA",
}
_MUNICIPIOS = {
    "BOGOTA": "11001",
    "BOGOTADC": "11001",
    "SANTAFEDEBOGOTA": "11001",
    "SANTAFEDEBOGOTADC": "11001",
    "CARTAGENA": "13001",
    "CUCUTA": "54001",
    "CALI": "76001",
    "SANTIAGODECALI": "76001",
    "BUGA": "76111",
    "TUMACO": "52835",
    "MOMPOS": "13468",
    "SANANDRES": "88001",
    "SANTAMARTA": "47001",
}
PAISES = {
    llano(p): p
    for p in (
        "VENEZUELA", "ECUADOR", "PERÚ", "PANAMÁ", "BRASIL", "CHILE", "ARGENTINA", "MÉXICO", "CUBA", "ESPAÑA", "ITALIA",
        "FRANCIA", "ALEMANIA", "ESTADOS UNIDOS", "CANADÁ", "COSTA RICA", "BOLIVIA", "URUGUAY", "PARAGUAY", "HONDURAS",
        "GUATEMALA", "EL SALVADOR", "NICARAGUA", "REPÚBLICA DOMINICANA", "REINO UNIDO", "PORTUGAL", "SUIZA", "CHINA",
        "LÍBANO", "ISRAEL", "RUSIA", "PUERTO RICO",
    )
}  # fmt: skip
PAIS_POR_CODIGO = {
    "VEN": "VENEZUELA", "ECU": "ECUADOR", "PER": "PERÚ", "PAN": "PANAMÁ", "BRA": "BRASIL", "CHL": "CHILE",
    "ARG": "ARGENTINA", "MEX": "MÉXICO", "CUB": "CUBA", "ESP": "ESPAÑA", "ITA": "ITALIA", "FRA": "FRANCIA",
    "USA": "ESTADOS UNIDOS", "CAN": "CANADÁ", "BOL": "BOLIVIA", "URY": "URUGUAY", "PRY": "PARAGUAY", "CHN": "CHINA",
    "GBR": "REINO UNIDO", "PRT": "PORTUGAL", "CHE": "SUIZA", "DOM": "REPÚBLICA DOMINICANA", "HND": "HONDURAS",
}  # fmt: skip


def fecha(texto: str) -> tuple[date, tuple[int, int]] | None:
    """La primera fecha y dónde está en el texto."""
    for m in _FECHA.finditer(texto.upper()):
        crudo = m[2].translate(_LETRAS)
        mes = MESES.get(crudo) or next(
            (MESES[c] for c in difflib.get_close_matches(crudo, MESES, n=1, cutoff=0.66)), None
        )
        if mes is None:
            continue
        try:
            return date(int(m[3].translate(_CIFRAS)), mes, int(m[1].translate(_CIFRAS))), m.span()
        except ValueError:
            continue
    return None


@dataclass(frozen=True)
class Lugar:
    municipio: str | None  # código DANE
    pais: str | None  # si fue fuera de Colombia
    exacto: bool


@lru_cache(maxsize=1)
def _catalogo() -> dict[str, list[tuple[str, str]]]:
    """nombre → [(departamento, código)]"""
    salida: dict[str, list[tuple[str, str]]] = {}
    for f in municipios.filas_oficiales():
        salida.setdefault(llano(f["nombre"]), []).append((llano(f["departamento"]), f["codigo"]))
    return salida


def lugar(texto: str) -> Lugar | None:
    """El municipio o el país. None si no se reconoce, o si hay varios con ese nombre y no dice el departamento."""
    texto = re.sub(r"\s+", " ", texto.upper()).strip(" .,-")
    m = re.match(r"^(.*?)\s*[(\[{](.*?)[)\]}]?$", texto)
    nombre, depto = (llano(m[1]), llano(m[2])) if m else (llano(texto), "")
    if len(nombre) < 3:
        return None
    if depto in PAISES or nombre in PAISES:
        return Lugar(None, PAISES.get(depto) or PAISES[nombre], True)
    depto = _DEPARTAMENTOS.get(depto, depto)
    if nombre in _MUNICIPIOS and (not depto or nombre.startswith(("BOGOTA", "SANTAFE")) or nombre not in _catalogo()):
        return Lugar(_MUNICIPIOS[nombre], None, True)
    catalogo = _catalogo()
    exacto = nombre in catalogo
    if not exacto:
        cerca = difflib.get_close_matches(nombre, catalogo, n=1, cutoff=0.86)
        if not cerca:
            return None
        nombre = cerca[0]
    opciones = catalogo[nombre]
    if depto:
        deptos = difflib.get_close_matches(depto, [d for d, _ in opciones], n=1, cutoff=0.75)
        opciones = [o for o in opciones if deptos and o[0] == deptos[0]]
    if len(opciones) != 1:
        return None
    return Lugar(opciones[0][1], None, exacto)
