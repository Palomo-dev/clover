"""La verificación completa: la cédula se lee de verdad, el número es el de la cuenta y el rostro es el de la cédula.

La usan la entrega del premio y el alta de rifadores. No está certificada ni consulta a la Registraduría: por eso lo
dudoso siempre lo mira una persona, y solo se aprueba solo lo que está claro.
"""

from dataclasses import dataclass, field
from datetime import date

import numpy as np
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.identidad import imagen, lectura, rostro, vida
from app.modulos.identidad.cedula import Cedula
from app.modulos.identidad.imagen import Foto

# Las fotos de las cédulas son viejas y pequeñas: el corte de OpenCV (0,363) queda como duda, no como aprobación.
ES_LA_PERSONA = 0.40
NO_ES_LA_PERSONA = 0.22
VIDA_CLARA_PB = 8500
VIDA_DE_PANTALLA_PB = 6500


@dataclass(frozen=True)
class Fotos:
    frente: bytes = field(repr=False)
    respaldo: bytes = field(repr=False)
    selfie: bytes | None = field(repr=False)
    vida_pb: int | None  # None: la selfie no salió de una prueba de vida


@dataclass(frozen=True)
class Resultado:
    resultado: str  # aprobada | en_revision | rechazada
    motivo: str | None
    cedula: Cedula = field(repr=False)
    numero_coincide: bool | None = None
    rostro_pb: int | None = None
    vida_pb: int | None = None
    patron: np.ndarray | None = field(default=None, repr=False)  # el de la selfie, si estaba en vivo


def _solo_letras(numero: str | None) -> str:
    return "".join(c for c in (numero or "").upper() if c.isalnum()).lstrip("0")


def juntar(db: Session, usuario: Usuario, frente: str, respaldo: str, selfie: str | None) -> Fotos:
    def leer(referencia: str) -> bytes:
        # Con el lector propio no se aceptan textos de prueba: sin archivo no hay nada que mirar.
        if archivos.validar_referencia(db, referencia, usuario.id, {PropositoArchivo.IDENTIDAD}) is None:
            raise ErrorClover("ARCHIVO_INVALIDO", "Sube las fotos antes de enviarlas.", 422)
        _, contenido = archivos.abrir_contenido(db, usuario, referencia)
        with contenido:
            return contenido.read()

    return Fotos(
        leer(frente),
        leer(respaldo),
        leer(selfie) if selfie else None,
        vida.nota_de(db, usuario, selfie) if selfie else None,
    )


def _parecido(cedula: Cedula, foto: Foto, vistos: list[rostro.Rostro]) -> float | None:
    impresos = rostro.caras(cedula.retrato, 0.6) if cedula.retrato is not None else []
    if not vistos or not impresos or cedula.retrato is None:
        return None
    return rostro.semejanza(cedula.retrato, impresos[0], foto, vistos[0])


def verificar(fotos: Fotos, numero_esperado: str | None, hoy: date) -> Resultado:
    """Lanza `DOCUMENTO_NO_SIRVE` si las fotos de la cédula no sirven: eso se arregla repitiéndolas."""
    cedula = lectura.leer([fotos.frente, fotos.respaldo], hoy)
    coincide = None
    if numero_esperado:
        coincide = _solo_letras(cedula.numero) == _solo_letras(numero_esperado)
    if coincide is False:
        return Resultado("rechazada", "cedula_no_coincide", cedula, False)
    if fotos.selfie is None:
        return Resultado("en_revision", None, cedula, coincide)
    if fotos.vida_pb is None:
        return Resultado("rechazada", "prueba_de_vida", cedula, coincide)
    foto = imagen.abrir(fotos.selfie)
    vistos = rostro.caras(foto, 0.6)
    parecido = _parecido(cedula, foto, vistos)
    rostro_pb = rostro.puntos(parecido, rostro.ESCALA_PARECIDO) if parecido is not None else 0
    if fotos.vida_pb < VIDA_DE_PANTALLA_PB:
        resultado, motivo = "rechazada", "foto_de_pantalla"
    elif parecido is not None and parecido < NO_ES_LA_PERSONA:
        resultado, motivo = "rechazada", "selfie_no_coincide"
    elif parecido is not None and parecido >= ES_LA_PERSONA and fotos.vida_pb >= VIDA_CLARA_PB:
        resultado, motivo = "aprobada", None
    else:
        resultado, motivo = "en_revision", None
    # La foto de una pantalla puede ser la cara de otra persona: de esa no se saca nada.
    patron = rostro.patron(foto, vistos[0]) if vistos and fotos.vida_pb >= VIDA_DE_PANTALLA_PB else None
    return Resultado(resultado, motivo, cedula, coincide, rostro_pb, fotos.vida_pb, patron)
