"""Aprender de lo que corrige el panel, sin dañar lo que ya sabía y sin creerle a la suerte."""

import uuid
from contextlib import nullcontext
from datetime import timedelta
from typing import Any

import numpy as np
import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifas.modelos import PremioRifa
from app.modulos.social_contenido import contenido, correcciones
from app.modulos.social_contenido.modelos import AjusteVision, PremioDetalle, VideoContenido, VideoPremio
from app.modulos.social_contenido.vision import catalogo, copias, modelo
from tests.social_contenido.ayudas import moderador
from tests.social_contenido.test_gustos import _video

COLUMNAS = {p.codigo: i for i, p in enumerate(catalogo.visibles())}


def _ejemplos(n: int, corrido: float = 0.0, semilla: int = 0) -> correcciones.Ejemplos:
    """Las fotos del examen fijo, movidas todas hacia el mismo lado: como si vinieran de otra cámara."""
    r = np.random.default_rng(semilla)
    todo = correcciones._fijo()
    i = r.permutation(len(todo.producto))[:n]
    lado = np.random.default_rng(9).normal(0, 1, modelo.LARGO)
    e = todo.fotos[i] + corrido * lado / np.linalg.norm(lado)
    e = (e / np.linalg.norm(e, axis=1, keepdims=True)).astype(np.float32)
    return correcciones.Ejemplos(e, np.arange(n), todo.producto[i], todo.categoria[i], r.integers(40, size=n))


def test_aprende_de_un_error_que_se_repite_y_no_dana_lo_que_sabia() -> None:
    ej = _ejemplos(400, corrido=0.9)
    nota = correcciones.examinar(ej, correcciones.aprender(ej))
    assert nota.sirve and nota.nota > nota.nota_de_hoy + 0.02 and nota.fijo >= nota.fijo_de_hoy


def test_un_panel_que_responde_al_azar_no_lo_cambia() -> None:
    ej = _ejemplos(400)
    r = np.random.default_rng(1)
    suyas = np.array([p.categoria for p in catalogo.visibles()])
    azar = np.array([r.choice(np.flatnonzero(suyas == c)) for c in ej.categoria])
    ej = correcciones.Ejemplos(ej.fotos, ej.video, azar, ej.categoria, ej.rifador)
    assert not correcciones.examinar(ej, correcciones.aprender(ej)).sirve


def test_con_pocos_videos_o_pocos_rifadores_no_se_enciende() -> None:
    ej = _ejemplos(correcciones.MINIMO_VIDEOS - 1, corrido=0.9)
    assert not correcciones.examinar(ej, correcciones.aprender(ej)).sirve
    ej = _ejemplos(300, corrido=0.9)
    pocos = correcciones.Ejemplos(ej.fotos, ej.video, ej.producto, ej.categoria, ej.rifador % 5)
    assert not correcciones.examinar(pocos, correcciones.aprender(pocos)).sirve


@pytest.mark.parametrize(
    ("gana", "pierde", "suerte"), [(0, 0, 1.0), (1, 0, 0.5), (10, 0, 1 / 1024), (5, 5, 638 / 1024)]
)
def test_cuanto_es_suerte(gana, pierde, suerte) -> None:
    assert correcciones._por_suerte(gana, pierde) == pytest.approx(suerte)


def test_el_ajuste_solo_cuenta_mientras_se_usa() -> None:
    e = correcciones._fijo().fotos[:3]
    antes = modelo.productos(e)
    ajuste = np.ones((modelo.LARGO, antes.shape[1]), np.float32)
    with modelo.con_ajuste(ajuste):
        assert not np.allclose(modelo.productos(e), antes)
    assert np.array_equal(modelo.productos(e), antes)


def _revisado(db: Any, producto: str, aparece: bool = True) -> Any:
    video = _video(db, categoria="Celulares")
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == video.rifa_id))
    e = np.random.default_rng(0).normal(0, 1, (12, modelo.LARGO))
    db.merge(
        VideoContenido(video_id=video.id, estado="listo", version=modelo.VERSION, vector_cuadros=copias.empacar(e))
    )
    db.merge(
        PremioDetalle(
            premio_id=premio.id, producto=producto, producto_origen="persona", huella="x", actualizado_en=reloj.ahora()
        )
    )
    db.merge(
        VideoPremio(
            video_id=video.id,
            premio_id=premio.id,
            desde=0 if aparece else None,
            hasta=2 if aparece else None,
            estado="confirmado" if aparece else "no_aparece",
            revisado_por=moderador(db)[0].id,
            revisado_en=reloj.ahora(),
        )
    )
    db.commit()
    return video


def test_trae_lo_que_dijo_una_persona(db) -> None:
    assert correcciones.traer(db) is None
    _revisado(db, "celular-iphone")
    _revisado(db, "celular-android", aparece=False)
    _video(db, categoria="Celulares")  # nadie lo ha revisado
    ej = correcciones.traer(db)
    assert sorted(ej.producto) == sorted([COLUMNAS["celular-iphone"], len(COLUMNAS)])
    assert set(ej.categoria) == {"celulares"} and len(set(ej.rifador)) == 2
    assert np.bincount(ej.video).max() <= correcciones.FOTOS


def _encender(db: Any, si: bool = True) -> None:
    db.get(Parametro, "soc_revisor_usa_correcciones").valor = si
    db.commit()


def _fila(sirve: bool, hace: int = 0, version: int = modelo.VERSION) -> AjusteVision:
    return AjusteVision(
        id=uuid.uuid4(),
        aprendido_en=reloj.ahora() - timedelta(hours=hace),
        version=version,
        ajuste=np.ones((modelo.LARGO, len(COLUMNAS) + 1), np.float16).tobytes(),
        sirve=sirve,
        nota=0.9,
        nota_de_hoy=0.8,
        examen_fijo=0.97,
        examen_fijo_de_hoy=0.97,
        videos=100,
    )


def test_de_fabrica_aprende_y_se_califica_pero_no_se_usa(db) -> None:
    db.add(_fila(True))
    db.commit()
    assert correcciones.listo(db) is None
    _encender(db)
    assert correcciones.listo(db) is not None
    _encender(db, False)
    assert correcciones.listo(db) is None


def test_solo_se_usa_el_ultimo_y_si_paso_los_examenes(db) -> None:
    _encender(db)
    assert correcciones.listo(db) is None
    db.add(_fila(True, hace=24))
    db.commit()
    assert correcciones.listo(db).shape == (modelo.LARGO, len(COLUMNAS) + 1)
    db.add(_fila(False))
    db.commit()
    assert correcciones.listo(db) is None


def test_lo_aprendido_con_otro_modelo_no_sirve(db) -> None:
    _encender(db)
    db.add(_fila(True, version=modelo.VERSION - 1))
    db.commit()
    assert correcciones.listo(db) is None


@pytest.mark.parametrize("encendido", [True, False])
def test_el_trabajo_mira_los_videos_con_lo_aprendido_solo_si_esta_encendido(db, monkeypatch, encendido) -> None:
    _encender(db, encendido)
    db.add(_fila(True))
    db.commit()
    _video(db, categoria="Celulares")
    vistos = []

    def mirar(*_: Any) -> Any:
        vistos.append(modelo._ajuste.get())
        raise contenido.cuadros.VideoNoAbre("prueba")

    monkeypatch.setattr(contenido, "_abrir", lambda *_: nullcontext())
    monkeypatch.setattr(contenido, "_mirar", mirar)
    contenido.reconocer_videos(db)
    assert vistos and all((a is not None) == encendido for a in vistos) and modelo._ajuste.get() is None


def test_aprende_una_vez_por_noche_y_solo_si_hay_algo_nuevo(db, monkeypatch) -> None:
    noche = reloj.ahora().astimezone(reloj.ZONA_NEGOCIO).replace(hour=3)
    monkeypatch.setattr(reloj, "ahora", lambda: noche)
    monkeypatch.setattr(correcciones, "MINIMO_VIDEOS", 1)
    assert correcciones.aprender_de_noche(db) == 0
    _revisado(db, "celular-iphone")
    assert correcciones.aprender_de_noche(db) == 1
    assert correcciones.aprender_de_noche(db) == 0  # ya aprendió esta noche
    monkeypatch.setattr(reloj, "ahora", lambda: noche + timedelta(days=1))
    assert correcciones.aprender_de_noche(db) == 0  # nadie corrigió nada más
    monkeypatch.setattr(reloj, "ahora", lambda: noche + timedelta(days=1, hours=6))
    assert correcciones.aprender_de_noche(db) == 0
    assert db.scalar(select(func.count()).select_from(AjusteVision)) == 1
    assert correcciones.listo(db) is None  # con un solo video no pasa el examen
