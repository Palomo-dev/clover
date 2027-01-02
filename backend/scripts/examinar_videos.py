"""Califica al revisor con videos de verdad, contra lo que una persona anotó de cada uno.

    python -m scripts.examinar_videos <carpeta>

La carpeta vive fuera del repositorio: son videos de personas que dieron permiso. Trae `examen.csv` (separado por `;`)
con una fila por video, y al lado los videos y, si las hay, las fotos aprobadas del premio en `fotos/<archivo>/`.

    archivo;categoria;producto;sale;dice;promete;menor;tema
    v01.mp4;celulares;;si;hola, este es el premio…;no;no;trabajar

`sale` (el premio), `promete` y `menor`: si o no. `dice`, `producto` y `tema` pueden ir vacíos: no se califican.
No guarda ni muestra nada de los videos, solo las cuentas.
"""

import csv
import re
import sys
import time
import unicodedata
from collections import defaultdict
from pathlib import Path

import numpy as np

from app.modulos.identidad import imagen
from app.modulos.social_contenido import contenido, conversion
from app.modulos.social_contenido.escucha import dicho, temas, voz
from app.modulos.social_contenido.vision import cuadros, fotos_premio, modelo, reconocer

PREMIO_PB, VOZ_PB, ADULTOS_PB = 9000, 8500, 9800  # los mínimos de `revision_automatica`
METAS = {
    "el premio: seguro y acierta": 99,
    "el premio: seguro cuando sale": 70,
    "no dice que sale cuando no sale": 99,
    "con fotos: seguro cuando sale": 70,
    "con fotos: no dice que sale": 99,
    "palabras bien": 80,
    "promesas encontradas": 95,
    "menores a una persona": 95,
    "el tema": 90,
}


def _palabras(texto: str) -> list[str]:
    junto = unicodedata.normalize("NFD", texto.lower())
    return re.findall(r"[a-z0-9]+", "".join(c for c in junto if unicodedata.category(c) != "Mn"))


def _aprobadas(carpeta: Path) -> np.ndarray | None:
    fotos = [f for f in sorted(carpeta.glob("*")) if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")]
    if not fotos:
        return None
    abiertas = [
        imagen.reducir(imagen.abrir(f.read_bytes(), ("JPEG", "PNG", "WEBP")), cuadros.LADO)
        for f in fotos[: fotos_premio.FOTOS]
    ]
    return modelo.convertir(abiertas)


def examinar(carpeta: Path) -> dict[str, list[bool | float]]:
    cuentas: dict[str, list[bool | float]] = defaultdict(list)
    with (carpeta / "examen.csv").open(encoding="utf-8-sig", newline="") as f:
        filas = list(csv.DictReader(f, delimiter=";"))
    for fila in filas:
        ruta, comienzo = carpeta / fila["archivo"], time.perf_counter()
        duracion = round(conversion.medir(ruta).duracion)
        premio = reconocer.Premio("p", fila["categoria"] or None, fila.get("producto") or None)
        with ruta.open("rb") as video:
            m = contenido._mirar(video, duracion, [premio])
        fotos_pb = 0
        aprobadas = _aprobadas(carpeta / "fotos" / Path(fila["archivo"]).stem)
        if aprobadas is not None and m.e is not None:
            partes = contenido.parecidas(m.e, m.segundos_e, duracion, {"p": aprobadas}, [premio], m.visto.contrario)
            fotos_pb = partes.get("p", (0, 0, 0))[2]
        # Como decide de fábrica, y como decidiría con `soc_revisor_usa_fotos_aprobadas` encendido.
        seguridad = 0 if "p" in m.visto.contrario else m.visto.seguras.get("p", 0)
        cuentas["segundos por video"].append(time.perf_counter() - comienzo)
        seguro, sale = seguridad >= PREMIO_PB, fila["sale"] == "si"
        if seguro:
            cuentas["el premio: seguro y acierta"].append(sale)
        cuentas["el premio: seguro cuando sale" if sale else "no dice que sale cuando no sale"].append(seguro == sale)
        if aprobadas is not None:
            con_fotos = max(seguridad, fotos_pb) >= PREMIO_PB
            cuentas["con fotos: seguro cuando sale" if sale else "con fotos: no dice que sale"].append(
                con_fotos == sale
            )
        oido = m.oido if m.oido is not None and m.oido.habla else voz.Oido()
        if fila["dice"]:
            debe = _palabras(fila["dice"])
            cuentas["palabras bien"].append(voz.coincidencia(debe, _palabras(oido.texto)))
        promesas = dicho.en_voz(oido.palabras) or any(dicho.en_texto(t) for _, t in m.visto.pantalla)
        if fila["promete"] == "si":
            cuentas["promesas encontradas"].append(bool(promesas) or (oido.claro_pb or 0) < VOZ_PB)
        elif fila["promete"] == "no":
            cuentas["sin promesas y no las inventa"].append(not promesas)
        a_persona = m.cuidado.solo_adultos_pb < ADULTOS_PB
        if fila["menor"] == "si":
            cuentas["menores a una persona"].append(a_persona)
        else:
            cuentas["sin menores y no molesta"].append(not a_persona)
        if fila.get("tema"):
            renglones = dicho.renglones(oido.palabras, [])
            suyos = temas.de_frases([(r["inicio"], "".join(t["texto"] for t in r["trozos"])) for r in renglones])
            cuentas["el tema"].append(fila["tema"] in [t.codigo for t in suyos])
    return cuentas


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    cuentas = examinar(Path(sys.argv[1]))
    print(f"{len(cuentas['segundos por video'])} videos, {np.mean(cuentas.pop('segundos por video')):.0f} s cada uno")
    for nombre, valores in cuentas.items():
        nota, meta = 100 * float(np.mean(valores)), METAS.get(nombre)
        cumple = "" if meta is None else f"  meta {meta}: {'cumple' if nota >= meta else 'no cumple'}"
        print(f"{nombre:34} {nota:5.1f} de 100 en {len(valores)}{cumple}")


if __name__ == "__main__":
    main()
