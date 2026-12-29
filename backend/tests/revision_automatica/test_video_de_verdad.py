"""El semáforo de videos con el reconocedor propio: dice lo que se ve de verdad y no inventa lo que no mide."""

from typing import Any

import pytest
from sqlalchemy import select

from app.core import analisis as core_analisis
from app.core import reloj
from app.modulos.revision_automatica import motor
from app.modulos.revision_automatica.modelos import Accion, Area, Color
from app.modulos.social_contenido import contenido
from app.modulos.social_contenido.modelos import EstadoVideo, Video, VideoContenido
from tests.revision_automatica.test_revision import _con_video, claves, ultima
from tests.social_contenido.test_vision_contenido import _vio


@pytest.fixture(autouse=True)
def _propio(monkeypatch: Any) -> None:
    ajustes = core_analisis.obtener_settings().model_copy(update={"analisis": "propio"})
    monkeypatch.setattr(core_analisis, "obtener_settings", lambda: ajustes)


def _razon(r: Any, clave: str) -> dict[str, Any]:
    return next(c for c in r.condiciones if c["clave"] == clave)


def test_espera_a_que_el_reconocedor_mire_y_no_dice_un_color_antes(cliente, db) -> None:
    *_, video = _con_video(cliente, db)
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    assert (r.color, r.accion) == (None, Accion.PENDIENTE) and r.reintentar_en is not None


def test_el_premio_que_se_ve_cumple_y_lo_que_no_se_mide_lo_mira_una_persona(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    motor.procesar(db)
    _vio(monkeypatch, producto=("moto-urbana", 9700), parte=(0, 20, 9600))
    assert contenido.reconocer_videos(db, 1) == 1  # primero el que espera revisión, antes que el ya publicado
    motor.procesar(db)  # sin esperar el minuto: al terminar de mirar, adelanta el caso
    r = ultima(db, Area.VIDEOS, video.id)
    assert _razon(r, "premio")["color"] == Color.VERDE and _razon(r, "premio")["valor_pb"] == 9600
    assert claves(r) == dict.fromkeys(("voz", "promesas_dichas", "adultos", "violencia"), "amarillo")
    assert "no lo mide" in _razon(r, "voz")["detalle"] and _razon(r, "voz")["valor_pb"] is None
    assert (r.color, r.accion) == (Color.AMARILLO, Accion.A_UNA_PERSONA) and r.sin_analisis is False
    db.expire_all()
    assert db.get(Video, video.id).estado == EstadoVideo.EN_REVISION


def test_si_se_ve_otra_cosa_lo_dice(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    _vio(monkeypatch, otros=[("nevera", 9500)])
    contenido.reconocer_videos(db)
    motor.procesar(db)
    premio = _razon(ultima(db, Area.VIDEOS, video.id), "premio")
    assert premio["color"] == Color.AMARILLO and "Se ve: nevera" in premio["detalle"]


def test_un_telefono_escrito_en_el_video_se_nota(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    _vio(monkeypatch, parte=(0, 20, 9600), letreros="Escríbeme al 300 123 45 67")
    contenido.reconocer_videos(db)
    motor.procesar(db)
    assert claves(ultima(db, Area.VIDEOS, video.id))["contacto_dicho"] == "amarillo"


def test_un_video_que_no_abre_queda_para_una_persona(cliente, db) -> None:
    *_, video = _con_video(cliente, db)
    assert contenido.reconocer_videos(db) == 0  # el archivo de la prueba no es un video
    assert db.scalar(select(VideoContenido.estado)) == "fallo"
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    assert r.color == Color.AMARILLO and claves(r) == {"analisis": "amarillo"} and r.sin_analisis


def test_si_el_reconocedor_se_demora_mucho_no_deja_a_nadie_esperando(cliente, db) -> None:
    from datetime import timedelta

    *_, video = _con_video(cliente, db)
    r = ultima(db, Area.VIDEOS, video.id)
    r.creada_en = reloj.ahora() - timedelta(minutes=16)
    db.commit()
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    assert r.color == Color.AMARILLO and "analisis" in claves(r)
