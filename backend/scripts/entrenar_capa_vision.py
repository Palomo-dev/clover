"""Entrena la capa de Clover que va encima del modelo abierto y la guarda en `vision/modelos_ia/capa.npz`.

Se corre en un computador, no en el servidor, y solo con el procesador. Son dos pasos:

    python -m scripts.entrenar_capa_vision convertir carpeta_de_fotos numeros.npz [--estropear]
    python -m scripts.entrenar_capa_vision entrenar --examen a.npz [b.npz ...] --banco c.npz [d.npz ...]

Cada foto se llama `producto__loquesea.jpg`, con el código del catálogo o `ninguno`. `--estropear` las deja como salen
de un celular: recortadas, torcidas, oscuras, movidas o con letreros encima. El examen nunca se usa para entrenar: si
una foto del banco es casi igual a una del examen, se saca. De dónde salieron las fotos: `modelos_ia/LEEME.md`.
Con el primer examen se ajusta qué tan segura se dice la capa; los demás solo miden.
"""

import argparse
import zlib
from pathlib import Path

import cv2
import numpy as np

from app.modulos.social_contenido.vision import catalogo, modelo

PRODUCTOS = catalogo.visibles()
CLASES = [*(p.codigo for p in PRODUCTOS), "ninguno"]
NINGUNO = len(PRODUCTOS)
CATEGORIA = np.array([p.categoria for p in PRODUCTOS])
# Por clase, cuáles compiten con ella cuando ya se sabe la categoría de la rifa (y siempre «ninguno»).
COMPITEN = np.ones((len(CLASES), len(CLASES)), bool)
COMPITEN[:NINGUNO, :NINGUNO] = CATEGORIA[:, None] == CATEGORIA
SEGURO = 0.85
Red = dict[str, np.ndarray]


def _estropear(foto: np.ndarray, r: np.random.Generator) -> np.ndarray:
    alto, ancho = foto.shape[:2]
    parte = r.uniform(0.7, 1)
    y, x = (int(r.uniform(0, lado * (1 - parte))) for lado in (alto, ancho))
    foto = foto[y : y + int(alto * parte), x : x + int(ancho * parte)]
    alto, ancho = foto.shape[:2]
    giro = cv2.getRotationMatrix2D((ancho / 2, alto / 2), r.uniform(-12, 12), 1.1)
    foto = cv2.warpAffine(foto, giro, (ancho, alto), borderMode=cv2.BORDER_REFLECT)
    foto = np.clip(foto * r.uniform(0.5, 1.4) + r.uniform(-20, 20), 0, 255).astype(np.uint8)
    if r.random() < 0.5:
        largo = max(3, int(max(foto.shape) * r.uniform(0.006, 0.02)))
        foto = cv2.blur(foto, (largo, 1) if r.random() < 0.5 else (1, largo))
    if r.random() < 0.5:
        y = int(alto * r.choice([0.15, 0.85]))
        cv2.putText(foto, "GANATE ESTE PREMIO", (int(ancho * 0.05), y), 0, ancho / 420, (255, 255, 255), 3)
    return cv2.imdecode(cv2.imencode(".jpg", foto, [cv2.IMWRITE_JPEG_QUALITY, int(r.uniform(30, 75))])[1], 1)


def convertir(carpeta: Path, salida: Path, estropear: bool) -> None:
    r, nombres, filas = np.random.default_rng(1), [], []
    for ruta in sorted(carpeta.glob("*.jpg")):
        foto = cv2.imdecode(np.fromfile(ruta, np.uint8), cv2.IMREAD_COLOR)
        if foto is None or ruta.name.split("__")[0] not in CLASES:
            continue
        filas.append(modelo.convertir([_estropear(foto, r) if estropear else foto])[0])
        nombres.append(ruta.name)
    np.savez_compressed(salida, n=np.array(nombres), e=np.array(filas, np.float32))
    print(f"{len(nombres)} fotos convertidas")


def _leer(ruta: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    with np.load(ruta, allow_pickle=False) as z:
        nombres = z["n"]
        return z["e"].astype(np.float32), np.array([CLASES.index(str(n).split("__")[0]) for n in nombres]), nombres


def _reparto(puntos: np.ndarray) -> np.ndarray:
    return modelo.proporciones(puntos / modelo.FUERZA).astype(np.float32)


def limpiar(e: np.ndarray, y: np.ndarray, examen: np.ndarray) -> np.ndarray:
    """Cuáles sirven: ni repetidas del examen, ni las que claramente no muestran lo que dice su nombre."""
    repetida = np.concatenate([(e[i : i + 2000] @ examen.T).max(axis=1) for i in range(0, len(e), 2000)]) > 0.93
    z = modelo.por_frases(e)
    todo, fila = _reparto(z), np.arange(len(y))
    en_categoria = (todo * COMPITEN[y]).sum(axis=1) - todo[:, NINGUNO]
    suyo = _reparto(np.where(COMPITEN[y], z, -1e9))[fila, y]
    sirve = np.where(y == NINGUNO, todo[:, NINGUNO] >= 0.05, (en_categoria >= 0.25) & (suyo >= 0.05))
    return sirve & ~repetida


def entrenar(e: np.ndarray, y: np.ndarray, ocultas: int = 128, vueltas: int = 20, semilla: int = 0) -> Red:
    """Adam por grupos de 256. En cada foto aprende dos veces: sabiendo la categoría de la rifa y sin saberla."""
    r = np.random.default_rng(semilla)
    x, z, n, clases = e * modelo.ESCALA, modelo.por_frases(e), len(e), len(CLASES)
    red: Red = {
        "frases": np.ones(1, np.float32),
        "base": np.zeros(clases, np.float32),
        "directa": np.zeros((e.shape[1], clases), np.float32),
        "entrada": (r.normal(0, 1, (e.shape[1], ocultas)) * np.sqrt(2 / e.shape[1])).astype(np.float32),
        "umbral": np.zeros(ocultas, np.float32),
        "salida": np.zeros((ocultas, clases), np.float32),
    }
    m = {k: np.zeros_like(v) for k, v in red.items()}
    v2 = {k: np.zeros_like(v) for k, v in red.items()}
    cuantas = np.bincount(y, minlength=clases)
    peso = ((cuantas.max() / np.maximum(cuantas, 1)) ** 0.5)[y]  # lo escaso pesa más
    peso = np.where(y == NINGUNO, peso * 4, peso)  # inventar un producto es peor que no decir nada
    peso, verdad = (peso / peso.mean()).astype(np.float32), np.eye(clases, dtype=np.float32)[y]
    grupo, apagar, suave, paso = 256, 0.4, 0.05, 0
    total = vueltas * (n // grupo)
    for _ in range(vueltas):
        orden = r.permutation(n)
        for i in range(0, n - grupo + 1, grupo):
            j = orden[i : i + grupo]
            h0 = x[j] @ red["entrada"] + red["umbral"]
            vivas = ((r.random(h0.shape) > apagar) / (1 - apagar)).astype(np.float32)
            h = np.maximum(h0, 0) * vivas
            puntos = red["frases"] * z[j] + x[j] @ red["directa"] + red["base"] + h @ red["salida"]
            g = np.zeros_like(puntos)
            for cabe, cuenta in ((np.ones_like(COMPITEN[y[j]]), 0.5), (COMPITEN[y[j]], 1.0)):
                meta = verdad[j] * (1 - suave) + suave * cabe / cabe.sum(axis=1, keepdims=True)
                g += cuenta * (_reparto(np.where(cabe, puntos, -1e9)) - meta)
            g = (g * peso[j][:, None] / grupo).astype(np.float32)
            gh = (g @ red["salida"].T) * (h0 > 0) * vivas
            cambios = {
                "frases": np.array([(g * z[j]).sum() / 50]),
                "base": g.sum(axis=0),
                "directa": x[j].T @ g,
                "entrada": x[j].T @ gh,
                "umbral": gh.sum(axis=0),
                "salida": h.T @ g,
            }
            paso += 1
            ritmo = 1e-3 * (1 + np.cos(np.pi * paso / total))
            for k, c in cambios.items():
                m[k] = 0.9 * m[k] + 0.1 * c
                v2[k] = 0.99 * v2[k] + 0.01 * c**2
                avance = (m[k] / (1 - 0.9**paso)) / (np.sqrt(v2[k] / (1 - 0.99**paso)) + 1e-8)
                encoger = 0.03 * red[k] if red[k].ndim == 2 else 0
                red[k] = (red[k] - ritmo * (avance + encoger)).astype(np.float32)
    return red


def medir(puntos: np.ndarray, y: np.ndarray) -> str:
    """Como en una rifa: ya se sabe la categoría y hay que decir el producto."""
    k = y != NINGUNO
    p = _reparto(np.where(COMPITEN[y[k]], puntos[k], -1e9))
    dijo, seguridad = p[:, :NINGUNO].argmax(axis=1), p[:, :NINGUNO].max(axis=1)
    bien, segura = dijo == y[k], seguridad >= SEGURO
    texto = f"acierta {bien.mean():.1%}; segura en {segura.mean():.1%} y ahí acierta {bien[segura].mean():.2%}"
    if (~k).any():
        texto += f"; no inventa en {(puntos[~k].argmax(axis=1) == NINGUNO).mean():.1%}"
    return texto


def _falla(puntos: np.ndarray, y: np.ndarray) -> float:
    """Qué tan lejos quedan las seguridades que dice de lo que en verdad acierta: menos es mejor."""
    p = _reparto(np.where(COMPITEN[y], puntos, -1e9))[np.arange(len(y)), y]
    return float(-np.log(np.maximum(p, 1e-6)).mean())


def segunda_limpieza(e: np.ndarray, y: np.ndarray, nombres: np.ndarray, partes: int = 4) -> np.ndarray:
    """Cada parte del banco la revisa una capa que no la estudió: si no cree lo que dice el nombre, la foto sale."""
    parte = np.array([zlib.crc32(str(n).encode()) % partes for n in nombres])  # la foto y su copia estropeada, juntas
    sirve = np.zeros(len(y), bool)
    for p in range(partes):
        otras, estas = parte != p, parte == p
        puntos = modelo.con_capa(e[estas], entrenar(e[otras], y[otras], ocultas=32, vueltas=10, semilla=p))
        cree = _reparto(np.where(COMPITEN[y[estas]], puntos, -1e9))[np.arange(estas.sum()), y[estas]]
        sirve[estas] = cree >= 0.2
    return sirve


def ajustar(red: Red, examen: list[tuple[np.ndarray, np.ndarray]]) -> Red:
    """Sube o baja toda la seguridad por igual, sin cambiar lo que responde."""
    e, y = np.concatenate([x[0] for x in examen]), np.concatenate([x[1] for x in examen])
    puntos = modelo.con_capa(e, red)
    cuanto = min(np.arange(0.5, 4, 0.05), key=lambda t: _falla(puntos * t, y))
    print(f"seguridad por {cuanto:.2f}")
    return {k: (v * cuanto if k in ("frases", "base", "directa", "salida") else v) for k, v in red.items()}


def main(examenes: list[Path], bancos: list[Path]) -> None:
    ex = [_leer(x) for x in examenes]
    partes = [_leer(b) for b in bancos]
    e, y, nombres = (np.concatenate([p[i] for p in partes]) for i in range(3))
    sirve = limpiar(e, y, np.concatenate([x[0] for x in ex]))
    sirve[sirve] = segunda_limpieza(e[sirve], y[sirve], nombres[sirve])
    print(f"{sirve.sum()} fotos sirven de {len(e)}")
    red = ajustar(entrenar(e[sirve], y[sirve]), [(ex[0][0], ex[0][1])])
    red = {k: v.astype(np.float16) for k, v in red.items()}
    for ruta, (fotos, verdad, _) in zip(examenes, ex, strict=True):
        print(f"{ruta.stem} ({len(verdad)} fotos)")
        print("  solo con frases:", medir(modelo.por_frases(fotos), verdad))
        print("  con la capa:    ", medir(modelo.con_capa(fotos, red), verdad))
    np.savez_compressed(modelo.MODELOS / "capa.npz", productos=np.array(CLASES), **red)


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    pasos = a.add_subparsers(dest="paso", required=True)
    uno = pasos.add_parser("convertir")
    uno.add_argument("carpeta", type=Path)
    uno.add_argument("salida", type=Path)
    uno.add_argument("--estropear", action="store_true")
    dos = pasos.add_parser("entrenar")
    dos.add_argument("--examen", type=Path, nargs="+", required=True)
    dos.add_argument("--banco", type=Path, nargs="+", required=True)
    pide = a.parse_args()
    if pide.paso == "convertir":
        convertir(pide.carpeta, pide.salida, pide.estropear)
    else:
        main(pide.examen, pide.banco)
