"""Entrena la capa que dice para qué sirve el premio (`escucha/temas.py`) y la examina con frases que no estudió.

    python -m scripts.entrenar_capa_temas

`scripts/frases_temas.txt`: `CLASE|frase`, escritas para esto (no son de nadie). N ninguno, T trabajar, H la casa,
J jugar, V viajar, R regalar. Las que empiezan por `*` son del examen: las escribió alguien que no conocía las
reglas ni las demás frases. Como «ninguno» también se estudian las normales de `frases_rifa.txt` que no nombran un tema.
"""

import itertools
from pathlib import Path

import numpy as np

from app.modulos.social_contenido.escucha import sentido, temas

LETRAS = "NTHJVR"
FRENO = 0.03
DE_MAS = 0.03  # de cada 100 frases sin tema, cuántas se aceptan marcadas al escoger desde dónde cuenta


def _capa(e: np.ndarray, y: np.ndarray) -> dict[str, np.ndarray]:
    media = e.mean(0)
    x = sentido.centrar(e, media)
    k = len(LETRAS)
    peso = (len(y) / (k * np.bincount(y, minlength=k)))[y]
    pesos = np.linalg.solve(sentido.parecido(x, x) + FRENO * np.diag(1 / peso), np.eye(k)[y] * 2 - 1)
    return {"media": media, "ejemplos": x, "pesos": pesos}


def _sin_estudiar(e: np.ndarray, y: np.ndarray, semilla: int) -> np.ndarray:
    """Las notas de cada quinta parte, con una capa que no la estudió."""
    parte = np.random.default_rng(semilla).permutation(len(y)) % 5
    n = np.zeros((len(y), len(LETRAS) - 1))
    for k in range(5):
        n[parte == k] = sentido.notas(e[parte == k], _capa(e[parte != k], y[parte != k]))
    return n


def _leer(archivo: str) -> list[tuple[bool, str, str]]:
    renglones = Path(__file__).with_name(archivo).read_text(encoding="utf-8").splitlines()
    return [(r.startswith("*"), *r.lstrip("*").split("|", 1)) for r in renglones if r]  # type: ignore[misc]


def main() -> None:
    todas = _leer("frases_temas.txt") + [
        (False, c, f) for _, c, f in _leer("frases_rifa.txt") if c == "N" and temas.dicho(f) is None
    ]
    e = np.array([sentido.numeros(f) for _, _, f in todas])
    y = np.array([LETRAS.index(c) for _, c, _ in todas])
    examen = np.array([x for x, _, _ in todas])
    ee, ye = e[~examen], y[~examen]
    vueltas = [_sin_estudiar(ee, ye, s) for s in range(4)]
    umbral = float(np.mean([np.quantile(n[ye == 0].max(1), 1 - DE_MAS) for n in vueltas]))
    n = np.concatenate(vueltas)
    yy = np.tile(ye, len(vueltas))
    gana, bien = n.max(1), n.argmax(1) + 1 == yy
    cortes = np.quantile(gana[gana >= umbral], [0, 0.25, 0.5, 0.75, 1])
    acierta = [bien[(gana >= a) & (gana <= b)].mean() for a, b in itertools.pairwise(cortes)]
    capa = _capa(ee, ye) | {
        "umbral": np.array(umbral),
        "escala_x": (cortes[:-1] + cortes[1:]) / 2,
        "escala_y": np.maximum.accumulate(np.array(acierta)) * 10_000,
    }
    np.savez_compressed(
        sentido.MODELOS / "temas.npz",
        **{k: v.astype(np.float32 if k.startswith("escala") else np.float16) for k, v in capa.items()},
    )
    print(f"estudió {int((~examen).sum())}, examen {int(examen.sum())}, cuenta desde {umbral:.2f}")
    print("seguridad", np.round(capa["escala_x"], 2), np.round(capa["escala_y"]))
    n = sentido.notas(e, capa)
    sentido_solo = np.where(n.max(1) >= umbral, n.argmax(1) + 1, 0)
    reglas = np.array([temas.CODIGOS.index(t) + 1 if (t := temas.dicho(f)) else 0 for _, _, f in todas])
    dice = np.where(reglas > 0, reglas, sentido_solo)
    for nombre, d in (("reglas", reglas), ("sentido", sentido_solo), ("las dos", dice)):
        con, tema = examen & (d > 0), examen & (y > 0)
        print(
            f"{nombre:8} nota {(d[tema] == y[tema]).mean():.0%} de {int(tema.sum())}; cuando dice uno acierta "
            f"{(d[con] == y[con]).mean():.0%} de {int(con.sum())}"
        )
    for i, c in enumerate(LETRAS):
        suyas = examen & (y == i)
        nombre = "ninguno" if i == 0 else temas.CODIGOS[i - 1]
        print(
            f"{nombre:9} bien {(dice[suyas] == i).sum()}/{suyas.sum()}, otro tema "
            f"{((dice[suyas] != i) & (dice[suyas] != 0)).sum()}, no lo nota {((dice[suyas] == 0) & (i > 0)).sum()}"
        )
        for k in np.flatnonzero(suyas & (dice != i)):
            print("   ", LETRAS[dice[k]], c, todas[k][2])


if __name__ == "__main__":
    main()
