"""La capa que entrenó Clover encima del modelo abierto: que sea la del catálogo y que sus cuentas den lo mismo."""

import numpy as np

from app.modulos.social_contenido.vision import catalogo, modelo


def test_la_capa_tiene_los_productos_del_catalogo() -> None:
    codigos = [*(p.codigo for p in catalogo.visibles()), "ninguno"]
    assert modelo._capa()["productos"].tolist() == codigos and modelo.al_dia()


def test_si_cambia_el_catalogo_avisa_que_hay_que_entrenar_otra_vez(monkeypatch) -> None:
    monkeypatch.setattr(modelo, "_capa", lambda: {"productos": np.array(["otro"])})
    assert not modelo.al_dia()


def test_una_capa_que_no_sabe_nada_deja_lo_que_dicen_las_frases() -> None:
    e = modelo._frases()[0][:5]
    ancho, clases = e.shape[1], len(catalogo.visibles()) + 1
    vacia = {
        "frases": np.ones(1),
        "base": np.zeros(clases),
        "directa": np.zeros((ancho, clases)),
        "entrada": np.zeros((ancho, 4)),
        "umbral": np.zeros(4),
        "salida": np.zeros((4, clases)),
    }
    assert np.allclose(modelo.con_capa(e, vacia), modelo.por_frases(e))


def test_la_capa_cambia_lo_que_dicen_las_frases_y_cada_foto_da_una_fila() -> None:
    e = modelo._frases()[0][:5]
    puntos = modelo.productos(e)
    assert puntos.shape == (5, len(catalogo.visibles()) + 1) and np.isfinite(puntos).all()
    assert not np.allclose(puntos * modelo.FUERZA, modelo.por_frases(e))
    assert np.allclose(modelo.proporciones(puntos).sum(axis=1), 1)
