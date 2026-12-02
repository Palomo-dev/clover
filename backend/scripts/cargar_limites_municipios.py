r"""Carga los límites municipales oficiales (Marco Geoestadístico Nacional del DANE) para ubicar compras con precisión.

Uso (desde backend/, con la base donde va):
    .venv\Scripts\python -m scripts.cargar_limites_municipios MGN_MPIO_POLITICO.geojson --fuente "DANE MGN 2024"

El archivo es un GeoJSON (FeatureCollection) en coordenadas geográficas (WGS84 / EPSG:4326) con un polígono por
municipio; el código DIVIPOLA de 5 dígitos va en la propiedad `--campo` (en el MGN: `MPIO_CDPMP`). Descárgalo SOLO del
geoportal del DANE (ver app/modulos/jugadores/datos/FUENTE.md). Reemplaza los límites que ya hubiera. Con límites
cargados, `GET /municipios/ubicacion` usa `metodo = "limite_oficial"` y puede decir si un punto está fuera de Colombia.
"""

import argparse
import json
import sys
from decimal import Decimal
from pathlib import Path

from sqlalchemy import delete

from app import modelos  # noqa: F401
from app.core.db import nueva_sesion
from app.modulos.jugadores.modelos import LimiteMunicipio, Municipio


def _puntos(geometria: dict) -> list[list[float]]:
    poligonos = geometria["coordinates"] if geometria["type"] == "MultiPolygon" else [geometria["coordinates"]]
    return [p for poligono in poligonos for anillo in poligono for p in anillo]


def main() -> None:
    parser = argparse.ArgumentParser(description="Carga límites municipales (GeoJSON del MGN del DANE).")
    parser.add_argument("archivo", type=Path)
    parser.add_argument("--campo", default="MPIO_CDPMP", help="Propiedad con el código DIVIPOLA de 5 dígitos")
    parser.add_argument("--fuente", required=True, help="Qué versión del MGN es (queda guardado con cada límite)")
    args = parser.parse_args()
    datos = json.loads(args.archivo.read_text(encoding="utf-8"))
    with nueva_sesion() as db:
        conocidos = {c for (c,) in db.query(Municipio.codigo)}
        filas, desconocidos = [], []
        for f in datos.get("features", []):
            codigo = str(f["properties"].get(args.campo, "")).zfill(5)
            geometria = f.get("geometry") or {}
            if geometria.get("type") not in ("Polygon", "MultiPolygon"):
                continue
            if codigo not in conocidos:
                desconocidos.append(codigo)
                continue
            puntos = _puntos(geometria)
            lons, lats = [p[0] for p in puntos], [p[1] for p in puntos]
            if not (-90 <= min(lats) <= max(lats) <= 90 and -180 <= min(lons) <= max(lons) <= 180):
                print("El archivo no está en grados (WGS84). Conviértelo a EPSG:4326 antes de cargarlo.")
                sys.exit(1)
            filas.append(
                LimiteMunicipio(
                    codigo=codigo,
                    geometria=geometria,
                    lat_min=Decimal(str(min(lats))),
                    lat_max=Decimal(str(max(lats))),
                    lon_min=Decimal(str(min(lons))),
                    lon_max=Decimal(str(max(lons))),
                    fuente=args.fuente[:200],
                )
            )
        db.execute(delete(LimiteMunicipio))
        db.add_all(filas)
        db.commit()
    print(
        f"Límites cargados: {len(filas)} de {len(conocidos)} municipios. Códigos que no están en DIVIPOLA: "
        f"{len(desconocidos)}{' (' + ', '.join(desconocidos[:10]) + '…)' if desconocidos else ''}."
    )


if __name__ == "__main__":
    main()
