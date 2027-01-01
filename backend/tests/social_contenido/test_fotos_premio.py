"""El video se compara con las fotos del premio que ya aprobó una persona."""

from typing import Any

import cv2
import numpy as np
from sqlalchemy import delete, select

from app.core import reloj
from app.modulos.rifas.modelos import EstadoPremio, EvidenciaRifa, PremioRifa, TipoEvidencia
from app.modulos.social_contenido import contenido
from app.modulos.social_contenido.modelos import VideoPremio
from app.modulos.social_contenido.vision import fotos_premio, modelo
from tests.fabricas import crear_rifador
from tests.social_contenido.ayudas import rifa_en_venta, subir_archivo, video_directo
from tests.social_contenido.test_vision_contenido import _vio

SEGUNDOS = np.arange(12) * 2.5 + 1.25


def _filas(*parecidos: float) -> np.ndarray:
    """Una foto por parecido con `EJE`, todas de largo 1."""
    p = np.array(parecidos, np.float32)
    e = np.zeros((len(p), modelo.LARGO), np.float32)
    e[:, 0], e[:, 1] = p, np.sqrt(1 - p**2)
    return e


EJE = _filas(1.0)


def test_dice_que_es_el_premio_y_en_que_segundos_sale() -> None:
    video = _filas(*[0.45] * 3, *[0.8] * 5, *[0.45] * 4)
    desde, hasta, seguridad = fotos_premio.comparar(video, SEGUNDOS, 30, {"a": EJE})["a"]
    assert (desde, hasta) == (8, 20) and seguridad == 9800


def test_si_no_se_parece_no_dice_nada_y_con_poco_parecido_no_alcanza() -> None:
    assert fotos_premio.comparar(_filas(*[0.5] * 12), SEGUNDOS, 30, {"a": EJE}) == {}
    poco = fotos_premio.comparar(_filas(*[0.45] * 9, *[0.64] * 3), SEGUNDOS, 30, {"a": EJE})
    assert 6500 < poco["a"][2] < 8000


def test_una_sola_foto_parecida_no_basta() -> None:
    """Un afiche del premio que pasa un momento no es un video del premio."""
    assert fotos_premio.comparar(_filas(0.95, *[0.45] * 11), SEGUNDOS, 30, {"a": EJE}).get("a", (0, 0, 0))[2] < 6500


def test_dos_premios_que_se_ven_iguales_no_se_separan_pero_los_demas_si() -> None:
    otro = np.zeros((1, modelo.LARGO), np.float32)
    otro[0, 2] = 1
    video = np.concatenate([_filas(*[0.9] * 6), np.repeat(otro, 6, axis=0)])
    salida = fotos_premio.comparar(video, SEGUNDOS, 30, {"a": EJE, "b": _filas(0.95), "c": otro})
    assert set(salida) == {"c"} and salida["c"][:2] == (15, 30)


def test_la_nota_sube_con_el_parecido_y_nunca_es_total() -> None:
    notas = [fotos_premio._pb(x) for x in np.arange(0.3, 1.0, 0.01)]
    assert notas == sorted(notas) and notas[0] == 0 and notas[-1] == 9800


def _con_foto(cliente: Any, db: Any, aprobado: bool = True) -> tuple[Any, Any]:
    rifador, token = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, nombre="Guitarra de concierto", categoria="Otros")
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    premio.estado = EstadoPremio.APROBADO if aprobado else EstadoPremio.POR_REVISAR
    png = cv2.imencode(".png", np.full((80, 60, 3), 120, np.uint8))[1].tobytes()
    ref = subir_archivo(cliente, token, png, proposito="foto_premio", nombre="guitarra.png")
    db.execute(delete(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == TipoEvidencia.FOTO))
    db.add(
        EvidenciaRifa(
            rifa_id=rifa.id,
            premio_id=premio.id,
            tipo=TipoEvidencia.FOTO,
            archivo_ref=ref,
            orden=0,
            creada_en=reloj.ahora(),
        )
    )
    db.commit()
    return video_directo(db, rifa), premio


def _ve(monkeypatch: Any, parecido: float) -> None:
    monkeypatch.setattr(modelo, "convertir", lambda fotos: np.repeat(EJE, len(fotos), axis=0))
    _vio(monkeypatch, e=_filas(*[parecido] * 12), segundos_e=tuple(SEGUNDOS))


def _parte(db: Any, video: Any) -> Any:
    db.expire_all()
    return db.scalar(select(VideoPremio).where(VideoPremio.video_id == video.id))


def test_reconoce_un_premio_que_no_esta_en_el_catalogo(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.8)
    assert contenido.reconocer_videos(db) == 1
    p = _parte(db, video)
    assert (p.desde, p.hasta, p.seguridad_pb, p.estado) == (0, 30, 9800, "reconocido")


def test_si_el_video_muestra_otra_cosa_lo_confirma_una_persona(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.5)
    contenido.reconocer_videos(db)
    assert _parte(db, video).estado == "por_confirmar"


def test_las_fotos_que_nadie_ha_aprobado_no_cuentan(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db, aprobado=False)
    _ve(monkeypatch, 0.9)
    contenido.reconocer_videos(db)
    assert _parte(db, video).estado == "por_confirmar"


def test_si_la_foto_ya_no_esta_el_video_se_mira_igual(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.9)

    def perdida(_: Any) -> Any:
        raise FileNotFoundError

    monkeypatch.setattr(contenido.archivos, "abrir", perdida)
    assert contenido.reconocer_videos(db) == 1
    assert _parte(db, video).estado == "por_confirmar"
