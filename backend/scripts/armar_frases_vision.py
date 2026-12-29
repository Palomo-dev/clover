"""Convierte las frases de `vision/catalogo.py` en números y las guarda en `vision/modelos_ia/frases.npz`.

Se corre en un computador, solo cuando cambian las frases; el servidor no lo necesita:

    pip install --target otra_carpeta tokenizers==0.22.2
    PYTHONPATH=otra_carpeta python -m scripts.armar_frases_vision carpeta_del_modelo

`carpeta_del_modelo` trae `text_model_fp16.onnx` y `tokenizer.json` del modelo que dice `modelos_ia/LEEME.md`.
"""

import sys
from pathlib import Path

import numpy as np

from app.modulos.social_contenido.vision import catalogo, modelo

LARGO, FIN = 64, 1


def main(carpeta: Path) -> None:
    import onnxruntime as ort
    from tokenizers import Tokenizer

    separador = Tokenizer.from_file(str(carpeta / "tokenizer.json"))
    separador.no_padding()
    frases = catalogo.frases()
    filas = []
    for f in frases:
        ids = separador.encode(f.lower()).ids
        ids = ids if ids[-1] == FIN else [*ids, FIN]
        filas.append((ids + [0] * LARGO)[:LARGO])
    sesion = ort.InferenceSession(str(carpeta / "text_model_fp16.onnx"), providers=["CPUExecutionProvider"])
    partes = [
        sesion.run(["pooler_output"], {"input_ids": np.array(filas[i : i + 16], np.int64)})[0]
        for i in range(0, len(filas), 16)
    ]
    e = np.concatenate(partes).astype(np.float32)
    e /= np.linalg.norm(e, axis=1, keepdims=True)
    np.savez_compressed(modelo.MODELOS / "frases.npz", e=e, f=np.array(frases))
    print(f"{len(frases)} frases guardadas")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
