"""Transmisión simulada (ensayo): estados deterministas, sin proveedor ni red. No inventa cifras.

Las señales (principal y alterna) y su estado viven en la base (`trn_transmisiones`); el proveedor real avisaría
caídas por su webhook y aquí se provocan desde el endpoint de ensayo. Este adaptador da:
- las dos señales, sin calidad, ancho de banda ni desfase: no hay video que medir;
- la grabación al finalizar (duración y una huella del archivo simulado).
"""

import hashlib
from datetime import datetime
from typing import Any


class TransmisorSimulado:
    nombre = "simulada"
    proveedor = "Transmisión simulada"
    es_real = False

    def preparar(self, ref: str, portada: dict[str, Any], destinos: list[dict[str, Any]]) -> dict[str, Any]:
        return {"ingesta_principal": f"simulada://{ref}/principal", "ingesta_alterna": f"simulada://{ref}/alterna"}

    def senales(self, ref: str, principal: str, alterna: str) -> dict[str, Any]:
        return {
            "principal": {"via": None, "mbps": None, "calidad": None},
            "alterna": {"via": None, "mbps": None, "calidad": None},
            "desfase_audio_video_ms": None,
            "retraso_publico_s": None,
        }

    def finalizar(self, ref: str, inicio: datetime | None, fin: datetime) -> dict[str, Any]:
        duracion = int((fin - inicio).total_seconds()) if inicio else 0
        huella = hashlib.sha256(f"ENSAYO-GRABACION|{ref}|{duracion}".encode()).hexdigest()
        return {"duracion_segundos": duracion, "huella": huella, "ref": f"simulada://{ref}/grabacion.mp4"}
