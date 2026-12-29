"""El video que el rifador sube con su premio: lo ve quien revisa y, ya publicada la rifa, cualquiera."""

from pathlib import Path
from typing import Any

import pytest

from app.modulos.acceso.modelos import Rol
from app.modulos.archivos.modelos import Archivo
from app.modulos.rifas import video_premio
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, Rifa, TipoEvidencia
from tests.fabricas import cabeceras, crear_usuario
from tests.social_contenido.ayudas import MP4, escenario, subir_archivo
from tests.social_contenido.test_conversion import grabar


def con_video(cliente: Any, db: Any, contenido: bytes, estado: str = EstadoRifa.EN_VENTA) -> tuple[str, Rifa, str]:
    _, token, rifa = escenario(db)
    ref = subir_archivo(cliente, token, contenido, "video_premio", "premio.mp4")
    db.add(EvidenciaRifa(rifa_id=rifa.id, tipo=TipoEvidencia.VIDEO, archivo_ref=ref, orden=0))
    rifa.estado = estado
    db.commit()
    return token, rifa, ref


def evidencia(db: Any, rifa: Rifa) -> EvidenciaRifa:
    db.expire_all()
    ev = db.query(EvidenciaRifa).filter_by(rifa_id=rifa.id, tipo="video").one()
    assert isinstance(ev, EvidenciaRifa)
    return ev


def en_el_panel(cliente: Any, db: Any, rifa: Rifa) -> Any:
    _, token = crear_usuario(db, (Rol.OPERACIONES,))
    r = cliente.get(f"/admin/rifas/{rifa.codigo}", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    return token, r.json()["premio"]["video_revision"]


def test_se_ve_en_la_ficha_cuando_esta_listo(cliente: Any, db: Any, tmp_path: Path) -> None:
    _, rifa, original = con_video(
        cliente, db, grabar(tmp_path, "540x960", 2, "-metadata", "location=+04.7110-074.0721/")
    )
    ficha, video = f"/rifas/{rifa.codigo}", f"/rifas/{rifa.codigo}/video"
    assert cliente.get(ficha).json()["video_premio"] is None  # todavía se está preparando
    assert cliente.get(video).json()["error"]["codigo"] == "VIDEO_NO_ENCONTRADO"

    assert video_premio.convertir_pendientes(db) == 1
    assert video_premio.convertir_pendientes(db) == 0
    assert cliente.get(ficha).json()["video_premio"] == {
        "url": video,
        "portada_url": f"{video}/portada",
        "duracion_segundos": 2,
    }
    todo = cliente.get(video)
    assert todo.status_code == 200 and todo.headers["content-type"] == "video/mp4"
    assert b"+04.7110" not in todo.content  # sin el lugar donde se grabó
    parte = cliente.get(video, headers={"Range": "bytes=0-9"})
    assert parte.status_code == 206 and parte.content == todo.content[:10]
    assert cliente.get(f"{video}/portada").headers["content-type"] == "image/webp"  # la liviana, sin la original
    ev = evidencia(db, rifa)
    assert ev.archivo_ref == original and db.query(Archivo).filter_by(referencia=original).one().eliminado_en is None


@pytest.mark.parametrize("estado", [EstadoRifa.EN_REVISION, EstadoRifa.APROBADA])
def test_antes_de_publicarse_solo_lo_ve_el_equipo(cliente: Any, db: Any, tmp_path: Path, estado: str) -> None:
    _, rifa, _ = con_video(cliente, db, grabar(tmp_path, "360x640", 1), estado)
    assert en_el_panel(cliente, db, rifa)[1]["estado"] == "preparando"
    assert video_premio.convertir_pendientes(db) == 1
    token, visto = en_el_panel(cliente, db, rifa)
    assert visto["estado"] == "listo" and visto["duracion_segundos"] == 1
    r = cliente.get(f"/archivos/{visto['archivo']}/contenido", headers=cabeceras(token))
    assert r.status_code == 200 and r.headers["content-type"] == "video/mp4"
    for ruta in ("video", "video/portada"):
        assert cliente.get(f"/rifas/{rifa.codigo}/{ruta}").status_code == 404


def test_un_borrador_no_se_convierte(cliente: Any, db: Any, tmp_path: Path) -> None:
    _, rifa, _ = con_video(cliente, db, grabar(tmp_path, "360x640", 1), EstadoRifa.BORRADOR)
    assert video_premio.convertir_pendientes(db) == 0
    assert evidencia(db, rifa).datos == {}


def test_uno_danado_se_intenta_tres_veces_y_se_le_dice_a_quien_revisa(cliente: Any, db: Any) -> None:
    _, rifa, _ = con_video(cliente, db, MP4, EstadoRifa.EN_REVISION)
    for _ in range(4):
        assert video_premio.convertir_pendientes(db) == 0
    assert evidencia(db, rifa).datos == {"conversion": "fallida", "intentos": 3}
    assert en_el_panel(cliente, db, rifa)[1] == {
        "estado": "no_se_pudo",
        "archivo": None,
        "portada": None,
        "duracion_segundos": None,
    }


def test_al_corregir_la_rifa_el_mismo_video_se_queda_y_el_cambiado_se_borra(
    cliente: Any, db: Any, tmp_path: Path
) -> None:
    token, rifa, ref = con_video(cliente, db, grabar(tmp_path, "360x640", 1), EstadoRifa.EN_REVISION)
    assert video_premio.convertir_pendientes(db) == 1
    hecho = evidencia(db, rifa).datos["video"]
    assert cliente.delete(f"/archivos/{hecho}", headers=cabeceras(token)).status_code == 409  # está en uso
    rifa = db.get(Rifa, rifa.id)
    rifa.estado = EstadoRifa.DEVUELTA
    db.commit()

    def guardar(video: str | None) -> None:
        ruta = f"/rifador/rifas/{rifa.codigo}/premio"
        r = cliente.put(f"{ruta}?parcial=true", headers=cabeceras(token), json={"video": video})
        assert r.status_code == 200, r.text

    guardar(ref)
    assert evidencia(db, rifa).datos["video"] == hecho
    otro = subir_archivo(cliente, token, grabar(tmp_path, "360x640", 1), "video_premio", "otro.mp4")
    guardar(otro)
    assert evidencia(db, rifa).archivo_ref == otro and evidencia(db, rifa).datos == {}
    assert db.query(Archivo).filter_by(referencia=hecho).one().eliminado_en is not None
