"""Con cuántos hilos corren los modelos propios (reconocer productos, leer letras, oír) en este servidor.

Más hilos que procesadores no va más rápido: se quedan esperándose y gastan el procesador que otro necesita. En la
tarea de Amazon, que tiene uno solo, revisar un video de 21 segundos bajó de 180 a 127 segundos con uno.
"""

from typing import Any

import cv2

from app.core.config import obtener_settings


def opciones() -> Any:
    """Las de una sesión de ONNX Runtime."""
    import onnxruntime as ort

    ort.disable_telemetry_events()  # nada de este servidor le llega a quien hizo la librería
    hilos = obtener_settings().hilos_modelos
    if hilos == 1:
        cv2.setNumThreads(1)
    o = ort.SessionOptions()
    o.intra_op_num_threads = hilos
    o.inter_op_num_threads = 1
    return o


def hilos_de_lectura() -> int:
    """Leer letras aprovecha el doble, si los hay."""
    hilos = obtener_settings().hilos_modelos
    return hilos if hilos == 1 else 2 * hilos
