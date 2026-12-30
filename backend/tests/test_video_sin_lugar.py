"""El video que ve la gente no dice dónde se grabó."""

import io

import pytest

from app.modulos.archivos.video_lugar import sin_lugar
from tests.fabricas import crear_rifador
from tests.social_contenido.ayudas import subir_archivo


def caja(tipo: bytes, *dentro: bytes) -> bytes:
    cuerpo = b"".join(dentro)
    return (len(cuerpo) + 8).to_bytes(4, "big") + tipo + cuerpo


IPHONE = b"+06.2442-075.5812+1495.000/"
ANDROID = b"+06.2442-075.5812/"
IMAGEN = b"\x00\x01+06.2442-075.5812/ esto es imagen, no se toca"


def video(ficha_al_final: bool = True) -> bytes:
    lugar_android = caja(b"\xa9xyz", len(ANDROID).to_bytes(2, "big"), b"\x15\xc7", ANDROID)
    loci = caja(b"loci", bytes(4), b"\x15\xc7Casa\x00", b"\x00", b"\xff\xb4\x6a\xf0", b"\x00\x06\x3e\x8a", bytes(6))
    ficha = caja(
        b"moov",
        caja(b"mvhd", b"2026-12-29T10:00:00-0500", bytes(60)),
        caja(b"udta", lugar_android, loci),
        caja(b"meta", b"com.apple.quicktime.location.ISO6709", caja(b"data", IPHONE)),
    )
    partes = [caja(b"mdat", IMAGEN), ficha] if ficha_al_final else [ficha, caja(b"mdat", IMAGEN)]
    return caja(b"ftyp", b"qt  ", bytes(4), b"qt  ") + b"".join(partes)


@pytest.mark.parametrize("al_final", [True, False])
def test_borra_las_coordenadas_sin_mover_nada(al_final):
    antes = video(al_final)
    f = io.BytesIO(antes)
    sin_lugar(f)
    despues = f.read()
    assert len(despues) == len(antes) and f.tell() == len(antes)
    assert despues.count(b"06.2442") == 1 and IMAGEN in despues  # solo la de la imagen, que no es la ficha
    assert b"Casa" not in despues and b"\xff\xb4\x6a\xf0" not in despues
    assert b"2026-12-29T10:00:00-0500" in despues


@pytest.mark.parametrize("raro", [b"", b"\x00\x00\x00\x02moov", b"\x00\x00\x00\x00moov+06.2442-075.5812/", b"x" * 40])
def test_un_archivo_raro_no_lo_traba(raro):
    f = io.BytesIO(raro)
    sin_lugar(f)
    assert len(f.read()) == len(raro)


def test_al_subirlo_queda_guardado_sin_el_lugar(cliente, db, monkeypatch, tmp_path):
    from app.modulos.archivos import almacen as almacenes

    monkeypatch.setattr(almacenes, "CARPETA_ALMACEN", tmp_path)
    _rifador, token = crear_rifador(db)
    subir_archivo(cliente, token, video(), "video_premio", "premio.mov")
    (guardado,) = tmp_path.rglob("*.mov")
    assert guardado.read_bytes().count(b"06.2442") == 1
