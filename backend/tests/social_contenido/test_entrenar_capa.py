"""El entrenador de la capa: aprende, no se copia del examen y al ajustar la seguridad no cambia de respuesta."""

import numpy as np

from app.modulos.social_contenido.vision import modelo
from scripts import entrenar_capa_vision as entrenador


def _banco(semilla: int, cuantas: int = 40) -> tuple[np.ndarray, np.ndarray]:
    """Tres motos inventadas: cada una cerca de su propio punto."""
    ancho = modelo._frases()[0].shape[1]
    centros = np.random.default_rng(7).normal(0, 1, (3, ancho))
    y = np.repeat(np.arange(3), cuantas)
    e = centros[y] + np.random.default_rng(semilla).normal(0, 0.8, (len(y), ancho))
    return (e / np.linalg.norm(e, axis=1, keepdims=True)).astype(np.float32), y


def test_aprende_a_separar_y_ajustar_no_cambia_la_respuesta() -> None:
    e, y = _banco(1, 200)
    nuevas, verdad = _banco(2)
    red = entrenador.entrenar(e, y, ocultas=8, vueltas=8)
    puntos = modelo.con_capa(nuevas, red)
    assert (puntos.argmax(axis=1) == verdad).all()
    ajustada = modelo.con_capa(nuevas, entrenador.ajustar(red, [(nuevas, verdad)]))
    assert (ajustada.argmax(axis=1) == puntos.argmax(axis=1)).all()
    assert entrenador._falla(ajustada, verdad) <= entrenador._falla(puntos, verdad) + 1e-6


def test_saca_del_banco_las_fotos_del_examen(monkeypatch) -> None:
    e, y = _banco(1)
    monkeypatch.setattr(modelo, "por_frases", lambda fotos: np.eye(len(entrenador.CLASES))[y[: len(fotos)]] * 50)
    sirve = entrenador.limpiar(e, y, e[:5])
    assert not sirve[:5].any() and sirve[5:].all()


def test_una_foto_estropeada_sigue_siendo_una_foto() -> None:
    foto = np.random.default_rng(3).integers(0, 255, (240, 320, 3), np.uint8)
    otra = entrenador._estropear(foto, np.random.default_rng(1))
    assert otra.ndim == 3 and otra.dtype == np.uint8 and min(otra.shape[:2]) > 100
