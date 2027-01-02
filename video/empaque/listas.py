"""Las listas que abre el reproductor."""

from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from typing import Any

CALIDADES = ("alta", "media", "baja", "audio")
OBJETIVO = 1  # segundos por trozo
VENTANA = 20  # trozos a la vista mientras está en vivo
COLCHON = 3.5  # segundos detrás de lo último que se quedan las apps y Safari. La web dice el suyo (`video-en-vivo.tsx`)


@dataclass(frozen=True)
class Trozo:
    n: int
    tramo: int  # cambia cada vez que la señal se va y vuelve
    dura: float
    audio: float  # lo que dura el de solo audio: no cae justo en el mismo punto
    hora: float  # cuándo empezó, en segundos desde 1970
    bytes: tuple[int, ...]  # en el orden de CALIDADES

    def fila(self) -> list[Any]:
        return list(asdict(self).values())

    @classmethod
    def de(cls, fila: list[Any]) -> "Trozo":
        *resto, pesos = fila
        return cls(*resto, tuple(pesos))


def _hora(segundos: float) -> str:
    return datetime.fromtimestamp(segundos, UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def de_calidad(calidad: str, trozos: Sequence[Trozo], *, fin: bool = False, todo: bool = False) -> str:
    """La lista de una calidad. `todo` es la de la grabación: desde el primero y sin ventana."""
    vistos = list(trozos if todo else trozos[-VENTANA:])
    # Si uno salió largo, el objetivo sube solo mientras está a la vista: de él depende qué tan cerca del en vivo se ve.
    objetivo = max([OBJETIVO, *(round(max(t.dura, t.audio)) for t in vistos)])
    lineas = ["#EXTM3U", "#EXT-X-VERSION:8", f"#EXT-X-TARGETDURATION:{objetivo}", "#EXT-X-INDEPENDENT-SEGMENTS"]
    if todo:
        lineas.append("#EXT-X-PLAYLIST-TYPE:VOD")
    else:  # nunca menos de tres objetivos: lo exige HLS
        lineas.append(f"#EXT-X-SERVER-CONTROL:HOLD-BACK={max(COLCHON, 3 * objetivo):.1f}")
    lineas.append(f"#EXT-X-MEDIA-SEQUENCE:{vistos[0].n if vistos else 0}")
    if vistos and not todo:
        lineas.append(f"#EXT-X-DISCONTINUITY-SEQUENCE:{vistos[0].tramo}")
    tramo = None
    for t in vistos:
        if t.tramo != tramo:
            if tramo is not None:
                lineas.append("#EXT-X-DISCONTINUITY")
            lineas.append(f'#EXT-X-MAP:URI="i{t.tramo}.mp4"')
            lineas.append(f"#EXT-X-PROGRAM-DATE-TIME:{_hora(t.hora)}")
            tramo = t.tramo
        sin_audio = calidad == "audio" and not t.audio
        lineas.append(f"#EXTINF:{t.audio if calidad == 'audio' and t.audio else t.dura:.3f},")
        lineas += ["#EXT-X-GAP"] * sin_audio + [f"t{t.n}.m4s"]
    if fin or todo:
        lineas.append("#EXT-X-ENDLIST")
    return "\n".join(lineas) + "\n"


def principal(calidades: dict[str, dict[str, Any]], archivo: str = "lista.m3u8") -> str:
    """La que se abre. La media va de primera: con ella empieza el reproductor mientras mide la red."""
    lineas = ["#EXTM3U", "#EXT-X-VERSION:7", "#EXT-X-INDEPENDENT-SEGMENTS"]
    for c in ("media", "alta", "baja", "audio"):
        q = calidades[c]
        datos = f'BANDWIDTH={q["pico"]},AVERAGE-BANDWIDTH={q["bps"]},CODECS="{q["codecs"]}"'
        if q["alto"]:
            datos += f",RESOLUTION={q['ancho']}x{q['alto']},FRAME-RATE=30.000"
        lineas += [f"#EXT-X-STREAM-INF:{datos}", f"{c}/{archivo}"]
    return "\n".join(lineas) + "\n"
