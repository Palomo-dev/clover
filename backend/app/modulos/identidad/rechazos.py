"""Por qué no sirve una foto, dicho de forma que la persona sepa qué hacer. Un solo código para la app:
`DOCUMENTO_NO_SIRVE`, con el motivo, el lado y el título en `detalles`."""

from enum import StrEnum
from typing import NoReturn

from app.core.errores import ErrorClover


class Lado(StrEnum):
    FRENTE = "frente"
    RESPALDO = "respaldo"


class Motivo(StrEnum):
    NO_ES_CEDULA = "no_es_cedula"
    OTRO_DOCUMENTO = "otro_documento"
    LADO_EQUIVOCADO = "lado_equivocado"
    BORROSA = "borrosa"
    OSCURA = "oscura"
    REFLEJO = "reflejo"
    INCOMPLETA = "incompleta"
    FOTOCOPIA = "fotocopia"
    SIN_FOTO = "sin_foto"
    LADOS_DISTINTOS = "lados_distintos"
    VENCIDA = "vencida"
    FALTA_RESPALDO = "falta_respaldo"


_TEXTOS: dict[Motivo, tuple[str, str]] = {
    Motivo.NO_ES_CEDULA: (
        "No vemos una cédula",
        "Pon tu cédula colombiana dentro del marco, espera a que enfoque y toma la foto otra vez.",
    ),
    Motivo.OTRO_DOCUMENTO: ("Ese es otro documento", "Necesitamos tu cédula de ciudadanía o de extranjería."),
    Motivo.LADO_EQUIVOCADO: ("Ese es el otro lado", "Voltea la cédula y toma la foto otra vez."),
    Motivo.BORROSA: ("La foto quedó borrosa", "Apoya la cédula en una mesa, espera a que enfoque y repite la foto."),
    Motivo.OSCURA: ("Hay muy poca luz", "Busca un lugar más claro o prende la linterna y repite la foto."),
    Motivo.REFLEJO: ("Un reflejo tapa los datos", "Apaga la linterna o mueve la cédula hasta que no brille."),
    Motivo.INCOMPLETA: (
        "No alcanzamos a leer todos los datos",
        "Acerca la cédula hasta que llene el marco, sin cortar los bordes, y repite la foto.",
    ),
    Motivo.FOTOCOPIA: ("Parece una fotocopia", "Necesitamos la foto de tu cédula original, no de una copia."),
    Motivo.SIN_FOTO: ("No se ve la foto de la cédula", "Quita el dedo o lo que la tape y repite la foto."),
    Motivo.LADOS_DISTINTOS: (
        "Los dos lados no son de la misma cédula",
        "El número del frente no coincide con el del respaldo. Toma las dos fotos de tu cédula otra vez.",
    ),
    Motivo.VENCIDA: ("Tu cédula está vencida", "Renuévala para poder seguir."),
    Motivo.FALTA_RESPALDO: ("Falta el respaldo", "Toma también la foto del otro lado de tu cédula."),
}


def rechazar(motivo: Motivo, lado: Lado | None, detalle: str | None = None) -> NoReturn:
    titulo, que_hacer = _TEXTOS[motivo]
    if motivo == Motivo.LADO_EQUIVOCADO and lado:
        que_hacer = f"Ahora necesitamos {'el frente, el lado de tu foto' if lado == Lado.FRENTE else 'el respaldo'}."
    raise ErrorClover(
        "DOCUMENTO_NO_SIRVE",
        f"{titulo}. {detalle or que_hacer}",
        422,
        detalles={"motivo": str(motivo), "lado": str(lado) if lado else None, "titulo": titulo},
    )
