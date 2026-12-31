"""Municipios DIVIPOLA (DANE): búsqueda por nombre y ubicación por latitud y longitud, sin servicios externos.

Ubicar un punto:
1. Si hay límites oficiales cargados (MGN del DANE, tabla `municipios_limites`): punto dentro del polígono →
   `metodo = "limite_oficial"`, `en_colombia = true`; fuera de todos → `en_colombia = false`.
2. Si no hay límites: la **cabecera municipal más cercana** (coordenadas del DIVIPOLA) → `metodo =
   "cabecera_mas_cercana"`. Es una aproximación: cerca de un límite puede dar el municipio vecino y no puede asegurar
   que el punto esté en Colombia (`en_colombia = null`), salvo fuera del recuadro del país (`false`).
"""

import csv
import math
import re
import unicodedata
from dataclasses import dataclass
from decimal import Decimal
from functools import lru_cache
from pathlib import Path
from typing import Any

from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from app.core.errores import NoEncontrado
from app.modulos.jugadores.modelos import LimiteMunicipio, Municipio

ARCHIVO = Path(__file__).resolve().parent / "datos" / "divipola_municipios.csv"
FUENTE = "DANE · DIVIPOLA - Códigos municipios (datos.gov.co, gdxc-w37w), actualizado el 24/01/2025"
# Recuadro de Colombia continental e insular (incluye San Andrés y Providencia). Fuera de él, seguro que no es Colombia.
RECUADRO_COLOMBIA = (-4.3, 13.6, -82.0, -66.8)  # lat_min, lat_max, lon_min, lon_max
RADIO_TIERRA_KM = 6371.0


def normalizar(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode("ascii")
    return " ".join(sin_tildes.lower().replace(",", " ").replace(".", " ").split())


_EN_MINUSCULA = {"de", "del", "la", "las", "los", "el", "y"}


def nombre_propio(texto: str) -> str:
    """El nombre oficial viene en mayúsculas: «NORTE DE SANTANDER» → «Norte de Santander»."""
    palabras = []
    for i, p in enumerate((texto or "").split()):
        if "." in p:  # «D.C.»
            palabras.append(p.replace(".", ". ").strip())
        elif i and p.lower() in _EN_MINUSCULA:
            palabras.append(p.lower())
        else:
            palabras.append(p[:1].upper() + p[1:].lower())
    return " ".join(palabras)


def filas_oficiales() -> list[dict[str, Any]]:
    with ARCHIVO.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def sembrar(db: Session) -> int:
    """Inserta los municipios que falten (no cambia ni borra). No hace commit."""
    n = 0
    for f in filas_oficiales():
        r = db.execute(
            text(
                "INSERT INTO municipios (codigo, nombre, departamento_codigo, departamento, tipo, latitud, longitud, "
                "nombre_busqueda) VALUES (:codigo, :nombre, :departamento_codigo, :departamento, :tipo, :latitud, "
                ":longitud, :busqueda) ON CONFLICT DO NOTHING"
            ),
            {**f, "busqueda": normalizar(f"{f['nombre']} {f['departamento']}")},
        )
        n += r.rowcount or 0
    return n


def a_salida(m: Municipio) -> dict[str, Any]:
    return {
        "codigo": m.codigo,
        "nombre": m.nombre,
        "departamento_codigo": m.departamento_codigo,
        "departamento": m.departamento,
        "tipo": m.tipo,
        "latitud": float(m.latitud),
        "longitud": float(m.longitud),
    }


def obtener(db: Session, codigo: str) -> Municipio:
    m = db.get(Municipio, (codigo or "").strip())
    if m is None:
        raise NoEncontrado("No encontramos ese municipio (código DANE de 5 dígitos).", "MUNICIPIO_NO_ENCONTRADO")
    return m


def existe(db: Session, codigo: str | None) -> bool:
    return bool(codigo) and db.get(Municipio, codigo) is not None


def _es_capital(codigo: str) -> bool:
    """El DANE numera 001 la capital del departamento. La de Cundinamarca es Bogotá, que va aparte."""
    return codigo.endswith("001") and codigo != "25001"


def _cercania(m: Municipio, palabras: list[str]) -> tuple[int, bool, str, str]:
    """Para ordenar: palabra completa del nombre, después la que empieza así, después la que la contiene; lo que solo
    coincide por el departamento o el código va al final. Entre iguales, las capitales."""
    nombre = normalizar(m.nombre)
    suyas = nombre.split()
    puntos = 0
    for p in palabras:
        if p in suyas:
            continue
        puntos += 1 if any(s.startswith(p) for s in suyas) else 2 if p in nombre else 3
    return puntos, not _es_capital(m.codigo), m.departamento_codigo, m.nombre


def buscar(
    db: Session, q: str | None, departamento: str | None, desde: int, cuantos: int
) -> tuple[list[Municipio], int]:
    consulta = select(Municipio)
    if departamento:
        consulta = consulta.where(Municipio.departamento_codigo == departamento.strip())
    palabras = normalizar(q or "").split()
    for palabra in palabras:
        consulta = consulta.where(
            or_(Municipio.nombre_busqueda.like(f"%{palabra}%"), Municipio.codigo.like(f"{palabra}%"))
        )
    if palabras:  # son 1.122 en todo el país: se ordenan aquí, sin repetir en SQL cómo se parte un nombre
        halladas = sorted(db.scalars(consulta), key=lambda m: _cercania(m, palabras))
        return halladas[desde : desde + cuantos], len(halladas)
    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    filas = db.scalars(consulta.order_by(Municipio.departamento_codigo, Municipio.nombre).offset(desde).limit(cuantos))
    return list(filas), total


# Cómo se les dice a las ciudades cuyo nombre oficial es más largo.
_NOMBRE_CORRIENTE = {
    "bogota": "Bogotá",
    "bogota d c": "Bogotá",
    "cali": "Cali",
    "santiago de cali": "Cali",
    "cartagena": "Cartagena",
    "cartagena de indias": "Cartagena",
    "cucuta": "Cúcuta",
    "san jose de cucuta": "Cúcuta",
}


def ciudad_en(db: Session, direccion: str | None) -> str | None:
    """El municipio de una dirección escrita a mano («Calle 10 # 5-20, Cali» → «Cali»), para mostrarlo en público.

    Mira las partes entre comas de atrás para adelante y solo acepta una que sea, completa, el nombre de un municipio
    del DANE («…, Montería, Córdoba»: el departamento se salta). Si no está segura responde None: nunca devuelve un
    pedazo de la dirección."""
    partes = [normalizar(p) for p in re.split(r"[,\n;]", direccion or "") if p.strip()]
    if not partes:
        return None
    deptos = {normalizar(d) for d in db.scalars(select(Municipio.departamento).distinct())}
    for parte in reversed(partes):
        if parte in _NOMBRE_CORRIENTE:
            return _NOMBRE_CORRIENTE[parte]
        if not parte or parte in deptos:
            continue
        for m in db.scalars(select(Municipio).where(Municipio.nombre_busqueda.like(f"{parte}%"))):
            if normalizar(m.nombre) == parte:
                return nombre_propio(m.nombre)
    return None


def departamentos(db: Session) -> list[dict[str, Any]]:
    filas = db.execute(
        select(Municipio.departamento_codigo, Municipio.departamento, func.count())
        .group_by(Municipio.departamento_codigo, Municipio.departamento)
        .order_by(Municipio.departamento_codigo)
    )
    return [{"codigo": c, "nombre": n, "municipios": k} for c, n, k in filas]


# ---- Ubicación de un punto -----------------------------------------------------------------------------------


@dataclass(frozen=True)
class Ubicado:
    municipio: Municipio | None
    metodo: str  # limite_oficial | cabecera_mas_cercana | fuera_de_cobertura
    en_colombia: bool | None
    distancia_km: float | None  # a la cabecera (solo en el método aproximado)


def _distancia_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * RADIO_TIERRA_KM * math.asin(math.sqrt(a))


def _en_anillo(lon: float, lat: float, anillo: list[list[float]]) -> bool:
    dentro = False
    j = len(anillo) - 1
    for i in range(len(anillo)):
        xi, yi = anillo[i][0], anillo[i][1]
        xj, yj = anillo[j][0], anillo[j][1]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-15) + xi:
            dentro = not dentro
        j = i
    return dentro


def punto_en_geometria(lon: float, lat: float, geometria: dict[str, Any]) -> bool:
    poligonos = geometria["coordinates"] if geometria["type"] == "MultiPolygon" else [geometria["coordinates"]]
    for poligono in poligonos:
        if poligono and _en_anillo(lon, lat, poligono[0]) and not any(_en_anillo(lon, lat, h) for h in poligono[1:]):
            return True
    return False


@lru_cache(maxsize=1)
def _cabeceras() -> tuple[tuple[str, float, float], ...]:
    return tuple((f["codigo"], float(f["latitud"]), float(f["longitud"])) for f in filas_oficiales())


def ubicar(db: Session, latitud: float, longitud: float, distancia_maxima_km: float) -> Ubicado:
    lat_min, lat_max, lon_min, lon_max = RECUADRO_COLOMBIA
    en_recuadro = lat_min <= latitud <= lat_max and lon_min <= longitud <= lon_max
    hay_limites = db.scalar(select(func.count()).select_from(LimiteMunicipio)) or 0
    if hay_limites:
        lat_d, lon_d = Decimal(str(latitud)), Decimal(str(longitud))
        candidatos = db.scalars(
            select(LimiteMunicipio).where(
                LimiteMunicipio.lat_min <= lat_d,
                LimiteMunicipio.lat_max >= lat_d,
                LimiteMunicipio.lon_min <= lon_d,
                LimiteMunicipio.lon_max >= lon_d,
            )
        )
        for lim in candidatos:
            if punto_en_geometria(longitud, latitud, lim.geometria):
                return Ubicado(db.get(Municipio, lim.codigo), "limite_oficial", True, None)
        return Ubicado(None, "fuera_de_cobertura", False, None)
    if not en_recuadro:
        return Ubicado(None, "fuera_de_cobertura", False, None)
    codigo, distancia = min(
        ((c, _distancia_km(latitud, longitud, la, lo)) for c, la, lo in _cabeceras()), key=lambda x: x[1]
    )
    if distancia > distancia_maxima_km:
        return Ubicado(None, "fuera_de_cobertura", None, round(distancia, 1))
    return Ubicado(db.get(Municipio, codigo), "cabecera_mas_cercana", None, round(distancia, 1))
