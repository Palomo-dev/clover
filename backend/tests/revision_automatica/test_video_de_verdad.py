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
from app.modulos.social_contenido.vision import modelo
from app.modulos.social_contenido.vision.cuidado import Cuidado
from tests.fabricas import cabeceras
from tests.revision_automatica.test_revision import _con_video, bien, claves, error, ultima
from tests.social_contenido.ayudas import moderador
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


SE_ENTIENDE = "Hola, les muestro la moto que estamos rifando este mes."


def _revisado(db: Any, video: Any, monkeypatch: Any, **visto: Any) -> Any:
    _vio(monkeypatch, **({"producto": ("moto-urbana", 9700), "parte": (0, 20, 9600)} | visto))
    contenido.reconocer_videos(db)
    motor.procesar(db)
    return ultima(db, Area.VIDEOS, video.id)


def test_un_video_bien_hecho_queda_todo_en_verde(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, dicho=SE_ENTIENDE)
    assert claves(r) == {} and r.color == Color.VERDE


def test_si_se_ve_otro_producto_decide_una_persona_aunque_tambien_salga_el_premio(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, dicho=SE_ENTIENDE, contrario=("moto-deportiva", 7000))
    assert claves(r) == {"premio": "amarillo"} and r.accion == Accion.A_UNA_PERSONA
    assert "moto deportiva" in _razon(r, "premio")["detalle"]


def test_con_el_premio_en_verde_tambien_dice_que_mas_se_ve(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, dicho=SE_ENTIENDE, otros=[("celular-iphone", 9000)])
    assert claves(r) == {} and "También se ve: " in _razon(r, "premio")["detalle"]


def test_si_nadie_habla_lo_dice_y_no_frena(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch)
    assert _razon(r, "voz")["detalle"] == "No habla nadie." and claves(r) == {}


def test_una_promesa_dicha_se_muestra_con_su_segundo(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, dicho="Compra tu boleto hoy y ganas seguro")
    assert claves(r) == {"promesas_dichas": "amarillo"} and r.accion == Accion.A_UNA_PERSONA
    assert _razon(r, "promesas_dichas")["detalle"] == "Dice «ganas seguro» en 0:05."


def test_lo_que_casi_no_se_entiende_lo_oye_una_persona(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, dicho=SE_ENTIENDE, claro=0.7)
    assert claves(r) == {"voz": "amarillo", "promesas_dichas": "amarillo"}


def test_un_telefono_dicho_se_nota(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, dicho="Llámame al tres cero cero, uno dos tres, cuarenta y cinco, sesenta")
    assert claves(r) == {"contacto_dicho": "amarillo"} and "Dice «" in _razon(r, "contacto_dicho")["detalle"]


def test_si_dice_otro_modelo_o_otro_precio_lo_mira_una_persona(cliente, db, monkeypatch) -> None:
    _, _, rifa, video = _con_video(cliente, db)
    assert rifa.nombre_premio == "Moto Yamaha MT-03 2027" and rifa.precio_boleto == 80_000
    r = _revisado(db, video, monkeypatch, dicho="Gánate esta MT 09 y cada boleto vale 50 mil pesos")
    assert claves(r) == {"coincide": "amarillo"} and r.accion == Accion.A_UNA_PERSONA
    assert _razon(r, "coincide")["detalle"] == (
        "Dice «mt 09» en 0:00 y la rifa es «Moto Yamaha MT-03 2027». Dice «$ 50.000» en 0:00 y la rifa es «$ 80.000»."
    )


def test_si_dice_que_juega_otro_dia_de_la_semana_lo_mira_una_persona(cliente, db, monkeypatch) -> None:
    _, _, rifa, video = _con_video(cliente, db)
    otro = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")[
        (reloj.en_zona(rifa.fecha_sorteo).weekday() + 2) % 7
    ]
    r = _revisado(db, video, monkeypatch, dicho=f"Jugamos este {otro} con ustedes")
    assert (
        claves(r) == {"coincide": "amarillo"}
        and f"«este {otro}".replace("é", "e").replace("á", "a") in (_razon(r, "coincide")["detalle"])
    )


def test_si_el_premio_sale_un_solo_momento_lo_dice(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, dicho=SE_ENTIENDE, un_momento=True)
    assert claves(r) == {"premio": "amarillo"} and r.accion == Accion.A_UNA_PERSONA
    assert "Solo se ve en un momento del video." in _razon(r, "premio")["detalle"]


def test_un_menor_lo_mira_una_persona_y_un_arma_lo_frena(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, cuidado=Cuidado(4000, 9950, (3, 7), (), ()))
    assert claves(r) == {"adultos": "amarillo"}
    assert _razon(r, "adultos")["detalle"] == "Parece que sale un menor de edad en 0:03 y 0:07."

    *_, otro = _con_video(cliente, db)
    r = _revisado(db, otro, monkeypatch, cuidado=Cuidado(9900, 1000, (), (), (5,)))
    assert claves(r) == {"violencia": "rojo"} and r.accion == Accion.FRENADA
    assert _razon(r, "violencia")["detalle"] == "Parece que sale un arma en 0:05."


def test_una_duda_de_desnudo_no_frena_y_dice_donde_mirar(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    r = _revisado(db, video, monkeypatch, cuidado=Cuidado(9900, 8000, (), (4, 6), ()))
    assert claves(r) == {"violencia": "amarillo"} and r.accion == Accion.A_UNA_PERSONA
    assert _razon(r, "violencia")["detalle"] == "No es claro si sale un desnudo en 0:04 y 0:06. Míralo."


def test_si_lo_vuelve_a_mirar_y_ya_no_ve_nada_deja_de_estar_frenado(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    assert _revisado(db, video, monkeypatch, cuidado=Cuidado(9900, 1000, (), (5,), ())).accion == Accion.FRENADA
    monkeypatch.setattr(modelo, "VERSION", modelo.VERSION + 1)
    r = _revisado(db, video, monkeypatch, cuidado=Cuidado(9900, 9950, (), (), ()))
    assert "violencia" not in claves(r) and r.accion != Accion.FRENADA


def test_lo_frenado_se_aprueba_eligiendo_el_motivo(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    _revisado(db, video, monkeypatch, cuidado=Cuidado(9900, 1000, (), (), (5,)))
    _, t = moderador(db)
    url = f"/admin/videos/{video.codigo}/aprobacion"
    for cuerpo, falta in (
        ({}, "REVISION_FRENADA"),
        ({"motivo_detalle": "está bien"}, "REVISION_FRENADA"),
        ({"motivo_codigo": "otro", "motivo_detalle": "está bien"}, "MOTIVO_REQUERIDO"),
    ):
        error(cliente.post(url, headers=cabeceras(t), json=cuerpo), 422, falta)
    si = {"motivo_codigo": "asistente_equivoco", "motivo_detalle": "está bien"}
    bien(cliente.post(url, headers=cabeceras(t), json=si))
    db.expire_all()
    v = db.get(Video, video.id)
    assert v.estado == EstadoVideo.PUBLICADO
    assert v.motivo_aprobacion["codigo"] == "asistente_equivoco" and v.motivo_aprobacion["detalle"] == "está bien"


def test_quien_revisa_ve_lo_que_se_dijo_por_segundos(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    _revisado(db, video, monkeypatch, dicho="Compra hoy y ganas seguro", pantalla=[(2, "Todos ganan")])
    _, t = moderador(db)
    d = cliente.get(f"/admin/videos/{video.codigo}", headers=cabeceras(t)).json()
    assert d["voz"]["habla"] is True
    [linea] = d["transcripcion_lineas"]
    assert [x["hallazgo"] for x in linea["trozos"]] == [None, "promesa"]
    assert d["letreros"] == [{"inicio": 2, "fin": 2, "texto": "Todos ganan", "hallazgo": "promesa"}]


def test_si_el_sonido_no_se_pudo_oir_lo_mira_una_persona(cliente, db, monkeypatch) -> None:
    *_, video = _con_video(cliente, db)
    motor.procesar(db)
    _vio(monkeypatch, producto=("moto-urbana", 9700), parte=(0, 20, 9600), sin_oir=True)
    assert contenido.reconocer_videos(db, 1) == 1  # primero el que espera revisión, antes que el ya publicado
    motor.procesar(db)  # sin esperar el minuto: al terminar de mirar, adelanta el caso
    r = ultima(db, Area.VIDEOS, video.id)
    assert _razon(r, "premio")["color"] == Color.VERDE and _razon(r, "premio")["valor_pb"] == 9600
    assert claves(r) == dict.fromkeys(("voz", "promesas_dichas"), "amarillo")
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
