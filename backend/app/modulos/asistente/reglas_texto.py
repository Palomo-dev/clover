"""Cifras de reglas que el asistente dice o muestra, SIEMPRE leídas de los parámetros (pueden cambiar) y del nivel de
garantías con que se envían las rifas nuevas.

Nada de «40 %», «+18», «10 minutos» ni «10 MB» escrito a mano: la prueba `test_coljuegos.py` cambia los parámetros y
revisa que los textos sigan al valor nuevo.
"""

from sqlalchemy.orm import Session

from app.core.dinero import formato_pb
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos import tipos
from app.modulos.catalogo import niveles
from app.modulos.catalogo import servicio as catalogo

from . import textos


def edad_minima(db: Session) -> int:
    return int(catalogo.parametros(db).edad_minima)


def juego_responsable(db: Session) -> str:
    return textos.juego_responsable(edad_minima(db))


def premio_minimo(db: Session) -> str:
    """«40 %» desde el premio mínimo del nivel con que se envían las rifas nuevas."""
    return formato_pb(niveles.parametros_vigentes(db).premio_minimo_pb)


def inicio_rifador(db: Session) -> list[str]:
    return textos.inicio_rifador(premio_minimo(db))


def tope_mb(proposito: str) -> int:
    """Tamaño máximo de un archivo de ese propósito, en MB (tabla de límites del módulo de archivos)."""
    return archivos.limite_de(proposito).tamano_maximo // tipos.MB
