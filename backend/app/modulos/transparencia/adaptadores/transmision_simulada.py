"""Transmisión simulada (ensayo): estados y cifras verosímiles y deterministas, sin proveedor ni red.

Las señales (principal y alterna) y su estado viven en la base (`trn_transmisiones`); el proveedor real avisaría
caídas por su webhook y aquí se provocan desde el endpoint de ensayo. Este adaptador da:
- la calidad de cada señal (Mbps, resolución) y el desfase de audio y video;
- la audiencia del reproductor propio (conectados, únicos, pico, por dispositivo y por ubicación, §2.2 g) y el total
  que entrega cada red, derivados del tiempo al aire y del código de la rifa;
- la grabación al finalizar (duración y una huella del archivo simulado).
"""

import hashlib
import math
from datetime import datetime
from typing import Any


def _semilla(ref: str) -> int:
    return int(hashlib.sha256(ref.encode()).hexdigest()[:8], 16)


class TransmisorSimulado:
    nombre = "simulada"
    proveedor = "Transmisión de ensayo (simulada)"
    es_real = False

    def preparar(self, ref: str, portada: dict[str, Any], destinos: list[dict[str, Any]]) -> dict[str, Any]:
        return {"ingesta_principal": f"ensayo://{ref}/principal", "ingesta_alterna": f"ensayo://{ref}/alterna"}

    def senales(self, ref: str, principal: str, alterna: str) -> dict[str, Any]:
        return {
            "principal": {
                "via": "fibra dedicada",
                "mbps": 6.0 if principal == "al_aire" else 0.0,
                "dedicados_mbps": 40,
                "calidad": "1080p 30 fps",
            },
            "alterna": {
                "via": "segundo proveedor",
                "mbps": 4.5 if alterna == "al_aire" else 0.0,
                "calidad": "720p 30 fps",
            },
            "desfase_audio_video_ms": 12,
            "retraso_publico_s": 8,
        }

    def audiencia(self, ref: str, inicio: datetime | None, ahora: datetime, vendidos: int) -> dict[str, Any]:
        minutos = 0.0 if inicio is None or ahora <= inicio else (ahora - inicio).total_seconds() / 60
        s = _semilla(ref)
        base = max(50, int(vendidos * (0.05 + (s % 5) / 100)))  # entre 5 % y 9 % de los compradores
        curva = 1 - math.exp(-minutos / 4) if minutos > 0 else 0.0
        propia = int(base * curva)
        youtube = int(propia * 0.32)
        facebook = int(propia * 0.16)
        return {
            "propia": {
                "conectados": propia,
                "unicos": int(propia * 1.28),
                "por_destino": {"pagina": int(propia * 0.65), "app": propia - int(propia * 0.65)},
                "por_dispositivo": {"android": 58, "iphone": 27, "computador": 13, "otros": 2},
                "por_ubicacion": {"Valle del Cauca": 41, "Antioquia": 19, "Bogotá D.C.": 16, "Otros": 24},
            },
            "redes": {"youtube": youtube, "facebook": facebook},
            "total": propia + youtube + facebook,
            "nota": "Las cifras de cada red las da la red y no traen dispositivo ni ubicación por espectador.",
            "ensayo": True,
        }

    def finalizar(self, ref: str, inicio: datetime | None, fin: datetime) -> dict[str, Any]:
        duracion = int((fin - inicio).total_seconds()) if inicio else 0
        huella = hashlib.sha256(f"ENSAYO-GRABACION|{ref}|{duracion}".encode()).hexdigest()
        return {"duracion_segundos": duracion, "huella": huella, "ref": f"ensayo://{ref}/grabacion.mp4"}
