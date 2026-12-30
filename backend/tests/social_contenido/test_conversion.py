"""Los videos quedan listos para cualquier celular antes de publicarse."""

import io
import subprocess
from pathlib import Path
from typing import Any

import pytest

from app.modulos.archivos.modelos import Archivo
from app.modulos.social_contenido import conversion, videos
from app.modulos.social_contenido.modelos import Video
from tests.fabricas import cabeceras
from tests.social_contenido.ayudas import MP4, datos_video, escenario, moderador, subir_archivo


def grabar(carpeta: Path, lados: str = "540x960", segundos: int = 16, *extra: str, sonido: bool = True) -> bytes:
    """Un video de prueba con barras de colores."""
    ruta = carpeta / "grabado.mov"
    orden = [conversion._ffmpeg(), "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"testsrc2=s={lados}:r=10"]
    if sonido:
        orden += ["-f", "lavfi", "-i", "sine=440", "-c:a", "aac"]
    orden += ["-t", str(segundos), "-c:v", "libx264", "-preset", "ultrafast", *extra, str(ruta)]
    subprocess.run(orden, check=True, timeout=60)  # noqa: S603
    return ruta.read_bytes()


def convertir(contenido: bytes, **k: Any) -> tuple[conversion.Medidas, conversion.Medidas, str, bytes]:
    with conversion.copiar(io.BytesIO(contenido)) as ruta:
        antes = conversion.medir(ruta)
        listo = conversion.convertir(ruta, antes, 60, k.get("portada"))
        r = subprocess.run([conversion._ffmpeg(), "-i", str(listo.video)], capture_output=True)  # noqa: S603
        return antes, listo.medidas, r.stderr.decode(), listo.portada.read_bytes()


# ---- La conversión -----------------------------------------------------------------------------------------------


def test_un_video_de_celular_queda_derecho_liviano_y_sin_ubicacion(tmp_path: Path) -> None:
    # Así graba un celular: acostado, con el giro anotado aparte, y con el lugar.
    grabar(tmp_path, "1920x1080", 2, "-metadata", "location=+04.7110-074.0721/")
    ruta = tmp_path / "girado.mov"
    girar = ["-display_rotation", "90", "-i", str(tmp_path / "grabado.mov"), "-c", "copy", str(ruta)]
    subprocess.run([conversion._ffmpeg(), "-y", "-loglevel", "error", *girar], check=True)  # noqa: S603
    assert b"+04.7110" in ruta.read_bytes()
    antes, despues, dice, portada = convertir(ruta.read_bytes())
    assert (antes.ancho, antes.alto) == (1080, 1920)
    assert (despues.ancho, despues.alto) == (720, 1280)
    assert "h264" in dice and "yuv420p" in dice and "aac" in dice
    assert "rotation" not in dice and "+04.7110" not in dice
    assert portada.startswith(b"\xff\xd8")


def test_el_hdr_del_iphone_pasa_a_color_normal(tmp_path: Path) -> None:
    hdr = "setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc"
    grabado = grabar(tmp_path, "540x960", 1, "-vf", hdr, "-pix_fmt", "yuv420p10le", sonido=False)
    antes, _, dice, _ = convertir(grabado)
    assert antes.color_amplio
    assert "arib-std-b67" not in dice and "bt709" in dice


def test_uno_pequeno_no_se_agranda_y_sin_sonido_tambien_sirve(tmp_path: Path) -> None:
    _, despues, dice, _ = convertir(grabar(tmp_path, "360x640", 1, sonido=False))
    assert (despues.ancho, despues.alto) == (360, 640)
    assert "Audio" not in dice


@pytest.mark.parametrize("contenido", [b"GIF89a" + b"\0" * 40, MP4, b"#EXTM3U\nhttp://169.254.169.254/"])
def test_lo_que_no_es_un_video_no_pasa(contenido: bytes) -> None:
    with pytest.raises(conversion.VideoNoSirve), conversion.copiar(io.BytesIO(contenido)) as ruta:
        conversion.medir(ruta)


def test_si_el_servidor_se_apaga_no_queda_corriendo(tmp_path: Path) -> None:
    grabado = io.BytesIO(grabar(tmp_path, "360x640", 1))
    with pytest.raises(conversion.Interrumpida), conversion.copiar(grabado) as ruta:
        conversion.convertir(ruta, conversion.medir(ruta), 60, None, lambda: True)


# ---- Del envío a la publicación ------------------------------------------------------------------------------------


@pytest.fixture
def propio(monkeypatch: Any) -> None:
    monkeypatch.setenv("CLOVER_SOCIAL_VIDEO", "propio")


def _enviar(cliente: Any, db: Any, contenido: bytes, **k: Any) -> tuple[Any, str]:
    _, token, rifa = escenario(db)
    ref = subir_archivo(cliente, token, contenido, nombre="moto.mp4")
    return cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref, **k)), token


def _de(db: Any, codigo: str) -> Video:
    db.expire_all()
    return db.query(Video).filter_by(codigo=codigo).one()


def test_se_convierte_y_se_borra_el_original(cliente: Any, db: Any, tmp_path: Path, propio: None) -> None:
    r, token = _enviar(cliente, db, grabar(tmp_path, "1080x1920"), duracion_segundos=59)
    assert r.status_code == 201, r.text
    codigo = r.json()["codigo"]
    video = _de(db, codigo)
    original = video.archivo_ref
    assert video.duracion_segundos == 16  # lo que dura de verdad, no lo que dijo la app
    assert video.fuente["conversion"] == "pendiente" and video.portada_ref is None

    assert videos.convertir_pendientes(db) == 1
    video = _de(db, codigo)
    assert video.fuente["conversion"] == "lista"
    assert (video.ancho, video.alto) == (720, 1280)
    assert video.archivo_ref != original and video.portada_ref
    assert db.query(Archivo).filter_by(referencia=original).one().eliminado_en is not None
    visto = cliente.get(f"/videos/{codigo}/contenido", headers=cabeceras(token))
    assert visto.status_code == 200 and visto.headers["content-type"] == "video/mp4"
    # La portada sale como todas las fotos que ve la gente: en WebP, sin los datos de la cámara.
    portada = cliente.get(f"/videos/{codigo}/portada", headers=cabeceras(token))
    assert portada.status_code == 200 and portada.headers["content-type"] == "image/webp"
    assert videos.convertir_pendientes(db) == 0


def test_no_se_publica_mientras_se_prepara(cliente: Any, db: Any, tmp_path: Path, propio: None) -> None:
    r, _ = _enviar(cliente, db, grabar(tmp_path, "360x640"))
    codigo = r.json()["codigo"]
    _, panel = moderador(db)
    aprobar = lambda: cliente.post(f"/admin/videos/{codigo}/aprobacion", headers=cabeceras(panel), json={})  # noqa: E731
    r = aprobar()
    assert (r.status_code, r.json()["error"]["codigo"]) == (409, "VIDEO_EN_PREPARACION")
    assert videos.aprobar_por_sistema(db, _de(db, codigo).id) is False
    detalle = cliente.get(f"/admin/videos/{codigo}", headers=cabeceras(panel)).json()
    assert detalle["preparacion"] == "pendiente" and detalle["puede_aprobar"] is False
    db.rollback()
    videos.convertir_pendientes(db)
    assert aprobar().status_code == 200


@pytest.mark.parametrize(
    ("lados", "segundos", "codigo"), [("640x360", 16, "VIDEO_HORIZONTAL"), ("360x640", 5, "VIDEO_CORTO")]
)
def test_se_mide_el_archivo_no_lo_que_dice_la_app(
    cliente: Any, db: Any, tmp_path: Path, propio: None, lados: str, segundos: int, codigo: str
) -> None:
    r, _ = _enviar(cliente, db, grabar(tmp_path, lados, segundos))
    assert (r.status_code, r.json()["error"]["codigo"]) == (422, codigo)


def test_un_archivo_danado_se_dice_de_una_vez(cliente: Any, db: Any, propio: None) -> None:
    r, _ = _enviar(cliente, db, MP4)
    assert (r.status_code, r.json()["error"]["codigo"]) == (422, "VIDEO_INVALIDO")


def test_si_falla_tres_veces_no_se_insiste(
    cliente: Any, db: Any, tmp_path: Path, propio: None, monkeypatch: Any
) -> None:
    r, _ = _enviar(cliente, db, grabar(tmp_path, "360x640"))
    codigo = r.json()["codigo"]

    def falla(*_: Any) -> None:
        raise conversion.VideoNoSirve("dañado")

    monkeypatch.setattr(conversion, "convertir", falla)
    for _ in range(4):
        videos.convertir_pendientes(db)
    video = _de(db, codigo)
    assert (video.fuente["conversion"], video.fuente["intentos"]) == ("fallida", 3)
    _, panel = moderador(db)
    r = cliente.post(f"/admin/videos/{codigo}/aprobacion", headers=cabeceras(panel), json={})
    assert r.json()["error"]["codigo"] == "VIDEO_NO_PREPARADO"
