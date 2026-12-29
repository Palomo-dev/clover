"""¿Son la misma dirección? «Calle 10 # 5-20, Apto 301» y «CL 10 No. 5 – 20 apartamento 301» sí.

Compara lo que cada persona escribió, sin buscarla en un mapa. Ante la duda dice que no: una dirección sin dos números
(«Vereda La Palma») la comparte mucha gente y no prueba nada.
"""

import re

from app.modulos.jugadores.municipios import normalizar

_IGUALES = {
    "cl": "calle cll cle clle",
    "kr": "carrera cra cr kra krr carr",
    "av": "avenida avda ave",
    "dg": "diagonal diag",
    "tv": "transversal transv trans tr trv",
    "ap": "apartamento apto apt",
    "to": "torre",
    "in": "interior int",
    "cs": "casa",
    "bl": "bloque blq",
    "mz": "manzana",
    "lt": "lote",
    "ed": "edificio edif",
    "ur": "urbanizacion urb",
    "cj": "conjunto conj",
    "br": "barrio",
}
_CORTA = {larga: corta for corta, largas in _IGUALES.items() for larga in largas.split()}
_SOBRAN = {"no", "nro", "num", "numero", "de", "del", "la", "el", "con"}  # «n» sola no: «Av 6N» es otra calle


def comparable(direccion: str | None, *lugares: str | None) -> str | None:
    """La dirección en su forma más simple, o None si no alcanza para comparar. `lugares`: el municipio y el
    departamento, que algunas personas escriben al final."""
    texto = normalizar(re.sub(r"(?i)\bn\s*[°º]", "#", direccion or ""))
    finales = {normalizar(x or "") for x in lugares} | {"colombia"}
    finales |= {x.removesuffix(" d c") for x in finales}  # «Bogotá, D.C.» y «Bogotá»
    while final := next((x for x in finales if x and texto.endswith(f" {x}")), None):
        texto = texto[: -len(final)].rstrip()
    partes = [_CORTA.get(p, p) for p in re.findall(r"[a-z]+|\d+", texto) if p not in _SOBRAN]
    partes = [str(int(p)) if p.isdigit() else p for p in partes]
    return " ".join(partes) if sum(p.isdigit() for p in partes) >= 2 else None
