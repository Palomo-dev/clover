"""«¿Cómo reclamo mi premio?»: los pasos de verdad, con el plazo del parámetro y el botón si ya ganó."""

import pytest

from app.modulos.asistente import textos
from tests.asistente.conftest import bloques, conversar, preguntar
from tests.dinero_entrega import ayudas
from tests.fabricas import crear_usuario


@pytest.mark.parametrize(
    "pregunta",
    [
        "¿Cómo reclamo mi premio?",
        "¿cómo cobro el premio?",
        "Gané, ¿qué hago?",
        "¿Cuánto tiempo tengo para reclamar?",
        "¿Qué hago si gano?",
        "¿Dónde recibo mi premio?",
    ],
)
def test_explica_los_pasos_a_quien_todavia_no_gana(cliente, db, pregunta: str) -> None:
    _, token = crear_usuario(db)
    m = preguntar(cliente, token, conversar(cliente, token), pregunta).json()
    assert all(paso in m["texto"] for paso in textos.PASOS_RECLAMAR), m["texto"]
    assert "12 meses desde el día del sorteo" in m["texto"] and textos.CUIDA_TU_CODIGO in m["texto"]
    assert "Felicitaciones" not in m["texto"] and bloques(m, "boletos") == []


@pytest.mark.parametrize("pregunta", ["¿Cómo se elige al ganador?", "Quiero un boleto de la moto", "Mis boletos"])
def test_lo_demas_se_contesta_como_antes(cliente, db, pregunta: str) -> None:
    _, token = crear_usuario(db)
    m = preguntar(cliente, token, conversar(cliente, token), pregunta).json()
    assert "Así lo reclamas" not in m["texto"]


def test_a_quien_gano_le_deja_el_boton_y_a_quien_ya_lo_recibio_no(cliente, db) -> None:
    esc = ayudas.escenario(cliente, db)
    ayudas.sortear(cliente, db, esc)
    m = preguntar(cliente, esc.laura.t, conversar(cliente, esc.laura.t), "¿Cómo reclamo mi premio?").json()
    [b] = bloques(m, "boletos")
    assert m["texto"].startswith("¡Felicitaciones!")
    assert [x["numero_texto"] for x in b["boletos"]] == ["0427"]
    assert b["ganador"]["acciones"][0]["destino"] == "premio"
    assert b["ganador"]["acciones"][0]["id"] == ayudas.boleto_ganador(cliente, esc)

    ayudas.hasta_acta(cliente, db, esc)
    ayudas.cerrar_entrega(cliente, esc)
    m = preguntar(cliente, esc.laura.t, conversar(cliente, esc.laura.t), "¿Cómo reclamo mi premio?").json()
    assert "Felicitaciones" not in m["texto"] and bloques(m, "boletos") == []
