"""Análisis de videos, fotos y documentos detrás de una sola interfaz (revisión automática y Descubrir).

    analisis().video(SolicitudVideo(...))          # qué se ve, qué se dice y qué premio aparece en cada segundo
    analisis().documento(SolicitudDocumento(...))  # si el papel se lee y parece auténtico
    analisis().foto(referencia)                    # si se puede publicar y qué texto trae

«propio» es lo normal: videos y fotos los mira el reconocedor de este servidor; los papeles, una persona.
«simulado» dice que todo está bien, así que solo sirve para las pruebas: ni en producción ni en internet se usa. Lo que
nadie midió va en None. Quien consume deja en manos de una persona lo que no tiene respuesta.

Las seguridades van en puntos básicos (8500 = 85 %). Lo que entra (referencias, nombres, texto) y lo que sale nunca se
escribe en registros, eventos ni bitácora: solo se guardan los resultados que explica `revision_automatica`.
"""

from dataclasses import dataclass, field, replace
from typing import Any, Protocol

from app.core.config import obtener_settings


class AnalisisNoDisponible(Exception):
    """No hubo respuesta. Vale la pena volver a intentar."""


# De «no salen armas ni desnudos»: con más que esto es una duda; con esto o menos, se ve claro.
CLARO_PB = 5000


class AnalisisEnCurso(AnalisisNoDisponible):
    """El reconocedor todavía lo está mirando."""


@dataclass(frozen=True)
class PremioEsperado:
    id: str
    nombre: str
    categoria: str | None


@dataclass(frozen=True)
class SolicitudVideo:
    codigo: str
    archivo_ref: str
    texto: str
    duracion_segundos: int
    premios: tuple[PremioEsperado, ...]


@dataclass(frozen=True)
class PremioVisto:
    premio_id: str
    desde: int
    hasta: int
    seguridad_pb: int


@dataclass(frozen=True)
class AnalisisVideo:
    premios: tuple[PremioVisto, ...]
    voz_pb: int | None  # qué tanto se entiende lo que dice. None: no se midió
    sin_promesas_pb: int | None
    solo_adultos_pb: int | None
    sin_violencia_pb: int | None  # ni violencia, ni sexo, ni odio
    transcripcion: str = ""
    texto_en_pantalla: str = ""
    se_ve: str = ""  # lo que más se ve, si no es el premio
    premios_medidos: bool = True  # falso si el premio no se puede reconocer con los ojos (un viaje, dinero)
    habla: bool = True  # falso si nadie habla: no hay nada que entender
    # Por condición del semáforo, qué se encontró y en qué segundo: «Dice «ganas seguro» (0:12).»
    detalles: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class SolicitudDocumento:
    referencia: str
    tipo: str
    datos: dict[str, Any] = field(default_factory=dict, repr=False)


@dataclass(frozen=True)
class AnalisisDocumento:
    legible_pb: int | None
    autentico_pb: int | None


@dataclass(frozen=True)
class AnalisisFoto:
    solo_adultos_pb: int | None
    sin_violencia_pb: int | None  # ni violencia, ni sexo, ni odio
    texto_en_pantalla: str | None = ""  # None: no se leyó
    detalles: dict[str, str] = field(default_factory=dict)


class ProveedorAnalisis(Protocol):
    nombre: str

    def video(self, solicitud: SolicitudVideo) -> AnalisisVideo: ...

    def documento(self, solicitud: SolicitudDocumento) -> AnalisisDocumento: ...

    def foto(self, archivo_ref: str) -> AnalisisFoto: ...


class AnalisisSimulado:
    """Todo se ve bien y cada premio sale en su parte del video, en el orden de la rifa.

    `fijar(clave, …)` cambia la respuesta de un video (por su código) o de un documento (por su referencia); `caido`
    hace que no responda. Así ensayo y pruebas recorren los tres colores sin adivinar."""

    nombre = "simulado"

    def __init__(self) -> None:
        self.caido = False
        self._fijos: dict[str, dict[str, Any]] = {}

    def fijar(self, clave: str, **cambios: Any) -> None:
        self._fijos[clave] = {**self._fijos.get(clave, {}), **cambios}

    def reiniciar(self) -> None:
        self.caido = False
        self._fijos.clear()

    def _exigir(self) -> None:
        if self.caido:
            raise AnalisisNoDisponible("simulado: caído")

    def video(self, solicitud: SolicitudVideo) -> AnalisisVideo:
        self._exigir()
        n = max(len(solicitud.premios), 1)
        parte = solicitud.duracion_segundos / n
        vistos = tuple(
            PremioVisto(p.id, round(i * parte), round((i + 1) * parte), 9600) for i, p in enumerate(solicitud.premios)
        )
        base = AnalisisVideo(vistos, 9400, 9900, 9900, 9990, transcripcion=solicitud.texto)
        return replace(base, **self._fijos.get(solicitud.codigo, {}))

    def documento(self, solicitud: SolicitudDocumento) -> AnalisisDocumento:
        self._exigir()
        return replace(AnalisisDocumento(9500, 9400), **self._fijos.get(solicitud.referencia, {}))

    def foto(self, archivo_ref: str) -> AnalisisFoto:
        self._exigir()
        return replace(AnalisisFoto(9900, 9990), **self._fijos.get(archivo_ref, {}))


class AnalisisPropio:
    """Videos y fotos los mira el reconocedor de este servidor: aquí no hay nada que responder (ver
    `social_contenido/reconocimiento.py` y `social_mensajes/fotos.py`). Los papeles no los mide: van en None."""

    nombre = "propio"

    def video(self, solicitud: SolicitudVideo) -> AnalisisVideo:
        raise AnalisisNoDisponible("Los videos los lee `reconocimiento.analizar`.")

    def documento(self, solicitud: SolicitudDocumento) -> AnalisisDocumento:
        return AnalisisDocumento(None, None)

    def foto(self, archivo_ref: str) -> AnalisisFoto:
        raise AnalisisNoDisponible("Las fotos las mira `fotos.analizar`.")


SIMULADO = AnalisisSimulado()
PROPIO = AnalisisPropio()


def analisis() -> ProveedorAnalisis:
    s = obtener_settings()
    return PROPIO if s.es_produccion or s.ensayo_en_internet or s.analisis == "propio" else SIMULADO
