"""Menores, desnudos y armas. Las fotos son de mentira: aquí se prueban las cuentas, no cuánto acierta (LEEME.md)."""

from types import SimpleNamespace
from typing import Any

import numpy as np
import pytest

from app.modulos.social_contenido.vision import cuidado, modelo

PARED = np.full((480, 270, 3), (150, 170, 180), np.uint8)
MINIMO_ADULTOS, MINIMO_SANO = 9800, 9900  # los de fábrica de la revisión automática


@pytest.fixture
def parece(monkeypatch: Any) -> dict[str, Any]:
    """Lo que responde cada pregunta, foto por foto."""
    dice: dict[str, Any] = {
        "menor_foto": [0, 0, 0],
        "arma": [0, 0, 0],
        "desnudo": [0, 0, 0],
        "menor_cara": [],
        "caras": [],
    }
    monkeypatch.setattr(modelo, "convertir", lambda fotos: np.zeros((len(fotos), 768), np.float32))
    monkeypatch.setattr(cuidado, "parece", lambda e, que: np.array(dice[que], np.float32))
    monkeypatch.setattr(cuidado, "desnudos", lambda fotos: np.array(dice["desnudo"], np.float32))
    turnos = iter(range(99))
    monkeypatch.setattr(cuidado.rostro, "caras", lambda f: (dice["caras"] or [[], [], []])[next(turnos) % 3])
    return dice


def _cara(alto: float = 90) -> Any:
    return SimpleNamespace(x=200, y=10, ancho=70, alto=alto)


def test_en_una_pared_no_ve_nada_raro() -> None:
    c = cuidado.de_foto(PARED)
    assert (c.menores, c.desnudos, c.armas) == ((), (), ())
    assert c.solo_adultos_pb >= MINIMO_ADULTOS and c.sin_violencia_pb >= MINIMO_SANO


def test_dice_en_que_foto_vio_cada_cosa(parece) -> None:
    parece.update(menor_foto=[0, 1, 0], arma=[0, 0, 1], desnudo=[1, 0, 0])
    c = cuidado.mirar([PARED] * 3)
    assert (c.menores, c.desnudos, c.armas) == ((1,), (0,), (2,))
    assert c.solo_adultos_pb < MINIMO_ADULTOS and c.sin_violencia_pb < MINIMO_SANO


def test_una_cara_de_menor_cuenta_aunque_la_foto_entera_no_lo_parezca(parece) -> None:
    parece.update(caras=[[], [], [_cara()]], menor_cara=[1])
    c = cuidado.mirar([PARED] * 3)
    assert c.menores == (2,) and c.solo_adultos_pb < MINIMO_ADULTOS and c.sin_violencia_pb >= MINIMO_SANO


def test_una_duda_suelta_no_avisa_pero_dos_si(parece) -> None:
    parece.update(arma=[0, 0.8, 0])
    c = cuidado.mirar([PARED] * 3)
    assert c.armas == () and c.sin_violencia_pb >= MINIMO_SANO
    parece.update(arma=[0, 0.8, 0.8])
    c = cuidado.mirar([PARED] * 3)
    assert c.armas == (1, 2) and c.sin_violencia_pb < MINIMO_SANO


def test_lo_que_parece_un_desnudo_se_vuelve_a_mirar_sin_deformar(monkeypatch) -> None:
    """Un sofá en un video vertical: aplastado parece piel; derecho, no."""
    vistas: list[tuple[int, ...]] = []

    def parecen(fotos: Any) -> np.ndarray:
        vistas.extend(f.shape[:2] for f in fotos)
        return np.array([0.9 if f.shape[0] != f.shape[1] else 0.3 for f in fotos], np.float32)

    monkeypatch.setattr(cuidado, "_parecen_desnudos", parecen)
    assert cuidado.desnudos([PARED]) == pytest.approx([0.5])
    assert vistas == [(480, 270), (480, 480), (270, 270)]
    monkeypatch.setattr(cuidado, "_parecen_desnudos", lambda fotos: np.full(len(fotos), 0.95, np.float32))
    assert cuidado.desnudos([PARED]) == pytest.approx([0.95])  # si las tres lo ven, sigue siendo claro


def test_en_una_foto_sola_la_duda_si_avisa(parece) -> None:
    parece.update(arma=[0.8], menor_foto=[0], desnudo=[0])
    assert cuidado.mirar([PARED]).armas == (0,)


def test_una_cara_muy_chica_no_se_juzga(parece) -> None:
    parece.update(caras=[[_cara(20)], [], []])
    assert cuidado.mirar([PARED] * 3).menores == ()


def test_reparte_las_caras_y_recorta_aunque_se_salgan_del_borde(monkeypatch) -> None:
    monkeypatch.setattr(cuidado.rostro, "caras", lambda f: [_cara()] * 6)
    recortes, donde = cuidado._recortes([PARED] * 12)
    assert len(recortes) == cuidado.CARAS and set(donde) == set(range(12))
    assert all(r.shape[0] == r.shape[1] == int(90 * cuidado.MARGEN) for r in recortes)


@pytest.mark.parametrize("que", list(cuidado.ESCALAS))
def test_entre_mas_lo_parece_menos_seguro_queda(que: str) -> None:
    x, y = zip(*cuidado.ESCALAS[que], strict=True)
    minimo = MINIMO_ADULTOS if que.startswith(("menor", "cara")) else MINIMO_SANO
    assert list(x) == sorted(x) and list(y) == sorted(y, reverse=True)
    assert y[1] == minimo and y[-1] < minimo < y[0]  # el segundo punto es desde dónde se avisa


def test_en_un_video_solo_pasa_quien_es_claramente_adulto(parece) -> None:
    """Un adolescente casi nunca parece un niño: en un video, con la duda basta para que lo mire una persona."""
    parece.update(caras=[[_cara()], [_cara()], []], menor_cara=[0.4, 0.4])
    assert cuidado.mirar([PARED] * 3).solo_adultos_pb >= MINIMO_ADULTOS
    c = cuidado.mirar([PARED] * 3, caras="cara_video")
    assert c.solo_adultos_pb < MINIMO_ADULTOS and c.menores == (0, 1)
    parece.update(menor_cara=[0.1, 0.1])
    assert cuidado.mirar([PARED] * 3, caras="cara_video").menores == ()
