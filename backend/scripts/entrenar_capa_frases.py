"""Entrena la capa que dice qué quiere decir una frase (`escucha/sentido.py`) y la examina con frases que no estudió.

    python -m scripts.entrenar_capa_frases

`scripts/frases_rifa.txt`: `CLASE|frase`, escritas para esto (no son de nadie). P promete ganar, E apura a comprar,
C saca el trato de la aplicación, N normal. Las que empiezan por `*` son del examen: nunca se estudian.
"""

from pathlib import Path

import numpy as np

from app.modulos.social_contenido.escucha import dicho, sentido

LETRAS = "NPEC"
FRENO = 0.03
DE_MAS = 0.04  # de cada 100 frases normales, cuántas se aceptan marcadas al escoger desde dónde avisar


def _capa(e: np.ndarray, y: np.ndarray) -> dict[str, np.ndarray]:
    """Mínimos cuadrados con parecidos (kernel ridge); cada clase pesa igual aunque tenga menos frases."""
    media = e.mean(0)
    x = sentido.centrar(e, media)
    peso = (len(y) / (4 * np.bincount(y, minlength=4)))[y]
    pesos = np.linalg.solve(sentido.parecido(x, x) + FRENO * np.diag(1 / peso), np.eye(4)[y] * 2 - 1)
    return {"media": media, "ejemplos": x, "pesos": pesos}


def _umbral(e: np.ndarray, y: np.ndarray) -> float:
    """Cada quinta parte se mira con una capa que no la estudió."""
    corte = []
    for semilla in range(3):
        parte = np.random.default_rng(semilla).permutation(len(y)) % 5
        n = np.zeros(len(y))
        for k in range(5):
            n[parte == k] = sentido.notas(e[parte == k], _capa(e[parte != k], y[parte != k])).max(1)
        corte.append(np.quantile(n[y == 0], 1 - DE_MAS))
    return float(np.mean(corte))


def main() -> None:
    renglones = Path(__file__).with_name("frases_rifa.txt").read_text(encoding="utf-8").splitlines()
    todas = [(r.startswith("*"), *r.lstrip("*").split("|", 1)) for r in renglones if r]
    e = np.array([sentido.numeros(f) for _, _, f in todas])
    y = np.array([LETRAS.index(c) for _, c, _ in todas])
    examen = np.array([x for x, _, _ in todas])
    capa = _capa(e[~examen], y[~examen]) | {"umbral": np.array(_umbral(e[~examen], y[~examen]))}
    np.savez_compressed(sentido.MODELOS / "sentido.npz", **{k: v.astype(np.float16) for k, v in capa.items()})
    n = sentido.notas(e, capa).max(1)
    reglas = np.array([bool(dicho.en_texto(f)) for _, _, f in todas])
    print(f"estudió {int((~examen).sum())}, examen {int(examen.sum())}, avisa desde {capa['umbral']:.2f}")
    for nombre, marca in (
        ("reglas", reglas),
        ("capa", n >= capa["umbral"]),
        ("las dos", reglas | (n >= capa["umbral"])),
    ):
        print(
            nombre, {c: f"{marca[examen & (y == i)].sum()}/{(examen & (y == i)).sum()}" for i, c in enumerate(LETRAS)}
        )
    for i in np.flatnonzero(examen & ((y == 0) == (reglas | (n >= capa["umbral"])))):
        print("de más " if y[i] == 0 else "se pasa", LETRAS[y[i]], todas[i][2], "(regla)" if reglas[i] else "")


if __name__ == "__main__":
    main()
