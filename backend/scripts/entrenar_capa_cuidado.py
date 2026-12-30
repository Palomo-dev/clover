"""Entrena las tres preguntas de `vision/cuidado.py` y las guarda en `vision/modelos_ia/cuidado.npz`.

Se corre en un computador, no en el servidor, y solo con el procesador.

    python -m scripts.entrenar_capa_cuidado caras.npz [caras2.npz ...] --fotos fotos.npz [fotos2.npz ...]

`caras`: `e` (la cara recortada, convertida por `modelo.convertir`) y `y` (rango de edad de FairFace: 0 a 2, 3 a 9, 10
a 19, 20 a 29 y así). `fotos`: `e` y `n` (`clase__id.jpg`; clases: arma, dificil, gente, otra, menor, adulto). Uno de
cada cuatro no se estudia y sirve de examen. De dónde salieron: `modelos_ia/LEEME.md`.
"""

import argparse
import zlib
from pathlib import Path

import numpy as np

from app.modulos.social_contenido.vision import cuidado, modelo

FRENO = {"menor_cara": 30.0, "menor_foto": 10.0, "arma": 10.0}


def _logistica(x: np.ndarray, y: np.ndarray, freno: float) -> tuple[np.ndarray, float]:
    """Newton. Las dos respuestas pesan igual aunque una tenga menos fotos."""
    z = np.hstack([x, np.ones((len(x), 1))])
    peso = np.where(y, 0.5 / y.mean(), 0.5 / (1 - y.mean()))
    w = np.zeros(z.shape[1])
    d = np.diag([freno] * x.shape[1] + [1e-6])
    for _ in range(12):
        p = 1 / (1 + np.exp(-np.clip(z @ w, -30, 30)))
        g = z.T @ (peso * (p - y)) + d @ w
        h = (z * (peso * p * (1 - p) + 1e-9)[:, None]).T @ z + d
        w -= np.linalg.solve(h, g)
    return w[:-1], float(w[-1])


def _parte(nombres: list[str]) -> np.ndarray:
    return np.array([zlib.crc32(n.encode()) % 4 == 0 for n in nombres])


def _medir(que: str, nota: np.ndarray, si: np.ndarray, grupos: dict[str, np.ndarray]) -> None:
    print(f"\n{que}: examen de {len(si)}, {int(si.sum())} sí")
    for de_mas in (0.01, 0.02, 0.05, 0.1, 0.2):
        corte = np.quantile(nota[~si], 1 - de_mas)
        detalle = {k: f"{(nota[g] >= corte).mean():.0%} de {int(g.sum())}" for k, g in grupos.items() if g.any()}
        print(f"  avisa desde {corte:.3f}: nota {(nota[si] >= corte).mean():.1%}, de más {de_mas:.0%}  {detalle}")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("caras", nargs="+", type=Path)
    p.add_argument("--fotos", nargs="+", type=Path, required=True)
    a = p.parse_args()
    capa: dict[str, np.ndarray] = {}

    def guardar(que: str, x: np.ndarray, si: np.ndarray, examen: np.ndarray, grupos: dict[str, np.ndarray]) -> None:
        w, b = _logistica(x[~examen] * modelo.ESCALA, si[~examen], FRENO[que])
        capa[que], capa[f"{que}_base"] = w.astype(np.float32), np.float32(b)
        nota = 1 / (1 + np.exp(-(x[examen] * modelo.ESCALA @ w + b)))
        _medir(que, nota, si[examen], {k: g[examen] for k, g in grupos.items()})

    caras = [np.load(r) for r in a.caras]
    e, edad = np.concatenate([c["e"] for c in caras]), np.concatenate([c["y"] for c in caras])
    rangos = {n: edad == i for i, n in enumerate(("0-2", "3-9", "10-19", "20-29", "30-39", "40+"))}
    rangos["40+"] = edad >= 5
    guardar("menor_cara", e, edad <= 2, _parte([str(i) for i in range(len(e))]), rangos)

    fotos = [np.load(r) for r in a.fotos]
    e, n = np.concatenate([f["e"] for f in fotos]), np.concatenate([f["n"] for f in fotos])
    clase = np.array([x.split("__")[0] for x in n])
    grupos = {c: clase == c for c in ("menor", "adulto", "gente", "arma", "dificil", "otra")}
    examen = _parte([x.split("__")[-1] for x in n])
    # «gente» puede traer niños sin rótulo: para esa pregunta no enseña ni examina.
    sirve = clase != "gente"
    guardar("menor_foto", e[sirve], clase[sirve] == "menor", examen[sirve], {k: g[sirve] for k, g in grupos.items()})
    sirve = ~np.isin(clase, ["menor", "adulto"])
    guardar("arma", e[sirve], clase[sirve] == "arma", examen[sirve], {k: g[sirve] for k, g in grupos.items()})
    np.savez(modelo.MODELOS / cuidado.CAPA, **capa)


if __name__ == "__main__":
    main()
