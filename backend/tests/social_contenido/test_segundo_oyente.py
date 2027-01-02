"""Dos oyentes: vale lo que oyó el que menos se equivoca, y lo que no coincide baja la seguridad."""

import numpy as np
import pytest

from app.core.config import obtener_settings
from app.modulos.social_contenido.escucha import segundo, voz
from app.modulos.social_contenido.escucha.voz import Palabra

RUIDO = np.random.default_rng(1).normal(0, 0.1, voz.FRECUENCIA * 4).astype(np.float32)


def _dichas(texto: str) -> list[Palabra]:
    return [Palabra(p, i * 0.4, 0.9) for i, p in enumerate(texto.split())]


def _oyen(monkeypatch: pytest.MonkeyPatch, tmp_path, primero: str, otro: str) -> voz.Oido:
    monkeypatch.setattr(segundo, "carpeta", lambda: tmp_path)
    monkeypatch.setattr(voz, "_palabras", lambda probabilidades, desde: _dichas(primero))
    monkeypatch.setattr(
        segundo, "silabas", lambda ruta, rasgos: [("▁" + p, i * 0.4, 0.9) for i, p in enumerate(otro.split())]
    )
    return voz.oir(RUIDO)


def test_sin_los_archivos_oye_solo_el_primero(monkeypatch, tmp_path) -> None:
    assert segundo.carpeta() is None
    monkeypatch.setattr(obtener_settings(), "oido_carpeta", str(tmp_path))
    assert segundo.carpeta() is None  # la carpeta está, los archivos no
    for parte in segundo.PARTES:
        (tmp_path / parte).write_bytes(b"x")
    assert segundo.carpeta() == tmp_path


def test_si_los_dos_oyen_lo_mismo_se_entendio(monkeypatch, tmp_path) -> None:
    frase = "esta moto juega el viernes con la lotería"
    oido = _oyen(monkeypatch, tmp_path, frase.replace("lotería", "Loteria."), frase)
    assert oido.texto == frase and oido.coinciden == 1
    assert oido.claro_pb == voz.COINCIDEN[-1][1]


def test_si_no_coinciden_vale_el_segundo_con_menos_seguridad(monkeypatch, tmp_path) -> None:
    oido = _oyen(monkeypatch, tmp_path, "esa nota fuego el viernes", "esta moto juega el viernes")
    assert oido.texto == "esta moto juega el viernes"
    assert oido.coinciden == pytest.approx(0.4) and oido.claro_pb == 7000


def test_si_el_segundo_se_queda_callado_queda_lo_del_primero(monkeypatch, tmp_path) -> None:
    oido = _oyen(monkeypatch, tmp_path, "esta moto juega el viernes", "")
    assert oido.texto == "esta moto juega el viernes" and oido.claro_pb == voz.COINCIDEN[0][1]
    assert not _oyen(monkeypatch, tmp_path, "", "").habla


def test_la_escala_sube_con_lo_que_coinciden() -> None:
    x, y = zip(*voz.COINCIDEN, strict=True)
    assert list(x) == sorted(set(x)) and list(y) == sorted(y) and x[0] == 0 and x[-1] == 1
