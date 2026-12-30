"""Encoge los dos modelos abiertos de `escucha/` para que corran en el procesador del servidor.

Se corre en un computador, no en el servidor, y necesita el paquete `onnx`.

    python -m scripts.encoger_modelos_escucha voz model.onnx salida.onnx
    python -m scripts.encoger_modelos_escucha frases carpeta salida.onnx piezas.txt

Los pesos grandes bajan a 4 bits. En «frases» además se queda solo el vocabulario que se escribe con letras del español.
"""

import json
import re
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from onnxruntime.quantization.matmul_nbits_quantizer import DefaultWeightOnlyQuantConfig, MatMulNBitsQuantizer

ESPANOL = re.compile(r"\u2581?[a-zñáéíóúü]*|\u2581?[0-9]+")
GRANDE = 1_000_000


def _a_4_bits(m):
    config = DefaultWeightOnlyQuantConfig(block_size=32, is_symmetric=False, accuracy_level=4, bits=4)
    q = MatMulNBitsQuantizer(m, algo_config=config)
    q.process()
    return q.model.model


def voz(entrada: Path, salida: Path) -> None:
    m = _a_4_bits(onnx.load(str(entrada)))
    g, nuevos = m.graph, []
    de_conv = {x for n in g.node if n.op_type == "Conv" for x in n.input[1:2]}

    def a_media(a: np.ndarray, nombre: str) -> None:
        g.initializer.append(numpy_helper.from_array(a.astype(np.float16), f"{nombre}_m"))
        nuevos.append(helper.make_node("Cast", [f"{nombre}_m"], [nombre], to=TensorProto.FLOAT))

    for i in list(g.initializer):
        if i.name in de_conv and i.data_type == TensorProto.FLOAT and np.prod(i.dims) > 4096:
            g.initializer.remove(i)
            a_media(numpy_helper.to_array(i), i.name)
    for n in list(g.node):
        if n.op_type == "Constant" and n.attribute[0].t.ByteSize() > GRANDE:
            g.node.remove(n)
            a_media(numpy_helper.to_array(n.attribute[0].t), n.output[0])
    for k, n in enumerate(nuevos):
        g.node.insert(k, n)
    onnx.save(m, str(salida))


def frases(carpeta: Path, salida: Path, piezas: Path) -> None:
    vocabulario = json.loads((carpeta / "tokenizer.json").read_text(encoding="utf-8"))["model"]["vocab"]
    quedan = [i for i, (p, _) in enumerate(vocabulario) if i < 4 or (p and ESPANOL.fullmatch(p))]
    m = onnx.load(str(carpeta / "model.onnx"))
    g = m.graph
    pesos = next(i for i in g.initializer if i.name == "embeddings.word_embeddings.weight")
    tabla = numpy_helper.to_array(pesos)[quedan]
    escala = (np.abs(tabla).max(1, keepdims=True) / 127).astype(np.float32)
    g.initializer.remove(pesos)
    g.initializer.append(numpy_helper.from_array(np.round(tabla / escala).astype(np.int8), "palabras"))
    g.initializer.append(numpy_helper.from_array(escala.astype(np.float16), "escala"))
    viejo = next(n for n in g.node if n.op_type == "Gather" and n.input[0] == pesos.name)
    lugar, entra, sale = list(g.node).index(viejo), viejo.input[1], viejo.output[0]
    g.node.remove(viejo)
    nodos = [
        helper.make_node("Gather", ["palabras", entra], ["pa"], axis=0),
        helper.make_node("Cast", ["pa"], ["pb"], to=TensorProto.FLOAT),
        helper.make_node("Gather", ["escala", entra], ["pc"], axis=0),
        helper.make_node("Cast", ["pc"], ["pd"], to=TensorProto.FLOAT),
        helper.make_node("Mul", ["pb", "pd"], [sale]),
    ]
    for k, n in enumerate(nodos):
        g.node.insert(lugar + k, n)
    onnx.save(_a_4_bits(m), str(salida))
    renglones = (f"{vocabulario[i][0]} {vocabulario[i][1]:.3f}\n" for i in quedan)
    piezas.write_text("".join(renglones), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    {"voz": voz, "frases": frases}[sys.argv[1]](*map(Path, sys.argv[2:]))
