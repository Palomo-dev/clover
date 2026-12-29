"""Declaración del módulo «identidad»: lector propio de la cédula, prueba de vida y comparación del rostro."""

import threading

import structlog

from app.core import eventos
from app.core.config import obtener_settings
from app.core.modulos import Modulo
from app.modulos.identidad import caras_repetidas, fotos, repetidas, rutas, vida

_preparado = threading.Event()


def _calentar() -> None:
    """Abre los modelos en segundo plano para que la primera persona no espere."""
    from app.modulos.identidad import rostro, texto

    try:
        texto.preparar()
        rostro.preparar()
    except Exception as exc:  # pragma: no cover  (la API sigue; el error real saldrá al leer)
        structlog.get_logger("clover.identidad").error("modelos_no_abren", error=type(exc).__name__)


def _al_iniciar() -> None:
    eventos.suscribir("usuario.cuenta_eliminada", caras_repetidas.al_eliminar_cuenta)
    eventos.suscribir("usuario.cuenta_eliminada", repetidas.al_eliminar_cuenta)
    s = obtener_settings()
    if "propio" in (s.lector_documento, s.identidad) and not _preparado.is_set():
        _preparado.set()
        threading.Thread(target=_calentar, name="identidad-modelos", daemon=True).start()


MODULO = Modulo(
    nombre="identidad",
    descripcion="Lee la cédula, rechaza lo que no lo es y compara el rostro, en el servidor de Clover",
    routers=[rutas.router],
    trabajos={"vencer_pruebas_de_vida": vida.trabajo_vencer, "borrar_fotos_de_identidad": fotos.trabajo_borrar},
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("Registro · C13 · R3", "POST", "/identidad/documento/lado", "¿Sirve esta foto de la cédula?"),
        ("C13 · R3", "POST", "/identidad/rostro", "Empezar la prueba de vida"),
        ("C13 · R3", "POST", "/identidad/rostro/{prueba_id}/pasos", "Mandar la foto de un paso"),
    ],
)
