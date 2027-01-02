"""El segundo oyente: otro modelo abierto, más grande, que oye mejor con música encima (ver `modelos_ia/LEEME.md`).

Pesa 650 MB y por eso no viene con el código: se usa solo si `CLOVER_OIDO_CARPETA` dice dónde está. Oye el mismo sonido
que el primero, y lo que coinciden los dos dice qué tan bien se entendió. Sin él, todo sigue como antes.
"""

import threading
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np

from app.core import modelos_ia
from app.core.config import obtener_settings

PARTES = ("encoder-model.int8.onnx", "decoder_joint-model.int8.onnx", "vocab.txt")
BANDAS = 128
POR_PASO = 0.08  # cuánto dura cada respuesta del modelo
SEGUIDAS = 10  # sílabas en el mismo instante: más es que se quedó pegado
_MEMORIA = (2, 1, 640)
_turno = threading.Lock()


def carpeta() -> Path | None:
    dice = obtener_settings().oido_carpeta
    ruta = Path(dice) if dice else None
    return ruta if ruta is not None and all((ruta / p).is_file() for p in PARTES) else None


@lru_cache(maxsize=1)
def _sesiones(ruta: Path) -> tuple[Any, Any]:
    import onnxruntime as ort

    def abrir(nombre: str) -> Any:
        return ort.InferenceSession(str(ruta / nombre), modelos_ia.opciones(), providers=["CPUExecutionProvider"])

    return abrir(PARTES[0]), abrir(PARTES[1])


@lru_cache(maxsize=1)
def _silabas(ruta: Path) -> list[str]:
    renglones = (ruta / PARTES[2]).read_text(encoding="utf-8").splitlines()
    return [r.rsplit(" ", 1)[0] for r in renglones if r]


def silabas(ruta: Path, rasgos: np.ndarray) -> list[tuple[str, float, float]]:
    """Cada sílaba con su segundo y su seguridad. `rasgos`: lo que da `voz.rasgos` con `BANDAS`."""
    oye, escribe = _sesiones(ruta)
    vocabulario = _silabas(ruta)
    vacio = len(vocabulario) - 1
    salida = []
    with _turno:
        e, largos = oye.run(None, {"audio_signal": rasgos[None], "length": np.array([rasgos.shape[1]], np.int64)})[:2]
        a = b = np.zeros(_MEMORIA, np.float32)
        t, antes, aqui = 0, vacio, 0
        while t < int(largos[0]):
            dado = {
                "encoder_outputs": e[:, :, t : t + 1],
                "targets": np.array([[antes]], np.int32),
                "target_length": np.array([1], np.int32),
                "input_states_1": a,
                "input_states_2": b,
            }
            y, _, sigue_a, sigue_b = escribe.run(None, dado)
            notas = y.reshape(-1)
            cual, salta = int(notas[: vacio + 1].argmax()), int(notas[vacio + 1 :].argmax())
            if cual != vacio:
                suyas = notas[: vacio + 1] - notas[cual]
                salida.append((vocabulario[cual], t * POR_PASO, float(1 / np.exp(suyas).sum())))
                antes, a, b, aqui = cual, sigue_a, sigue_b, aqui + 1
            if cual == vacio or aqui >= SEGUIDAS:
                salta = max(salta, 1)
            if salta:
                t, aqui = t + salta, 0
    return salida
